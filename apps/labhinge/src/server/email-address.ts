import { Resolver } from 'node:dns/promises';
import { senderAddress } from './mailer';

type Dns = Pick<Resolver, 'resolveMx' | 'resolve4' | 'resolve6'>;
const code = (e: unknown) => (e as { code?: string })?.code;

/** Gmail names are 6 to 30 letters, numbers and dots; what follows a plus is a label. */
function possibleGmail(local: string): boolean {
  const name = local.split('+')[0]!;
  return name.length >= 6 && name.length <= 30 && /^[a-z0-9]+(\.[a-z0-9]+)*$/.test(name);
}

/** False only when DNS says so. A lookup that fails or times out must not turn a real person away. */
async function takesMail(domain: string, dns: Dns): Promise<boolean> {
  try {
    const mx = await dns.resolveMx(domain);
    // A single empty host is how a domain says it accepts no mail (RFC 7505).
    return mx.some((r) => r.exchange !== '' && r.exchange !== '.');
  } catch (e) {
    if (code(e) === 'ENODATA') {
      // Without an MX record, mail goes to the address record instead (RFC 5321).
      const found = await Promise.allSettled([dns.resolve4(domain), dns.resolve6(domain)]);
      return found.some((r) => r.status === 'fulfilled' || code(r.reason) !== 'ENODATA');
    }
    if (code(e) !== 'ENOTFOUND') return true;
    // "No such domain", unless this server cannot look anything up at all.
    return dns.resolveMx('gmail.com').then(() => false, () => true);
  }
}

/**
 * Why a well-formed address cannot be a real inbox, or null.
 *
 * ponytail: catches impossible addresses, not made-up ones. Proving an inbox
 * takes a confirmation link, which needs a sender that reaches strangers (a
 * domain verified in Resend); require emailVerifiedAt once there is one.
 */
export async function emailProblem(
  email: string,
  dns: Dns = new Resolver({ timeout: 2000, tries: 1 }),
): Promise<string | null> {
  const [local = '', domain = ''] = email.trim().toLowerCase().split('@');
  if (domain === 'gmail.com' || domain === 'googlemail.com') {
    return possibleGmail(local) ? null : 'That is not a real Gmail address. Check the part before the @.';
  }
  // The domain this site sends from is known to be real.
  if (domain === senderAddress(process.env.EMAIL_FROM ?? '')?.split('@')[1]) return null;
  return (await takesMail(domain, dns)) ? null : `${domain} does not receive email. Check the part after the @.`;
}

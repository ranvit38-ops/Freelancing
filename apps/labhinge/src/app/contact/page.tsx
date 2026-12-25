import Link from 'next/link';
import { InfoPage } from '@/components/info-page';
import { legalIdentity } from '@/lib/legal';

export const metadata = {
  title: 'Contact',
  description: 'How to reach the person who runs Labhinge: help, feedback, privacy requests and security reports.',
  alternates: { canonical: '/contact' },
};
// The address is set on the host, not baked in at build.
export const dynamic = 'force-dynamic';

export default function ContactPage() {
  const { contact } = legalIdentity();
  return (
    <InfoPage title="Contact Labhinge" intro="One address for everything. A person reads it.">
      <section>
        <h2>Write to us</h2>
        <p>
          {contact ? (
            <a href={`mailto:${contact}`}>{contact}</a>
          ) : (
            'No contact address has been set up for this site yet. Until one is, ask whoever invited you to Labhinge.'
          )}
        </p>
      </section>
      <section>
        <h2>Something is not working</h2>
        <p>
          Say which page you were on, what you did, and what you saw instead. A screenshot helps. Please leave out
          unpublished results and never send a password. The <Link href="/guide">tutorial</Link> answers most how-to
          questions.
        </p>
      </section>
      <section>
        <h2>Feedback from your lab</h2>
        <p>
          The most useful thing you can say is what stopped you from recording a run, or what you went back to paper or a
          spreadsheet for.
        </p>
      </section>
      <section>
        <h2>Privacy and security</h2>
        <p>
          Write to the same address to ask about your information, or to report a security problem. Please give us the
          chance to fix it before telling others. The <Link href="/privacy">privacy statement</Link> covers what is stored
          and how to delete it.
        </p>
      </section>
    </InfoPage>
  );
}

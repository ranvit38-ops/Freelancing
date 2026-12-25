import Link from 'next/link';
import { InfoPage } from '@/components/info-page';
import { aiConfigured } from '@/lib/env';
import { legalIdentity } from '@/lib/legal';
import { pilotMode } from '@/lib/pilot';

export const metadata = {
  title: 'About',
  description: 'What Labhinge is, who it is for, who runs it, and what it does not do.',
  alternates: { canonical: '/about' },
};
// Who runs it is set on the host, not baked in at build.
export const dynamic = 'force-dynamic';

export default function AboutPage() {
  return (
    <InfoPage title="About Labhinge" intro="Lab record software for university research groups.">
      <section>
        <h2>What it is</h2>
        <p>
          Students write down each run in one place: what it was for, which version of the protocol it followed, the
          conditions, the measurements, and where the raw data is. Whoever runs the lab can then see which records are
          thin, what changed between two runs, and who has not recorded anything lately, without opening files one by one.
        </p>
      </section>
      <section>
        <h2>Who it is for</h2>
        <p>
          Professors, students and lab managers in small to mid-sized research groups who keep their records across paper
          notebooks, shared drives and chat. The <Link href="/guide">tutorial</Link> shows every page with screenshots.
        </p>
      </section>
      <section>
        <h2>What it does not do</h2>
        <p>
          It does not run instruments, and it is not certified for regulated work such as GLP or 21 CFR Part 11. It points
          out what is missing from a record; it does not judge whether the science is right.
          {aiConfigured() ? null : ' The AI features are coming soon and are not switched on.'}
        </p>
      </section>
      <section>
        <h2>Who runs it</h2>
        <p>
          Labhinge is run by {legalIdentity().name}.
          {pilotMode() ? ' It is in a free pilot: labs are trying it and saying what is missing.' : null} Each lab&rsquo;s
          records are private to that lab and are never used to train models. The <Link href="/privacy">privacy statement</Link>{' '}
          says exactly what is stored, and you can <Link href="/contact">get in touch</Link>.
        </p>
      </section>
    </InfoPage>
  );
}

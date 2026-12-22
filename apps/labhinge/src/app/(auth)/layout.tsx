import Image from 'next/image';
import Link from 'next/link';
import { LogoMark } from '@/components/logo';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh bg-bg lg:grid-cols-[1fr_1fr]">
      <main id="main" tabIndex={-1} className="mx-auto flex w-full max-w-md flex-col justify-center px-6 py-12 outline-none">
        <Link href="/" className="mb-8 flex items-center gap-2 font-semibold tracking-tight">
          <LogoMark />
          Labhinge
        </Link>
        {children}
        <p className="mt-8 text-center text-xs leading-5 text-subtle">
          By creating an account, joining a lab or signing in, you agree to the{' '}
          <Link href="/terms" className="underline underline-offset-2 hover:text-fg">
            Terms
          </Link>{' '}
          and the{' '}
          <Link href="/privacy" className="underline underline-offset-2 hover:text-fg">
            Privacy statement
          </Link>
          .
        </p>
      </main>
      {/* Only where there is room for it; the form is what people came for. */}
      <aside className="sticky top-0 hidden h-dvh flex-col justify-center gap-10 overflow-hidden bg-accent pl-14 text-accent-fg lg:flex">
        <p className="max-w-md pr-10 text-3xl font-semibold leading-tight tracking-tight">
          Know what your lab recorded, and what it left out.
        </p>
        <Image
          src="/guide/landing-check.jpg"
          alt="Record check in a demo lab, listing what each run is still missing"
          width={1040}
          height={650}
          unoptimized
          className="w-[52rem] max-w-none rounded-l-lg shadow-pop"
        />
      </aside>
    </div>
  );
}

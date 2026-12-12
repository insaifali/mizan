import Link from "next/link";
import type { ReactNode } from "react";

export default function LegalLayout({ children }: { children: ReactNode }) {
  return (
    <main className="app-frame mx-auto min-h-dvh max-w-4xl space-y-5 p-5 sm:my-4">
      <nav aria-label="Legal information" className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        <Link className="inline-flex min-h-11 items-center underline" href="/">
          Mizan
        </Link>
        <Link className="inline-flex min-h-11 items-center underline" href="/privacy">
          Privacy notice
        </Link>
        <Link className="inline-flex min-h-11 items-center underline" href="/terms">
          Terms
        </Link>
        <Link className="inline-flex min-h-11 items-center underline" href="/dpa">
          DPA template
        </Link>
        <Link className="inline-flex min-h-11 items-center underline" href="/sub-processors">
          Sub-processors
        </Link>
      </nav>
      <article className="panel space-y-4 p-5 sm:p-8">{children}</article>
    </main>
  );
}

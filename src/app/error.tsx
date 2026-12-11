"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function AppError({ retry }: { retry: () => void }) {
  return (
    <main className="p-4 sm:p-8">
      <section className="panel mx-auto max-w-lg p-6" aria-labelledby="page-error">
        <h1 id="page-error" className="text-2xl font-medium">
          We couldn’t load this page
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Try loading it again, or return to the home page.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button onClick={retry}>Try again</Button>
          <Button asChild variant="outline">
            <Link href="/">Back to home</Link>
          </Button>
        </div>
      </section>
    </main>
  );
}

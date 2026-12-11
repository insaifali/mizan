"use client";

import { Button } from "@/components/ui/button";
import "./globals.css";

export default function GlobalError() {
  return (
    <html lang="en" className="dark">
      <body>
        <title>Mizan · Page unavailable</title>
        <main className="p-4 sm:p-8">
          <section className="panel mx-auto max-w-lg p-6" aria-labelledby="global-error-title">
            <h1 id="global-error-title" className="text-2xl font-medium">
              Mizan couldn’t load
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">Reload the page to try again.</p>
            <Button className="mt-4" onClick={() => window.location.reload()}>
              Reload page
            </Button>
          </section>
        </main>
      </body>
    </html>
  );
}

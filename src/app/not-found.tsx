import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <section className="panel mx-auto my-5 max-w-lg p-6" aria-labelledby="not-found-title">
      <h1 id="not-found-title" className="text-2xl font-medium">
        Page unavailable
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        The page may have moved or the record may have been removed.
      </p>
      <Button asChild className="mt-4">
        <Link href="/">Back to home</Link>
      </Button>
    </section>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export function TaxTabs({ slug }: { slug: string }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Business taxes" className="flex gap-2">
      {["VAT", "SSCL", "CIT"].map((tax) => {
        const href = `/b/${slug}/tax/${tax.toLowerCase()}`;
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={tax}
            href={href}
            aria-current={active ? "location" : undefined}
            className={cn(
              "inline-flex min-h-11 items-center rounded-full px-5 text-sm font-medium",
              active ? "bg-primary text-primary-foreground" : "panel hover:bg-muted",
            )}
          >
            {tax}
          </Link>
        );
      })}
    </nav>
  );
}

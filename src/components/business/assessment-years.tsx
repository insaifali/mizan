import Link from "next/link";

export function AssessmentYears({
  href,
  year,
  current,
}: {
  href: string;
  year: number;
  current: number;
}) {
  return (
    <nav className="flex flex-wrap items-center gap-x-4 text-sm" aria-label="Assessment years">
      <span className="font-medium">
        YA {year}/{String(year + 1).slice(-2)}
      </span>
      {year > 1900 && (
        <Link
          className="inline-flex min-h-11 items-center underline"
          href={`${href}?year=${year - 1}`}
        >
          Previous year
        </Link>
      )}
      {year < current && (
        <Link
          className="inline-flex min-h-11 items-center underline"
          href={`${href}?year=${year + 1}`}
        >
          Next year
        </Link>
      )}
    </nav>
  );
}

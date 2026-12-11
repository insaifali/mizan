import { ExternalLink } from "lucide-react";
import { z } from "zod";
import { cn } from "@/lib/utils";
import type { TaxProfileRecord } from "@/lib/tax-profiles";

const styles = {
  ENACTED: { label: "Enacted", dot: "bg-success" },
  PROPOSED: { label: "Proposed rules", dot: "bg-gold" },
  CUSTOM: { label: "Custom", dot: "bg-muted-foreground" },
};

export function ProfileStatus({
  status,
  active,
  template,
}: {
  status: TaxProfileRecord["status"];
  active?: boolean;
  template?: boolean;
}) {
  const style = styles[status];
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="inline-flex items-center gap-1.5 rounded-full border bg-panel-raised px-2.5 py-1 text-xs">
        <span className={cn("size-1.5 rounded-full", style.dot)} />{" "}
        {template ? "Template" : style.label}
      </span>
      {active && (
        <span className="rounded-full bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground">
          Active
        </span>
      )}
    </div>
  );
}

export function ProfileSource({
  sourceUrl,
  sourceNote,
}: Pick<TaxProfileRecord, "sourceUrl" | "sourceNote">) {
  const source = z.httpUrl().safeParse(sourceUrl);
  return (
    <div className="text-sm text-muted-foreground">
      {sourceNote && <p className="wrap-anywhere">{sourceNote}</p>}
      {source.success ? (
        <a
          href={source.data}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-11 items-center gap-1.5 underline underline-offset-4 hover:text-foreground"
        >
          View source <ExternalLink size={14} strokeWidth={1.75} aria-hidden="true" />
        </a>
      ) : (
        !sourceNote && <p>No source supplied.</p>
      )}
    </div>
  );
}

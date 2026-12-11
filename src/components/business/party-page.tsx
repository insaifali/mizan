import { PartyDirectory } from "./party-directory";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DOCUMENT_WRITERS } from "@/lib/business/sales";
import { prisma } from "@/lib/db";
import { requireMembership } from "@/server/auth";
import { decryptIdentifier, maskIdentifier } from "@/server/business/encryption";

export async function PartyPage({
  slug,
  kind,
  query,
}: {
  slug: string;
  kind: "customers" | "suppliers";
  query: unknown;
}) {
  const { organisationId, role } = await requireMembership(slug);
  const canEdit = DOCUMENT_WRITERS.some((writer) => writer === role);
  const canEditIdentifiers = role === "OWNER" || role === "ACCOUNTANT";
  const search = typeof query === "string" ? query.trim().slice(0, 150) : "";
  const rows = await prisma.party.findMany({
    where: {
      organisationId,
      ...(kind === "customers" ? { isCustomer: true } : { isSupplier: true }),
      ...(search ? { name: { contains: search, mode: "insensitive" } } : {}),
    },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    take: 101,
    select: {
      id: true,
      name: true,
      email: true,
      resident: true,
      isIndividual: true,
      isSupplier: true,
      isCustomer: true,
      tin: canEditIdentifiers,
      vatNumber: canEditIdentifiers,
    },
  });
  const contacts = rows.slice(0, 100).map((row) => {
    function mask(field: "tin" | "vatNumber") {
      if (!row[field]) return null;
      try {
        return maskIdentifier(
          decryptIdentifier(row[field], `${organisationId}:party:${row.id}`, field),
        );
      } catch {
        return "••••";
      }
    }
    return { ...row, tin: mask("tin"), vatNumber: mask("vatNumber") };
  });
  return (
    <div className="flex flex-col gap-4 pt-5 sm:px-2">
      <h1 className="text-4xl font-medium tracking-tight">
        {kind === "customers" ? "Customers" : "Suppliers"}
      </h1>
      <form action={`/b/${slug}/${kind}`} className="flex max-w-md gap-2">
        <Input
          name="q"
          type="search"
          aria-label={`Search ${kind}`}
          placeholder="Find by name"
          defaultValue={search}
          maxLength={150}
        />
        <Button type="submit" variant="outline">
          Search
        </Button>
      </form>
      {rows.length > 100 && (
        <p className="text-sm text-muted-foreground">
          Showing the first 100 matches. Search to narrow the list.
        </p>
      )}
      <PartyDirectory
        slug={slug}
        kind={kind}
        rows={contacts}
        canEdit={canEdit}
        canEditIdentifiers={canEditIdentifiers}
      />
    </div>
  );
}

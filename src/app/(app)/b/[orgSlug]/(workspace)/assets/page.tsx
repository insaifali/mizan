import { AssessmentYears } from "@/components/business/assessment-years";
import { AssetForm } from "@/components/business/cit-forms";
import { DOCUMENT_WRITERS } from "@/lib/business/sales";
import { vatDate } from "@/lib/business/vat-display";
import { formatMoney } from "@/lib/money";
import { loadAssets } from "@/server/business/cit-data";
import { vatToday } from "@/server/business/vat";
import { whtIso } from "@/server/business/wht-data";

export default async function AssetsPage({
  params,
  searchParams,
}: PageProps<"/b/[orgSlug]/assets">) {
  const { orgSlug } = await params;
  const { assets, year, ya, current, currency, role, allowanceNotice } = await loadAssets(
    orgSlug,
    (await searchParams).year,
  );
  const canEdit = DOCUMENT_WRITERS.some((allowed) => allowed === role);
  const today = vatToday();

  return (
    <div className="space-y-4 pt-5 sm:px-2">
      <header>
        <h1 className="text-4xl font-medium tracking-tight">Fixed assets</h1>
      </header>
      <section className="panel space-y-3 p-5">
        <h2 className="text-xl font-medium">Asset register</h2>
        {canEdit && (
          <details className="rounded-lg border px-4">
            <summary className="min-h-11 cursor-pointer py-3 font-medium">
              Record a fixed asset
            </summary>
            <div className="pb-4">
              <AssetForm slug={orgSlug} today={today} />
            </div>
          </details>
        )}
        {assets.length === 0 ? (
          <p className="text-sm text-muted-foreground">No fixed assets recorded.</p>
        ) : (
          <ul className="divide-y divide-border">
            {assets.map((asset) => {
              const dateInUse = whtIso(asset.dateInUse);
              const disposedOn = asset.disposedOn ? whtIso(asset.disposedOn) : "";
              const cost = asset.cost.toFixed(2);
              const disposalProceeds = asset.disposalProceeds?.toFixed(2) ?? "";
              return (
                <li key={asset.id} className="space-y-2 py-3">
                  <div className="flex flex-wrap justify-between gap-2">
                    <div className="min-w-0 wrap-anywhere">
                      <p className="font-medium">{asset.name}</p>
                      <p className="text-sm text-muted-foreground">
                        {asset.assetClass} · First used {vatDate(dateInUse)}
                      </p>
                      {disposedOn && (
                        <p className="text-sm text-muted-foreground">
                          Disposed {vatDate(disposedOn)} ·{" "}
                          {disposalProceeds
                            ? formatMoney(disposalProceeds, currency)
                            : "Proceeds unavailable"}
                        </p>
                      )}
                    </div>
                    <span className="tabular-nums">{formatMoney(cost, currency)}</span>
                  </div>
                  {canEdit && (
                    <details>
                      <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">
                        Edit asset or record disposal
                      </summary>
                      <AssetForm
                        slug={orgSlug}
                        today={today}
                        asset={{
                          id: asset.id,
                          name: asset.name,
                          assetClass: asset.assetClass,
                          dateInUse,
                          disposedOn,
                          cost,
                          disposalProceeds,
                        }}
                      />
                    </details>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <section className="panel space-y-2 p-5">
        <h2 className="text-xl font-medium">Capital allowance schedule</h2>
        <AssessmentYears href={`/b/${orgSlug}/assets`} current={current} year={year} />
        <p className="text-sm text-muted-foreground">
          {vatDate(ya.start)} – {vatDate(ya.end)}
        </p>
        {allowanceNotice && <p role="status">{allowanceNotice}</p>}
      </section>
    </div>
  );
}

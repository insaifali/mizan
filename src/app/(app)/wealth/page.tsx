import type { Metadata } from "next";
import { MetalPrices } from "@/components/wealth/metal-prices";
import { WealthRecords } from "@/components/wealth/wealth-records";
import { getWealth } from "@/server/wealth-queries";

export const metadata: Metadata = { title: "Wealth" };

export default async function WealthPage() {
  const { assets, liabilities, prices, currency, locale, today } = await getWealth();
  return (
    <div className="space-y-3 pt-5 sm:px-1 lg:px-2">
      <header className="pb-2">
        <p className="text-xs text-muted-foreground">{currency}</p>
        <h1 className="mt-1 text-4xl leading-tight font-medium tracking-tight">Wealth</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Track what you own, what you owe, and the metal prices used for zakat.
        </p>
      </header>
      <WealthRecords
        assets={assets}
        liabilities={liabilities}
        currency={currency}
        locale={locale}
        priceCard={
          <MetalPrices prices={prices} today={today} currency={currency} locale={locale} />
        }
      />
    </div>
  );
}

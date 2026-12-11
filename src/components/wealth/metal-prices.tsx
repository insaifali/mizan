"use client";

import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { dateAtUtcMidnight } from "@/lib/entries";
import { metalValue } from "@/lib/engines/zakat";
import { formatMoney } from "@/lib/money";
import type { MetalPriceRow } from "@/lib/wealth";
import { saveMetalPrices } from "@/server/wealth";

export function MetalPrices({
  prices,
  today,
  currency,
  locale,
}: {
  prices: MetalPriceRow[];
  today: string;
  currency: string;
  locale: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const formatDate = (date: string) =>
    new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }).format(
      dateAtUtcMidnight(date),
    );

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setError("");
    setBusy(true);
    try {
      const result = await saveMetalPrices({ gold: form.get("gold"), silver: form.get("silver") });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      formElement.reset();
      toast.success("Metal prices saved.");
    } catch {
      setError("Could not save the prices. Reload Wealth to check the latest quotes.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel min-w-0 p-4 sm:p-5" aria-labelledby="prices-title">
      <h2 id="prices-title" className="text-lg font-medium">
        Metal prices
      </h2>
      <p className="text-sm text-muted-foreground">Latest prices per gram</p>
      <dl className="my-4 grid grid-cols-2 gap-2">
        {(["GOLD", "SILVER"] as const).map((metal) => {
          const price = prices.find((item) => item.metal === metal);
          return (
            <div key={metal} className="min-w-0 rounded-lg border bg-panel-raised p-3">
              <dt className="text-xs text-muted-foreground">
                {metal === "GOLD" ? "Gold (24k)" : "Silver (pure)"}
              </dt>
              <dd className="mt-1 font-medium wrap-anywhere">
                {price ? formatMoney(price.pricePerGram, currency, locale) : "No quote"}
              </dd>
              {metal === "GOLD" && (
                <>
                  <dt className="mt-2 border-t pt-2 text-xs text-muted-foreground">
                    Gold (22k equivalent)
                  </dt>
                  <dd className="mt-1 font-medium wrap-anywhere">
                    {price
                      ? formatMoney(
                          metalValue(
                            { kind: "GOLD", grams: "1", karat: 22 },
                            { gold: price.pricePerGram, silver: "0" },
                          ),
                          currency,
                          locale,
                        )
                      : "No quote"}
                  </dd>
                </>
              )}
              {price && (
                <dd className="mt-1 text-xs text-muted-foreground">
                  {formatDate(price.date)} · {price.source === "manual" ? "Manual" : price.source}
                </dd>
              )}
            </div>
          );
        })}
      </dl>
      <form onSubmit={save} className="border-t pt-4">
        <fieldset disabled={busy} className="grid gap-3">
          <legend className="mb-2 text-sm font-medium">Enter prices for {formatDate(today)}</legend>
          <p className="text-xs text-muted-foreground">
            Use {currency} per gram from your preferred source. Enter either or both prices.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <div className="grid min-w-0 gap-2">
              <Label htmlFor="gold-price">24k gold / g</Label>
              <Input id="gold-price" name="gold" inputMode="decimal" />
            </div>
            <div className="grid min-w-0 gap-2">
              <Label htmlFor="silver-price">Silver / g</Label>
              <Input id="silver-price" name="silver" inputMode="decimal" />
            </div>
          </div>
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          <Button className="justify-self-start" type="submit" disabled={busy}>
            {busy ? "Saving…" : "Save prices"}
          </Button>
        </fieldset>
      </form>
    </section>
  );
}

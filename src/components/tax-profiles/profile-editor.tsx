"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TAX_PROFILES_PATH, draftTaxRules, type TaxProfileDraft } from "@/lib/tax-profiles";
import { taxProfileSchema } from "@/lib/validation";
import { saveTaxProfile } from "@/server/tax-profiles";
import { TaxPreview } from "./tax-preview";

export function ProfileEditor({
  initial,
  profileId,
}: {
  initial: TaxProfileDraft;
  profileId?: string;
}) {
  const [draft, setDraft] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();

  function update<K extends keyof TaxProfileDraft>(key: K, value: TaxProfileDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  function updateBracket(index: number, key: "width" | "ratePercent", value: string) {
    setDraft((current) => ({
      ...current,
      brackets: current.brackets.map((bracket, position) =>
        position === index ? { ...bracket, [key]: value } : bracket,
      ),
    }));
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    const parsed = taxProfileSchema.safeParse({
      ...draft,
      ...draftTaxRules(draft),
      yearStartMonth: Number(draft.yearStartMonth),
      yearStartDay: Number(draft.yearStartDay),
      sourceUrl: draft.sourceUrl?.trim() || null,
      validTo: draft.validTo || null,
    });
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      setError(
        issue.path.at(-1) === "rate"
          ? "Enter each tax rate as a percentage with up to two decimal places."
          : issue.path[0] === "name"
            ? "Enter a profile name."
            : issue.message,
      );
      return;
    }
    setBusy(true);
    try {
      const result = await saveTaxProfile(parsed.data, profileId);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      toast.success(profileId ? "Tax profile updated." : "Tax profile created.");
      router.push(TAX_PROFILES_PATH);
    } catch {
      setError("Could not save the profile. Check your profiles before trying again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,0.65fr)]">
      <form
        onSubmit={save}
        onChange={() => {
          if (error) setError("");
        }}
        noValidate
        className="panel min-w-0 p-4 sm:p-5"
      >
        <fieldset disabled={busy} className="grid min-w-0 grid-cols-2 gap-4">
          <legend className="mb-4 text-lg font-medium">Profile rules</legend>
          <a
            href="#tax-profile-preview"
            className="col-span-2 -mt-2 inline-flex min-h-11 w-fit items-center text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground lg:hidden"
          >
            Jump to live preview
          </a>
          <div className="col-span-2 grid gap-2">
            <Label htmlFor="profile-name">Profile name</Label>
            <Input
              id="profile-name"
              value={draft.name}
              required
              onChange={(event) => update("name", event.target.value)}
            />
          </div>
          <div className="grid min-w-0 gap-2">
            <Label htmlFor="profile-country">Country code</Label>
            <Input
              id="profile-country"
              value={draft.countryCode}
              placeholder="LK"
              maxLength={2}
              required
              onChange={(event) => update("countryCode", event.target.value.toUpperCase())}
            />
          </div>
          <div className="grid min-w-0 gap-2">
            <Label htmlFor="profile-currency">Currency code</Label>
            <Input
              id="profile-currency"
              value={draft.currency}
              placeholder="LKR"
              maxLength={3}
              required
              onChange={(event) => update("currency", event.target.value.toUpperCase())}
            />
          </div>
          <div className="grid min-w-0 gap-2">
            <Label htmlFor="profile-month">Tax year start month</Label>
            <Input
              id="profile-month"
              inputMode="numeric"
              value={draft.yearStartMonth}
              required
              onChange={(event) => update("yearStartMonth", event.target.value)}
            />
          </div>
          <div className="grid min-w-0 gap-2">
            <Label htmlFor="profile-day">Tax year start day</Label>
            <Input
              id="profile-day"
              inputMode="numeric"
              value={draft.yearStartDay}
              required
              onChange={(event) => update("yearStartDay", event.target.value)}
            />
          </div>
          <div className="grid min-w-0 gap-2">
            <Label htmlFor="profile-from">Valid from</Label>
            <Input
              id="profile-from"
              type="date"
              value={draft.validFrom}
              required
              onChange={(event) => update("validFrom", event.target.value)}
            />
          </div>
          <div className="grid min-w-0 gap-2">
            <Label htmlFor="profile-to">
              Valid to <span className="font-normal text-muted-foreground">(optional)</span>
            </Label>
            <Input
              id="profile-to"
              type="date"
              value={draft.validTo ?? ""}
              onChange={(event) => update("validTo", event.target.value)}
            />
          </div>
          <div className="col-span-2 grid gap-2">
            <Label htmlFor="profile-relief">Tax-free personal relief</Label>
            <Input
              id="profile-relief"
              inputMode="decimal"
              value={draft.personalRelief}
              required
              onChange={(event) => update("personalRelief", event.target.value)}
            />
          </div>
          <div className="col-span-2 grid gap-2">
            <Label htmlFor="profile-source">
              Source URL <span className="font-normal text-muted-foreground">(optional)</span>
            </Label>
            <Input
              id="profile-source"
              type="url"
              value={draft.sourceUrl ?? ""}
              onChange={(event) => update("sourceUrl", event.target.value)}
            />
          </div>
          <div className="col-span-2 grid gap-2">
            <Label htmlFor="profile-source-note">
              Source note <span className="font-normal text-muted-foreground">(optional)</span>
            </Label>
            <textarea
              id="profile-source-note"
              rows={2}
              className="w-full resize-y rounded-lg border border-input bg-panel-raised px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              value={draft.sourceNote ?? ""}
              onChange={(event) => update("sourceNote", event.target.value)}
            />
          </div>

          <section
            aria-labelledby="bracket-editor-title"
            className="col-span-2 min-w-0 border-t pt-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 id="bracket-editor-title" className="text-lg font-medium">
                  Tax brackets
                </h2>
                <p className="text-xs text-muted-foreground">
                  Each width is the amount taxed at that rate. Balance covers all remaining income.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  setDraft((current) => ({
                    ...current,
                    brackets: [
                      ...current.brackets.slice(0, -1),
                      { width: "", ratePercent: "0" },
                      current.brackets[current.brackets.length - 1],
                    ],
                  }))
                }
              >
                <Plus /> Add bracket
              </Button>
            </div>
            <table className="mt-3 w-full table-fixed text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th scope="col" className="w-10 py-2 font-medium">
                    Band
                  </th>
                  <th scope="col" className="px-1 font-medium">
                    Width
                  </th>
                  <th scope="col" className="w-[30%] px-1 font-medium">
                    Rate (%)
                  </th>
                  <th scope="col" className="w-11">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {draft.brackets.map((bracket, index) => (
                  <tr key={index} className="border-t">
                    <td className="py-1.5">{index + 1}</td>
                    <td className="px-1 py-1">
                      {bracket.width === null ? (
                        <span className="px-1 text-muted-foreground">Balance</span>
                      ) : (
                        <Input
                          value={bracket.width}
                          inputMode="decimal"
                          aria-label={`Bracket ${index + 1} width`}
                          onChange={(event) => updateBracket(index, "width", event.target.value)}
                        />
                      )}
                    </td>
                    <td className="px-1 py-1">
                      <Input
                        value={bracket.ratePercent}
                        inputMode="decimal"
                        aria-label={`Bracket ${index + 1} rate (%)`}
                        onChange={(event) =>
                          updateBracket(index, "ratePercent", event.target.value)
                        }
                      />
                    </td>
                    <td>
                      {bracket.width !== null && (
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          aria-label={`Remove bracket ${index + 1}`}
                          onClick={() =>
                            setDraft((current) => ({
                              ...current,
                              brackets: current.brackets.filter(
                                (_, position) => position !== index,
                              ),
                            }))
                          }
                        >
                          <Trash2 />
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          {error && (
            <p role="alert" className="col-span-2 text-sm text-danger">
              {error}
            </p>
          )}
          <div className="col-span-2 flex flex-wrap justify-end gap-2 border-t pt-4">
            <Button asChild variant="outline">
              <Link href={TAX_PROFILES_PATH}>Cancel</Link>
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Saving…" : "Save profile"}
            </Button>
          </div>
        </fieldset>
      </form>
      <TaxPreview draft={draft} />
    </div>
  );
}

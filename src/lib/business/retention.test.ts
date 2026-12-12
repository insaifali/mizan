import { describe, expect, it } from "vitest";
import { archiveAt, archivedBy, purgeEligibleAt, verifiedRetentionDays } from "./retention";

describe("organisation retention", () => {
  const requested = new Date("2026-12-12T18:15:00Z");
  it("starts archive at exactly seven days and measures verified retention after archive", () => {
    const archived = archiveAt(requested);
    expect(archived.toISOString()).toBe("2026-12-19T18:15:00.000Z");
    expect(archivedBy(archived)).toEqual(requested);
    expect(purgeEligibleAt(requested, 30).toISOString()).toBe("2027-01-18T18:15:00.000Z");
  });
  it("cannot activate permanent deletion with unverified or invalid settings", () => {
    expect(verifiedRetentionDays({ status: "NEEDS_VERIFICATION", days: "365" })).toBeNull();
    expect(verifiedRetentionDays({ status: "VERIFIED", days: "" })).toBeNull();
    expect(verifiedRetentionDays({ status: "VERIFIED", days: "0" })).toBeNull();
    expect(verifiedRetentionDays({ status: "VERIFIED", days: "365" })).toBe(365);
  });
});

import { beforeEach, expect, it, vi } from "vitest";

const fixture = vi.hoisted(() => ({
  requireMembership: vi.fn(),
  requireUser: vi.fn(),
  currentUser: vi.fn(),
  transaction: vi.fn(),
  lockAsOwner: vi.fn(),
  lockOrganisation: vi.fn(),
  writeAudit: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@clerk/nextjs/server", () => ({ currentUser: fixture.currentUser }));
vi.mock("@/server/auth", () => ({
  requireMembership: fixture.requireMembership,
  requireUser: fixture.requireUser,
}));
vi.mock("@/lib/db", () => ({ prisma: { $transaction: fixture.transaction } }));
vi.mock("../organisation-lock", () => ({
  lockAsOwner: fixture.lockAsOwner,
  lockOrganisation: fixture.lockOrganisation,
}));
vi.mock("@/server/audit", () => ({ writeAudit: fixture.writeAudit }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import {
  acceptBusinessInvitation,
  inviteBusinessMember,
  revokeBusinessInvitation,
  updateBusinessMember,
} from "../members";
import { revealOrganisationIdentifiers, saveOrganisationSettings } from "../settings";

beforeEach(() => {
  vi.resetAllMocks();
  fixture.requireUser.mockResolvedValue({ id: "user", clerkId: "clerk-user" });
  fixture.requireMembership.mockResolvedValue({ organisationId: "org" });
});

const memberForm = new FormData();
memberForm.set("memberId", "cabc12345678901234567890");
memberForm.set("intent", "remove");

it("checks owner permissions before reading or writing management data", async () => {
  fixture.requireMembership.mockRejectedValue(new Error("Not found"));
  await expect(inviteBusinessMember("org", new FormData())).rejects.toThrow("Not found");
  for (const action of [revokeBusinessInvitation, updateBusinessMember, saveOrganisationSettings]) {
    await expect(action("org", {}, new FormData())).rejects.toThrow("Not found");
  }
  expect(fixture.requireMembership).toHaveBeenNthCalledWith(1, "org", ["OWNER"]);
  expect(fixture.requireMembership).toHaveBeenCalledTimes(4);
  expect(fixture.transaction).not.toHaveBeenCalled();
});

it("allows only owners and accountants to request unmasked identifiers", async () => {
  fixture.requireMembership.mockRejectedValue(new Error("Not found"));
  await expect(revealOrganisationIdentifiers("org")).rejects.toThrow("Not found");
  expect(fixture.requireMembership).toHaveBeenCalledWith("org", ["OWNER", "ACCOUNTANT"]);
  expect(fixture.transaction).not.toHaveBeenCalled();
});

it("cannot remove an organisation's last owner", async () => {
  const tx = {
    membership: {
      findFirst: vi.fn().mockResolvedValue({ role: "OWNER", userId: "user" }),
      count: vi.fn().mockResolvedValue(1),
      deleteMany: vi.fn(),
    },
  };
  fixture.transaction.mockImplementation((operation) => operation(tx));
  const response = await updateBusinessMember("org", {}, memberForm);
  expect(response.error).toContain("last owner");
  expect(fixture.lockAsOwner).toHaveBeenCalledWith(tx, "org", "user");
  expect(tx.membership.findFirst).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { id: memberForm.get("memberId"), organisationId: "org" },
    }),
  );
  expect(tx.membership.deleteMany).not.toHaveBeenCalled();
  expect(fixture.writeAudit).not.toHaveBeenCalled();
});

it("keeps unverified addresses out and searches only unspent, unexpired invitations for the organisation", async () => {
  const form = new FormData();
  const token = "a".repeat(43);
  form.set("token", token);
  fixture.currentUser.mockResolvedValue({
    id: "clerk-user",
    emailAddresses: [
      { emailAddress: "NotVerified@example.com", verification: { status: "unverified" } },
      { emailAddress: "Verified@example.com", verification: { status: "verified" } },
    ],
  });
  const tx = {
    organisation: {
      findUnique: vi.fn().mockResolvedValue({ id: "org" }),
      findFirst: vi.fn().mockResolvedValue({ id: "org" }),
    },
    invitation: { findFirst: vi.fn().mockResolvedValue(null), updateMany: vi.fn() },
  };
  fixture.transaction.mockImplementation((operation) => operation(tx));
  expect((await acceptBusinessInvitation("org", {}, form)).error).toContain("unavailable");
  const { where } = tx.invitation.findFirst.mock.calls[0][0];
  expect(where).toMatchObject({
    organisationId: "org",
    acceptedAt: null,
    expiresAt: { gt: expect.any(Date) },
    email: { in: ["verified@example.com"] },
    tokenHash: expect.stringMatching(/^[0-9a-f]{64}$/),
  });
  expect(where.tokenHash).not.toContain(token);
  expect(tx.invitation.updateMany).not.toHaveBeenCalled();
  expect(fixture.writeAudit).not.toHaveBeenCalled();
});

import { beforeEach, describe, expect, it, vi } from "vitest";

const { findFirst, findMany, requireUser, update } = vi.hoisted(() => ({
  requireUser: vi.fn(),
  findFirst: vi.fn(),
  findMany: vi.fn(),
  update: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/server/user", () => ({ requireUser }));
vi.mock("@/lib/db", () => ({ prisma: { membership: { findFirst, findMany }, user: { update } } }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`redirect:${path}`);
  },
  notFound: () => {
    throw new Error("not found");
  },
}));

import { GET } from "@/app/start/route";
import { requireMembership } from "@/server/auth";
import { switchWorkspace } from "@/server/business/workspaces";

const member = {
  organisationId: "org-1",
  role: "OWNER",
  organisation: { slug: "owned-business", legalName: "Owned business" },
};

beforeEach(() => {
  vi.resetAllMocks();
  requireUser.mockResolvedValue({
    id: "signed-in-user",
    onboardingComplete: true,
    hasPersonal: true,
    defaultWorkspace: "PERSONAL",
  });
  findMany.mockResolvedValue([]);
});

describe("workspace redirects", () => {
  it("sends a migrated personal user directly to the dashboard", async () => {
    await expect(GET()).rejects.toThrow("redirect:/dashboard");
  });

  it("sends a new user to onboarding", async () => {
    requireUser.mockResolvedValue({ id: "signed-in-user", onboardingComplete: false });
    await expect(GET()).rejects.toThrow("redirect:/onboarding");
    expect(findMany).not.toHaveBeenCalled();
  });

  it("opens a business preference only if it belongs to the user's memberships", async () => {
    requireUser.mockResolvedValue({
      id: "signed-in-user",
      onboardingComplete: true,
      hasPersonal: true,
      defaultWorkspace: "org-1",
    });
    await expect(GET()).rejects.toThrow("redirect:/dashboard");
    findMany.mockResolvedValue([member]);
    await expect(GET()).rejects.toThrow("redirect:/b/owned-business/dashboard");
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ userId: "signed-in-user" }) }),
    );
  });
});

describe("membership and workspace switching", () => {
  it("rejects another user's slug and leaves the preference unchanged", async () => {
    findFirst.mockResolvedValue(null);
    await expect(switchWorkspace("other-business")).rejects.toThrow("not found");
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          userId: "signed-in-user",
          organisation: expect.objectContaining({ slug: "other-business", purgeStartedAt: null }),
        },
      }),
    );
    expect(update).not.toHaveBeenCalled();
  });

  it("opens only the privacy page for an archived workspace", async () => {
    findMany.mockResolvedValue([
      {
        ...member,
        organisation: { ...member.organisation, deletionRequestedAt: new Date(0) },
      },
    ]);
    await expect(switchWorkspace("owned-business")).rejects.toThrow(
      "redirect:/b/owned-business/settings/privacy",
    );
    expect(update).not.toHaveBeenCalled();
  });

  it("rejects a member lacking the required role", async () => {
    findFirst.mockResolvedValue({ ...member, role: "VIEWER" });
    await expect(requireMembership("owned-business", ["ACCOUNTANT"])).rejects.toThrow("not found");
  });

  it("persists the organisation ID resolved by the server", async () => {
    findFirst.mockResolvedValue(member);
    await expect(switchWorkspace("owned-business")).rejects.toThrow(
      "redirect:/b/owned-business/dashboard",
    );
    expect(update).toHaveBeenCalledWith({
      where: { id: "signed-in-user" },
      data: { defaultWorkspace: "org-1" },
    });
  });
});

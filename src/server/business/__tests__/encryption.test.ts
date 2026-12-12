import { afterEach, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { decryptIdentifier, encryptIdentifier, maskIdentifier } from "../encryption";

afterEach(() => vi.unstubAllEnvs());

it("encrypts identifiers with a fresh nonce and binds them to the organisation and field", () => {
  vi.stubEnv("BUSINESS_ENCRYPTION_KEY", "ab".repeat(32));
  const first = encryptIdentifier("TIN-123456", "org-a", "tin");
  const second = encryptIdentifier("TIN-123456", "org-a", "tin");
  expect(first).not.toContain("TIN-123456");
  expect(first).not.toBe(second);
  expect(decryptIdentifier(first, "org-a", "tin")).toBe("TIN-123456");
  expect(() => decryptIdentifier(first, "org-b", "tin")).toThrow();
  expect(() => decryptIdentifier(first, "org-a", "vatNumber")).toThrow();
  const [version, iv, tag, payload] = first.split(".");
  const mutated = (payload[0] === "A" ? "B" : "A") + payload.slice(1);
  expect(() => decryptIdentifier([version, iv, tag, mutated].join("."), "org-a", "tin")).toThrow();
});

it("reads the previous key during rotation and rejects a missing key for writes", () => {
  const old = "ab".repeat(32);
  vi.stubEnv("BUSINESS_ENCRYPTION_KEY", old);
  const encrypted = encryptIdentifier("123456789", "org-a", "vatNumber");
  vi.stubEnv("BUSINESS_ENCRYPTION_KEY", "cd".repeat(32));
  vi.stubEnv("BUSINESS_ENCRYPTION_PREVIOUS_KEY", old);
  expect(decryptIdentifier(encrypted, "org-a", "vatNumber")).toBe("123456789");
  vi.stubEnv("BUSINESS_ENCRYPTION_PREVIOUS_KEY", undefined);
  expect(() => decryptIdentifier(encrypted, "org-a", "vatNumber")).toThrow();
  vi.stubEnv("BUSINESS_ENCRYPTION_KEY", undefined);
  expect(() => encryptIdentifier("123456789", "org-a", "vatNumber")).toThrow();
});

it("shows only the last four characters and masks short identifiers entirely", () => {
  expect(maskIdentifier("202612345")).toBe("••••2345");
  expect(maskIdentifier("1234")).toBe("••••");
});

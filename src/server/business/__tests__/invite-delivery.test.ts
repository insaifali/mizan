import { afterEach, expect, it, vi } from "vitest";

const smtp = vi.hoisted(() => ({ lookup: vi.fn(), create: vi.fn(), send: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("node:dns/promises", () => ({ lookup: smtp.lookup }));
vi.mock("nodemailer", () => ({ default: { createTransport: smtp.create } }));

import { encryptIdentifier } from "../encryption";
import { deliverInvitation } from "../invite-delivery";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

it("uses saved company SMTP, requires TLS and mentions the exact invited email", async () => {
  vi.stubEnv("BUSINESS_ENCRYPTION_KEY", "ab".repeat(32));
  smtp.lookup.mockResolvedValue([{ address: "93.184.215.14", family: 4 }]);
  smtp.create.mockReturnValue({ sendMail: smtp.send });
  smtp.send.mockResolvedValue({ accepted: ["member@example.test"] });
  const config = {
    provider: "custom",
    host: "mail.example.test",
    port: "465",
    from: "invite@example.test",
    username: "mailer@example.test",
    encryptedPassword: encryptIdentifier("fixture-only", "org-a", "smtpPassword"),
  };
  expect(
    await deliverInvitation(
      "member@example.test",
      "https://app.example.test/accept#token",
      "org-a",
      config,
    ),
  ).toBe("sent");
  expect(smtp.create).toHaveBeenCalledWith(
    expect.objectContaining({
      host: "93.184.215.14",
      secure: true,
      port: 465,
      tls: expect.objectContaining({ servername: config.host, rejectUnauthorized: true }),
      auth: { user: config.username, pass: "fixture-only" },
    }),
  );
  expect(smtp.send).toHaveBeenCalledWith(
    expect.objectContaining({
      to: "member@example.test",
      from: config.from,
      text: expect.stringContaining("member@example.test"),
    }),
  );
  expect(
    await deliverInvitation(
      "member@example.test",
      "https://app.example.test/accept#token",
      "org-b",
      config,
    ),
  ).toBe("failed");
  expect(smtp.send).toHaveBeenCalledTimes(1);
});

it("does not connect when settings are absent or the SMTP hostname resolves privately", async () => {
  expect(
    await deliverInvitation("member@example.test", "https://app.example.test", "org", null),
  ).toBe("unconfigured");
  smtp.lookup.mockResolvedValue([{ address: "127.0.0.1", family: 4 }]);
  expect(
    await deliverInvitation("member@example.test", "https://app.example.test", "org", {
      provider: "custom",
      host: "mail.example.test",
      port: "587",
      from: "invite@example.test",
      username: "mailer@example.test",
      encryptedPassword: "fixture",
    }),
  ).toBe("failed");
  expect(smtp.create).not.toHaveBeenCalled();
});

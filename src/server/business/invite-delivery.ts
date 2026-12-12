import "server-only";
import { lookup } from "node:dns/promises";
import ipaddr from "ipaddr.js";
import nodemailer from "nodemailer";
import { savedSmtpSettings } from "@/lib/business/smtp";
import { decryptIdentifier } from "./encryption";

export function inviteLink(orgSlug: string, token: string) {
  const base = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  try {
    const url = new URL(`/b/${orgSlug}/invites/accept`, base);
    if (
      url.protocol !== "https:" &&
      !(url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname))
    )
      return null;
    url.hash = token;
    return url.href;
  } catch {
    return null;
  }
}

export async function deliverInvitation(
  email: string,
  link: string,
  organisationId: string,
  settings: unknown,
) {
  return sendBusinessMail(organisationId, settings, {
    to: email,
    subject: "Mizan Business workspace invitation",
    text: `Your workspace invitation is ready. Use the email address provided by the owner: ${email}. Open the link to confirm that address and set your password, or sign in if you already have a Mizan account. The link expires in 7 days.\n\n${link}`,
  });
}

export async function sendBusinessMail(
  organisationId: string,
  settings: unknown,
  message: { to: string; subject: string; text: string },
) {
  const parsed = savedSmtpSettings.safeParse(settings);
  if (!parsed.success) return "unconfigured";
  const config = parsed.data;
  try {
    const addresses = await lookup(config.host, { all: true });
    if (
      !addresses.length ||
      addresses.some(({ address }) => ipaddr.process(address).range() !== "unicast")
    )
      return "failed";
    // Connect to the validated address so a second DNS lookup cannot change the destination.
    const address = addresses.find((entry) => entry.family === 4) ?? addresses[0];
    const socket = nodemailer.createTransport({
      host: address.address,
      port: Number(config.port),
      secure: config.port === "465",
      requireTLS: config.port !== "465",
      tls: { servername: config.host, minVersion: "TLSv1.2", rejectUnauthorized: true },
      auth: {
        user: config.username,
        pass: decryptIdentifier(config.encryptedPassword, organisationId, "smtpPassword"),
      },
      connectionTimeout: 6000,
      greetingTimeout: 6000,
      socketTimeout: 8000,
      disableFileAccess: true,
      disableUrlAccess: true,
    });
    const result = await socket.sendMail({
      from: config.from,
      ...message,
    });
    return result.accepted.length ? "sent" : "failed";
  } catch {
    return "failed";
  }
}

import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

type Field = "tin" | "vatNumber" | "smtpPassword";

function key(value: string | undefined) {
  if (!value || !/^[a-f\d]{64}$/i.test(value))
    throw new Error("Business encryption key is unavailable.");
  return Buffer.from(value, "hex");
}

export function encryptIdentifier(value: string, organisationId: string, field: Field) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(process.env.BUSINESS_ENCRYPTION_KEY), iv);
  cipher.setAAD(Buffer.from(`${organisationId}:${field}`));
  const payload = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return [
    "v1",
    iv.toString("base64url"),
    cipher.getAuthTag().toString("base64url"),
    payload.toString("base64url"),
  ].join(".");
}

export function decryptIdentifier(envelope: string, organisationId: string, field: Field) {
  const [version, iv, tag, payload, ...extra] = envelope.split(".");
  if (version !== "v1" || !iv || !tag || !payload || extra.length)
    throw new Error("Invalid encrypted identifier.");
  const candidates = [
    process.env.BUSINESS_ENCRYPTION_KEY,
    process.env.BUSINESS_ENCRYPTION_PREVIOUS_KEY,
  ];
  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      const decipher = createDecipheriv(
        "aes-256-gcm",
        key(candidate),
        Buffer.from(iv, "base64url"),
      );
      decipher.setAAD(Buffer.from(`${organisationId}:${field}`));
      decipher.setAuthTag(Buffer.from(tag, "base64url"));
      return Buffer.concat([
        decipher.update(Buffer.from(payload, "base64url")),
        decipher.final(),
      ]).toString("utf8");
    } catch {
      // Try the previous key during a controlled rotation.
    }
  }
  throw new Error("Could not decrypt business identifier.");
}

export function maskIdentifier(value: string) {
  return value.length > 4 ? `••••${value.slice(-4)}` : "••••";
}

import { z } from "zod";

export const smtpSettings = z.object({
  provider: z.enum(["custom", "google"]),
  host: z.hostname().max(253).toLowerCase(),
  port: z.enum(["465", "587", "2525"]),
  username: z
    .string()
    .trim()
    .min(1)
    .max(254)
    .regex(/^[^\r\n\0]+$/),
  from: z.email().max(254),
});
export const savedSmtpSettings = smtpSettings.extend({ encryptedPassword: z.string().min(1) });
export type SmtpSettings = z.infer<typeof smtpSettings>;

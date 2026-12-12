import { z } from "zod";

export const roles = {
  OWNER: "Owner",
  ACCOUNTANT: "Accountant",
  BOOKKEEPER: "Bookkeeper",
  VIEWER: "Viewer",
} as const;
export const roleSchema = z.enum(["OWNER", "ACCOUNTANT", "BOOKKEEPER", "VIEWER"]);
export const memberId = z.cuid();
export const inviteToken = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
export const inviteEmail = z.string().trim().max(254).toLowerCase().pipe(z.email());
export type BusinessFormState = {
  error?: string;
  success?: string;
  inviteLink?: string;
  destination?: string;
};

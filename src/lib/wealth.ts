import type { z } from "zod";
import type { assetSchema, liabilitySchema } from "./validation";

export type AssetValues = z.infer<typeof assetSchema>;
export type LiabilityValues = z.infer<typeof liabilitySchema>;

export type AssetRow = {
  id: string;
  kind: AssetValues["kind"];
  label: string;
  zakatable: boolean;
  amount: string | null;
  grams: string | null;
  karat: number | null;
  purity: string | null;
};

export type LiabilityRow = LiabilityValues & { id: string };
export type MetalPriceRow = {
  metal: "GOLD" | "SILVER";
  pricePerGram: string;
  date: string;
  source: string;
};

export const assetLabels: Record<AssetValues["kind"], string> = {
  CASH: "Cash",
  BANK: "Bank",
  GOLD: "Gold",
  SILVER: "Silver",
  INVESTMENT: "Investment",
  BUSINESS_STOCK: "Business stock",
  RECEIVABLE: "Money owed to you",
  OTHER: "Other",
};

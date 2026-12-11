import { redirect } from "next/navigation";
import { TAX_PROFILES_PATH } from "@/lib/tax-profiles";

export default function SettingsPage() {
  redirect(TAX_PROFILES_PATH);
}

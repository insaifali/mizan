import "server-only";

export function readDocumentForm(form: FormData) {
  if (!(form instanceof FormData)) return null;
  const payload = form.get("payload");
  if (typeof payload !== "string" || payload.length > 40_000) return null;
  try {
    return JSON.parse(payload) as unknown;
  } catch {
    return null;
  }
}

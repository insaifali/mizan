export function r2Endpoint(value: string | undefined) {
  return value &&
    /^https:\/\/[a-f0-9]{32}(?:\.(?:eu|fedramp))?\.r2\.cloudflarestorage\.com\/?$/i.test(value)
    ? new URL(value).origin
    : undefined;
}

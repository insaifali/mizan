export function ungroupAmount(value: string) {
  const raw = value.replaceAll(",", "");
  return /^[+-]?\d*(?:\.\d*)?$/.test(raw) ? raw : value;
}

export function groupAmount(value: string) {
  const raw = ungroupAmount(value);
  const parts = /^([+-]?)(\d+)(\.\d*)?$/.exec(raw);
  if (!parts) return raw;

  const [, sign, integer, fraction = ""] = parts;
  const first = integer.length % 3 || 3;
  const groups = integer.slice(first).match(/\d{3}/g) ?? [];
  return sign + [integer.slice(0, first), ...groups].join(",") + fraction;
}

export function amountCaret(value: string, rawOffset: number, afterSeparator = false) {
  let position = 0;
  while (position < value.length && rawOffset > 0) {
    if (value[position] !== ",") rawOffset--;
    position++;
  }
  if (afterSeparator && value[position] === ",") position++;
  return position;
}

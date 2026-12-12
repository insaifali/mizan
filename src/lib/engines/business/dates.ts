export type DateRange = { start: string; end: string };

export function inRange(value: string, { start, end }: DateRange) {
  return value >= start && value <= end;
}

export function monthEnd(date: Date) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0))
    .toISOString()
    .slice(0, 10);
}

export function addMonths(date: string, months: number) {
  const source = new Date(`${date}T00:00:00Z`);
  const target = new Date(Date.UTC(source.getUTCFullYear(), source.getUTCMonth() + months, 1));
  const lastDay = Number(monthEnd(target).slice(-2));
  target.setUTCDate(Math.min(source.getUTCDate(), lastDay));
  return target.toISOString().slice(0, 10);
}

export function nextMonthDue(date: string, day: number) {
  const month = addMonths(date.slice(0, 7) + "-01", 1);
  return `${month.slice(0, 7)}-${Math.min(day, Number(monthEnd(new Date(month)).slice(-2)))
    .toString()
    .padStart(2, "0")}`;
}

export const won = (n: number | null) =>
  n === null ? "—" : new Intl.NumberFormat("ko-KR").format(Math.round(n));
export function compact(n: number | null) {
  if (n === null) return "—";
  const a = Math.abs(n);
  return a >= 100000000
    ? `${(n / 100000000).toFixed(2)}억`
    : a >= 10000
      ? `${(n / 10000).toFixed(a >= 1000000 ? 0 : 1)}만`
      : won(n);
}
export const pct = (n: number | null) =>
  n === null ? "—" : `${(n * 100).toFixed(1)}%`;
export const kstDate = (date = new Date()) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
export const time = (iso: string | null) =>
  iso
    ? new Intl.DateTimeFormat("ko-KR", {
        timeZone: "Asia/Seoul",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(new Date(iso))
    : "—";
export const stamp = (iso: string) =>
  new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(iso));
export function shiftDate(date: string, days: number) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
export function defaultDates() {
  const to = shiftDate(kstDate(), -1);
  return { from: shiftDate(to, -29), to };
}

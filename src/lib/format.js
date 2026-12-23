const zone = { timeZone: "Asia/Kolkata" };
const day = (ymd) => new Date(`${String(ymd).slice(0, 10)}T00:00:00Z`);
const show = (ymd, options) => (ymd ? day(ymd).toLocaleDateString("en-IN", { ...options, timeZone: "UTC" }) : "");

export const today = () => new Date().toLocaleDateString("en-CA", zone);
export const date = (ymd) => show(ymd, { day: "numeric", month: "short", year: "numeric" });
export const shortDate = (ymd) => show(ymd, { day: "numeric", month: "short" });
export const weekdayDate = (ymd) => show(ymd, { weekday: "long", day: "numeric", month: "long" });
export const monthName = (ym) => show(`${ym}-01`, { month: "long", year: "numeric" });
export const shortMonth = (ym) => show(`${ym}-01`, { month: "short" });
export const range = (from, to) => (from === to ? shortDate(from) : `${shortDate(from)} – ${shortDate(to)}`);
export const daysUntil = (ymd) => Math.round((day(ymd) - day(today())) / 86400000);
export const addDays = (ymd, n) => new Date(day(ymd).getTime() + n * 86400000).toISOString().slice(0, 10);
export const addMonths = (ym, n) => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + n, 1)).toISOString().slice(0, 7);
export const weekday = (ymd) => day(ymd).getUTCDay();
export const time = (iso) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", ...zone });
export const dateTime = (iso) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", ...zone });

export function ago(iso) {
  const minutes = Math.round((Date.now() - new Date(iso)) / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 1440) return `${Math.round(minutes / 60)} h ago`;
  const days = Math.round(minutes / 1440);
  return days === 1 ? "Yesterday" : days < 30 ? `${days} days ago` : date(iso);
}

export const money = (n) => `₹${Math.round(n || 0).toLocaleString("en-IN")}`;
// ₹40.8 lakh, ₹1.2 crore: for totals where the last rupee doesn't matter.
export const bigMoney = (n) => (n >= 1e7 ? `₹${(n / 1e7).toFixed(2)} crore` : n >= 1e5 ? `₹${(n / 1e5).toFixed(1)} lakh` : money(n));
export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const hours = (seconds) => `${Math.floor(seconds / 3600)}h ${String(Math.floor((seconds % 3600) / 60)).padStart(2, "0")}m`;
export const clock = (seconds) => [seconds / 3600, (seconds % 3600) / 60, seconds % 60].map((n) => String(Math.floor(n)).padStart(2, "0")).join(":");
export const initials = (name = "") => name.split(" ").filter(Boolean).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
// "14:00" -> "2:00 pm"
export const hour12 = (hhmm) => `${(+hhmm.slice(0, 2) + 11) % 12 + 1}:${hhmm.slice(3, 5)} ${+hhmm.slice(0, 2) < 12 ? "am" : "pm"}`;
// "03:27:16 pm" -> "3:27 pm"
export const punchTime = (t) => (t ? t.replace(/^0/, "").replace(/:\d\d (?=[ap]m)/i, " ").toLowerCase() : "");

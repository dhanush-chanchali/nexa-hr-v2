export const istDate = (d = new Date()) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
export const istTime = (d) => d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true, timeZone: "Asia/Kolkata" });

const utc = (ymd) => new Date(`${ymd}T00:00:00Z`);
export const addDays = (ymd, n) => new Date(utc(ymd).getTime() + n * 86400000).toISOString().slice(0, 10);
export const weekday = (ymd) => utc(ymd).getUTCDay(); // 0 is Sunday
export const isWeekend = (ymd) => [0, 6].includes(weekday(ymd));
export const isRealDate = (ymd) => /^\d{4}-\d{2}-\d{2}$/.test(ymd) && !Number.isNaN(utc(ymd).getTime()) && utc(ymd).toISOString().startsWith(ymd);
export const daysInMonth = (month) => new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 0)).getUTCDate();
export const monthEnd = (month) => `${month}-${daysInMonth(month)}`;
export const addMonths = (month, n) => new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7) - 1 + n, 1)).toISOString().slice(0, 7);

export function eachDay(from, to) {
  const days = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
  return days;
}

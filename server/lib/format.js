// "50100492817291" -> "XXXX-XXXX-7291"
export function mask(value) {
  if (!value) return null;
  const text = String(value);
  return text.length <= 4 ? "XXXX" : `XXXX-XXXX-${text.slice(-4)}`;
}

// A cell that starts with = + - @ could run as a formula in Excel, so it gets a leading quote.
function csvCell(value) {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return String(value);
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

export function toCsv(headers, rows) {
  return [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
}

export function sendCsv(res, filename, headers, rows) {
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.send(`\ufeff${toCsv(headers, rows)}`);
}

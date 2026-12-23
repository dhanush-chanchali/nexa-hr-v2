// Shift times were saved as "09:00 AM". Everything now uses 24-hour "09:00".
export function up(db) {
  const save = db.prepare("UPDATE shifts SET start_time = ?, end_time = ? WHERE id = ?");
  const to24 = (text) => {
    const m = /^(\d{1,2}):(\d{2}) ?([AP])M$/i.exec(text);
    return m ? `${String((Number(m[1]) % 12) + (m[3].toUpperCase() === "P" ? 12 : 0)).padStart(2, "0")}:${m[2]}` : text;
  };
  for (const s of db.prepare("SELECT * FROM shifts").all()) save.run(to24(s.start_time), to24(s.end_time), s.id);
  // Holidays people can choose to take, rather than days the office is closed.
  db.exec("UPDATE holidays SET optional = 1 WHERE type IN ('Optional Holiday', 'Regional Holiday')");
}

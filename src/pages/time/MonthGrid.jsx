import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Card, Load } from "../../components/ui/index.jsx";
import { useApi } from "../../hooks/useApi.js";
import { addMonths, hours, monthName, today, weekday } from "../../lib/format.js";

const WORDS = { absent: "Absent", none: "", weekend: "", upcoming: "" };

// One month, Sunday to Saturday. children gets the month's data, for figures above the calendar.
export function MonthGrid({ empId, children }) {
  const [month, setMonth] = useState(today().slice(0, 7));
  const from = useApi(`/attendance/month?month=${month}${empId ? `&emp_id=${empId}` : ""}`);
  return (
    <Load from={from}>
      {(d) => (
        <>
          {children?.(d)}
          <Card title={monthName(month)} action={<span className="row" style={{ gap: 2 }}><button type="button" className="icon-button" onClick={() => setMonth(addMonths(month, -1))} aria-label="Previous month"><ChevronLeft size={19} /></button><button type="button" className="icon-button" disabled={month >= today().slice(0, 7)} onClick={() => setMonth(addMonths(month, 1))} aria-label="Next month"><ChevronRight size={19} /></button></span>}>
            <div className="month">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((n) => <span key={n}>{n}</span>)}
              {Array.from({ length: weekday(d.days[0].date) }, (_, i) => <div key={i} />)}
              {d.days.map((x) => {
                const text = x.status === "present" ? (x.active ? "Working" : x.worked_seconds ? hours(x.worked_seconds) : "No check-out") : WORDS[x.status] ?? x.note;
                return <div key={x.date} className={`day ${x.status} ${x.date === d.today ? "today" : ""}`} title={text || undefined} aria-label={`${x.date}: ${text || x.status}`}><b>{Number(x.date.slice(8))}</b><span>{text}</span></div>;
              })}
            </div>
            <div className="legend" style={{ marginTop: 18 }}><span><i />Worked</span><span><i style={{ background: "var(--brass)" }} />Leave</span><span><i style={{ background: "var(--good)" }} />Holiday</span><span><i style={{ background: "var(--bad)" }} />Absent</span></div>
          </Card>
        </>
      )}
    </Load>
  );
}

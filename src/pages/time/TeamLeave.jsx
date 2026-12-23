import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useAuth } from "../../app/auth.jsx";
import { DataTable } from "../../components/ui/DataTable.jsx";
import { Decide } from "../../components/ui/Decide.jsx";
import { Card, Load, Page, Person, Tabs } from "../../components/ui/index.jsx";
import { useApi } from "../../hooks/useApi.js";
import { addMonths, monthName, range, today, weekday } from "../../lib/format.js";

function Calendar({ rows }) {
  const [month, setMonth] = useState(today().slice(0, 7));
  const days = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5), 0)).getUTCDate();
  const away = rows.filter((r) => r.status === "Approved");
  return (
    <Card title={monthName(month)} action={<span className="row" style={{ gap: 2 }}><button type="button" className="icon-button" onClick={() => setMonth(addMonths(month, -1))} aria-label="Previous month"><ChevronLeft size={19} /></button><button type="button" className="icon-button" onClick={() => setMonth(addMonths(month, 1))} aria-label="Next month"><ChevronRight size={19} /></button></span>}>
      <div className="month">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((n) => <span key={n}>{n}</span>)}
        {Array.from({ length: weekday(`${month}-01`) }, (_, i) => <div key={i} />)}
        {Array.from({ length: days }, (_, i) => {
          const d = `${month}-${String(i + 1).padStart(2, "0")}`;
          const weekend = [0, 6].includes(weekday(d));
          const out = weekend ? [] : away.filter((r) => d >= r.start_date && d <= r.end_date).map((r) => r.emp_name.split(" ")[0]);
          return <div key={d} className={`day ${weekend ? "weekend" : out.length ? "leave" : "present"} ${d === today() ? "today" : ""}`} title={out.join(", ") || undefined}><b>{i + 1}</b><span>{out.length > 2 ? `${out.length} away` : out.join(", ")}</span></div>;
        })}
      </div>
    </Card>
  );
}

export function TeamLeave() {
  const { can } = useAuth();
  const from = useApi("/leaves?view=team");
  const [tab, setTab] = useState("waiting");
  const waiting = useMemo(() => (from.data || []).filter((r) => r.status === "Pending"), [from.data]);
  const columns = [
    { key: "emp_name", label: "Name", render: (r) => <Person name={r.emp_name} note={r.department} /> },
    { key: "type", label: "Type" }, { key: "start_date", label: "Dates", render: (r) => range(r.start_date, r.end_date) }, { key: "days", label: "Days", align: "right" },
    { key: "reason", label: "Reason", render: (r) => <span className="muted">{r.reason}</span> },
    { key: "status", label: "", align: "right", render: (r) => <Decide row={r} url={`/leaves/${r.id}/status`} allowed={can("leave:approve", "team")} onDone={from.reload} /> },
  ];
  return (
    <Page title="Leave requests">
      <Tabs label="View" value={tab} onChange={setTab} options={[["waiting", `Waiting (${waiting.length})`], ["all", "All requests"], ["calendar", "Calendar"]]} />
      <Load from={from}>{(rows) => (tab === "calendar" ? <Calendar rows={rows} /> : <DataTable key={tab} rows={tab === "waiting" ? waiting : rows} columns={columns} search={tab === "all" ? "Search by name or type" : null} empty={tab === "waiting" ? "Nothing is waiting" : "No leave yet"} emptyNote={tab === "waiting" ? "New requests will show here." : null} />)}</Load>
    </Page>
  );
}

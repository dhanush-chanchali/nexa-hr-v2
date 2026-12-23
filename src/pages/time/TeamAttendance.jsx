import { useState } from "react";
import { DataTable } from "../../components/ui/DataTable.jsx";
import { Figure, Figures, Load, Modal, Page, Person, Status } from "../../components/ui/index.jsx";
import { useApi } from "../../hooks/useApi.js";
import { punchTime, today, weekdayDate } from "../../lib/format.js";
import { MonthGrid } from "./MonthGrid.jsx";

export function TeamAttendance() {
  const from = useApi("/attendance/today");
  const [state, setState] = useState("");
  const [open, setOpen] = useState(null);
  const columns = [
    { key: "name", label: "Name", render: (r) => <Person name={r.name} note={r.designation} /> },
    { key: "department", label: "Department" },
    { key: "first_in", label: "First in", value: (r) => r.first_in?.replace(/(.*) (am|pm)/i, "$2 $1") || "", render: (r) => <span className="num">{punchTime(r.first_in) || "–"}</span> },
    { key: "status", label: "Today", render: (r) => <Status>{r.status}</Status> },
  ];
  return (
    <Page title="Attendance today" intro={weekdayDate(today())}>
      <Load from={from}>
        {(rows) => {
          const n = (s) => rows.filter((r) => r.status === s).length;
          const states = [...new Set(rows.map((r) => r.status))].sort();
          return (
            <>
              <Figures><Figure label="Working now" value={n("Working")} unit={`of ${rows.length}`} /><Figure label="Checked out" value={n("Checked out")} /><Figure label="On leave" value={n("On leave")} /><Figure label="Not in yet" value={n("Not in yet")} /></Figures>
              <DataTable rows={state ? rows.filter((r) => r.status === state) : rows} rowKey="id" columns={columns} search="Search by name or team" onRow={setOpen} empty="No one matches"
                filters={<select className="input auto" value={state} aria-label="Filter by status" onChange={(e) => setState(e.target.value)}><option value="">Everyone</option>{states.map((s) => <option key={s}>{s}</option>)}</select>} />
            </>
          );
        }}
      </Load>
      {open && <Modal wide title={open.name} onClose={() => setOpen(null)}><MonthGrid empId={open.id}>{(d) => <p className="muted" style={{ marginBottom: 12 }}>{d.counts.present} days worked, {d.counts.leave} on leave, {d.counts.absent} absent</p>}</MonthGrid></Modal>}
    </Page>
  );
}

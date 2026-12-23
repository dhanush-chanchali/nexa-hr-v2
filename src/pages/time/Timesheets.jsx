import { Plus } from "lucide-react";
import { DataTable } from "../../components/ui/DataTable.jsx";
import { Decide } from "../../components/ui/Decide.jsx";
import { FormModal } from "../../components/ui/Form.jsx";
import { Button, Load, Page, Person, Status } from "../../components/ui/index.jsx";
import { useToast } from "../../app/toast.jsx";
import { useNewForm } from "../../hooks/useAction.js";
import { useApi } from "../../hooks/useApi.js";
import { addDays, range, today, weekday } from "../../lib/format.js";
import { post } from "../../services/api.js";

const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday"];
export function Timesheets({ team }) {
  const from = useApi(`/timesheets${team ? "?view=team" : ""}`);
  const [creating, open, close] = useNewForm();
  const notify = useToast();
  const monday = addDays(today(), -((weekday(today()) + 6) % 7));
  const columns = [
    team && { key: "emp_name", label: "Name", render: (r) => <Person name={r.emp_name} note={r.department} /> },
    { key: "week_start", label: "Week", render: (r) => <span className={team ? "" : "strong"}>{range(r.week_start, addDays(r.week_start, 4))}</span> },
    { key: "project", label: "Project", render: (r) => <span>{r.project}<br /><span className="muted small">{r.task}</span></span> },
    ...(team ? [] : DAYS.map((d) => ({ key: d, label: d.slice(0, 3).replace(/^./, (c) => c.toUpperCase()), align: "right" }))),
    { key: "total_hours", label: "Hours", align: "right", render: (r) => <b className="strong">{r.total_hours}</b> },
    { key: "status", label: team ? "" : "Status", align: team ? "right" : "", render: (r) => (team ? <Decide row={r} waiting="Submitted" url={`/timesheets/${r.id}/status`} allowed onDone={from.reload} /> : <Status>{r.status}</Status>) },
  ].filter(Boolean);
  return (
    <Page title="Timesheets" actions={!team && <Button variant="primary" icon={Plus} onClick={open}>Add a week</Button>}>
      <Load from={from}>{(rows) => <DataTable rows={rows} columns={columns} search={team ? "Search by name or project" : null} empty="No timesheets yet" />}</Load>
      {creating && !team && (
        <FormModal title="Add a week" submit="Send for approval" onClose={close} initial={{ week_start: monday }}
          fields={[{ name: "week_start", label: "Any day in the week", type: "date", max: today() }, { name: "project", label: "Project", half: true, maxLength: 100 }, { name: "task", label: "What you worked on", half: true, maxLength: 200 },
            ...DAYS.map((d) => ({ name: d, label: d.replace(/^./, (c) => c.toUpperCase()), type: "number", min: 0, max: 24, step: 0.25, half: true, optional: true }))]}
          onSubmit={async (v) => { await post("/timesheets", Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x ?? undefined]))); await from.reload(); close(); notify("Timesheet sent"); }} />
      )}
    </Page>
  );
}

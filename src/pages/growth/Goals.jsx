import { useState } from "react";
import { Plus } from "lucide-react";
import { useAuth } from "../../app/auth.jsx";
import { useToast } from "../../app/toast.jsx";
import { DataTable } from "../../components/ui/DataTable.jsx";
import { FormModal } from "../../components/ui/Form.jsx";
import { Button, Card, Empty, Load, Page, Person, Status, Track } from "../../components/ui/index.jsx";
import { useAction, useNewForm } from "../../hooks/useAction.js";
import { useApi } from "../../hooks/useApi.js";
import { date, today } from "../../lib/format.js";
import { post, put } from "../../services/api.js";

function Goal({ goal, reload }) {
  const { user } = useAuth();
  const [value, setValue] = useState(goal.progress);
  const [run] = useAction();
  const save = async () => { if (value !== goal.progress) { if (await run(() => put(`/goals/${goal.id}/progress`, { progress: value }), value >= 100 ? "Goal finished" : "Progress saved")) await reload(); else setValue(goal.progress); } };
  return (
    <Card>
      <div className="row between wrap"><div><h2>{goal.title}</h2><p className="muted small" style={{ marginTop: 4 }}>{goal.category}, due {date(goal.target_date)}</p></div>{goal.progress >= 100 ? <Status>Completed</Status> : goal.target_date < today() ? <Status tone="bad">Overdue</Status> : null}</div>
      {goal.key_results && <p style={{ marginTop: 12 }}>{goal.key_results}</p>}
      <div className="row" style={{ marginTop: 18 }}><input className="grow slider" type="range" min="0" max="100" step="5" value={value} disabled={!!user.viewed_by} style={{ "--at": `${value}%` }} aria-label={`Progress on ${goal.title}`} onChange={(e) => setValue(Number(e.target.value))} onPointerUp={save} onKeyUp={save} /><b className="strong num" style={{ width: 48, textAlign: "right" }}>{value}%</b></div>
    </Card>
  );
}

export function Goals({ team }) {
  const from = useApi(`/goals${team ? "?view=team" : ""}`);
  const [creating, open, close] = useNewForm();
  const notify = useToast();
  const columns = [{ key: "emp_name", label: "Name", render: (r) => <Person name={r.emp_name} note={r.department} /> }, { key: "title", label: "Goal" }, { key: "target_date", label: "Due", render: (r) => <span style={r.target_date < today() && r.progress < 100 ? { color: "var(--bad)" } : undefined}>{date(r.target_date)}</span> }, { key: "progress", label: "Progress", render: (r) => <span className="row" style={{ minWidth: 150 }}><span className="grow"><Track value={r.progress} label={r.title} /></span><span className="num small">{r.progress}%</span></span> }];
  return (
    <Page title="Goals" actions={!team && <Button variant="primary" icon={Plus} onClick={open}>Add a goal</Button>}>
      <Load from={from}>{(rows) => (team ? <DataTable rows={rows} columns={columns} search="Search by name or goal" empty="No goals yet" /> : rows.length ? <div className="stack">{rows.map((g) => <Goal key={g.id + g.progress} goal={g} reload={from.reload} />)}</div> : <Card><Empty title="No goals yet">Add one to track it here.</Empty></Card>)}</Load>
      {creating && !team && <FormModal title="Add a goal" onClose={close} fields={[{ name: "title", label: "What do you want to achieve?", maxLength: 200 }, { name: "category", label: "Kind", type: "select", options: ["Delivery", "Quality", "Growth", "Learning"], half: true }, { name: "target_date", label: "Due", type: "date", min: today(), half: true }, { name: "key_results", label: "How will you know it's done?", type: "textarea", optional: true, maxLength: 1000 }]} onSubmit={async (v) => { await post("/goals", v); await from.reload(); close(); notify("Goal added"); }} />}
    </Page>
  );
}

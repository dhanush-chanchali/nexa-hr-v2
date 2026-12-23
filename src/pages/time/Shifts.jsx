import { Plus } from "lucide-react";
import { useState } from "react";
import { useToast } from "../../app/toast.jsx";
import { useAuth } from "../../app/auth.jsx";
import { FormModal } from "../../components/ui/Form.jsx";
import { Button, Card, Empty, Load, Page, Person } from "../../components/ui/index.jsx";
import { useApi } from "../../hooks/useApi.js";
import { addDays, hour12, today, weekday, weekdayDate } from "../../lib/format.js";
import { post } from "../../services/api.js";

const times = (s) => `${hour12(s.start_time)} to ${hour12(s.end_time)}`;

function Roster({ rows }) {
  const [team, setTeam] = useState("");
  const [week, setWeek] = useState(0);
  const start = addDays(today(), -weekday(today()) + week * 7);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const shifts = [...new Set(rows.map((r) => r.shift))];
  const people = [...new Map(rows.map((r) => [r.emp_id, r.emp_name]))].filter(([id]) => !team || rows.some((r) => r.emp_id === id && r.shift === team && days.includes(r.date)));
  const at = new Map(rows.map((r) => [r.emp_id + r.date, r]));
  return (
    <Card flush>
      <div className="table-tools"><select className="input auto" value={week} aria-label="Week" onChange={(e) => setWeek(Number(e.target.value))}><option value={0}>This week</option><option value={1}>Next week</option></select>
        <select className="input auto" value={team} aria-label="Shift" onChange={(e) => setTeam(e.target.value)}><option value="">All shifts</option>{shifts.map((s) => <option key={s}>{s}</option>)}</select></div>
      <div className="table-scroll"><table><thead><tr><th>Name</th>{days.map((d) => <th key={d}>{["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][weekday(d)]} {Number(d.slice(8))}</th>)}</tr></thead>
        <tbody>{people.map(([id, name]) => <tr key={id}><td><Person name={name} size="tiny" /></td>{days.map((d) => { const s = at.get(id + d); return <td key={d} className="small num" title={s ? `${s.shift}, ${times(s)}` : "Off"} style={{ whiteSpace: "nowrap" }}>{s ? <span className={s.start_time === "09:00" ? "muted" : "strong"}>{hour12(s.start_time)}</span> : <span className="muted">Off</span>}</td>; })}</tr>)}</tbody></table></div>
      {!people.length && <Empty slim title="No one is on this shift" />}
    </Card>
  );
}

export function Shifts({ team }) {
  const { user } = useAuth();
  const shifts = useApi("/shifts");
  const roster = useApi(`/shifts/roster${team ? "?view=team" : ""}`);
  const [creating, setCreating] = useState(false);
  const notify = useToast();
  return (
    <Page title="Shifts" intro={team ? "This week and next, by start time." : null} actions={team && !user.viewed_by && <Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>Add a shift type</Button>}>
      {team ? <Load from={roster}>{(rows) => (rows.length ? <Roster rows={rows} /> : <Card><Empty title="No roster yet">No one has been given shifts for these two weeks.</Empty></Card>)}</Load>
        : (
          <Load from={roster}>{(rows) => {
            const mine = rows.filter((r) => r.date >= today());
            return <Card title="Your next shifts">{!mine.length && <Empty slim title="No shifts planned" />}<ul className="list">{mine.map((r) => <li key={r.date}><div className="grow"><div className="strong">{r.date === today() ? "Today" : weekdayDate(r.date)}</div><div className="muted small">{r.shift}</div></div><span className="num keep">{times(r)}</span></li>)}</ul></Card>;
          }}</Load>
        )}
      <Load from={shifts}>{(rows) => <Card title="Shift types"><ul className="list">{rows.map((s) => <li key={s.id}><div className="grow"><div className="strong">{s.name}</div><div className="muted small">{s.type}, {s.grace_mins} minutes' grace</div></div><span className="num">{times(s)}</span></li>)}</ul></Card>}</Load>
      {creating && <FormModal title="Add a shift type" onClose={() => setCreating(false)} initial={{ grace_mins: 15, type: "Standard" }} fields={[{ name: "name", label: "Name", maxLength: 60 }, { name: "start_time", label: "Starts", type: "time", half: true }, { name: "end_time", label: "Ends", type: "time", half: true }, { name: "type", label: "Kind", type: "select", options: ["Standard", "Rotational", "Flexible", "Night Allowance"], half: true }, { name: "grace_mins", label: "Grace, in minutes", type: "number", min: 0, max: 120, half: true }]} onSubmit={async (v) => { await post("/shifts", v); await shifts.reload(); setCreating(false); notify("Shift type added"); }} />}
    </Page>
  );
}

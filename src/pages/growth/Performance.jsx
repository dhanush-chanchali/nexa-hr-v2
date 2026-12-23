import { useState } from "react";
import { Plus, Sparkles } from "lucide-react";
import { useAuth } from "../../app/auth.jsx";
import { useToast } from "../../app/toast.jsx";
import { Bars } from "../../components/ui/Charts.jsx";
import { DataTable } from "../../components/ui/DataTable.jsx";
import { FormModal } from "../../components/ui/Form.jsx";
import { Button, Card, Empty, Figure, Load, Modal, Page, Person } from "../../components/ui/index.jsx";
import { useAction } from "../../hooks/useAction.js";
import { useApi } from "../../hooks/useApi.js";
import { post } from "../../services/api.js";

const score = (n) => (n ? Number(n).toFixed(1) : "–");
const Body = ({ r }) => (
  <div className="stack" style={{ gap: 22 }}><div className="row wrap" style={{ gap: 44 }}><Figure label="Manager's rating" value={score(r.manager_rating)} unit="of 5" /><Figure label="Self rating" value={score(r.self_rating)} unit="of 5" /></div><p className="prose">{r.feedback}</p><dl className="facts">{[["Goals", r.goals_achieved], ["Strengths", r.strengths]].filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></div>
);

function TeamReviews({ rows, reload }) {
  const { can, user } = useAuth();
  const notify = useToast();
  const people = useApi("/employees");
  const [run, busy] = useAction();
  const cycles = [...new Set(rows.map((r) => r.cycle))];
  const [cycle, setCycle] = useState(cycles[0] || "");
  const [open, setOpen] = useState(null);
  const [summary, setSummary] = useState(null);
  const [creating, setCreating] = useState(false);
  const list = rows.filter((r) => r.cycle === cycle);
  const bands = [["4.5 and above", 4.5, 6], ["4.0 to 4.4", 4, 4.5], ["3.5 to 3.9", 3.5, 4], ["3.0 to 3.4", 3, 3.5], ["Below 3.0", 0, 3]].map(([label, lo, hi]) => ({ label, value: list.filter((r) => r.manager_rating >= lo && r.manager_rating < hi).length }));
  const columns = [{ key: "emp_name", label: "Name", render: (r) => <Person name={r.emp_name} note={r.designation} /> }, { key: "department", label: "Department" }, { key: "self_rating", label: "Self", align: "right", render: (r) => score(r.self_rating) }, { key: "manager_rating", label: "Manager", align: "right", render: (r) => <b className="strong">{score(r.manager_rating)}</b> }];
  const write = can("performance:write", "team") && !user.viewed_by;
  return (
    <>
      <div className="row between wrap"><select className="input auto" value={cycle} aria-label="Review cycle" onChange={(e) => setCycle(e.target.value)}>{cycles.map((c) => <option key={c}>{c}</option>)}</select>{write && <Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>Write a review</Button>}</div>
      {list.length > 0 && <Card title="Manager ratings"><Bars items={bands} /></Card>}
      <DataTable rows={list} columns={columns} search="Search by name" onRow={(r) => { setOpen(r); setSummary(null); }} empty="No reviews yet" />
      {open && <Modal wide title={`${open.emp_name}, ${open.cycle}`} onClose={() => setOpen(null)}><Body r={open} />{write && <div style={{ marginTop: 24 }}><Button size="small" icon={Sparkles} disabled={busy} onClick={async () => { const r = await run(() => post("/ai/review", { id: open.id })); if (r) setSummary(r.text); }}>{busy ? "Working…" : "Summarise with AI"}</Button>{summary && <p className="prose" style={{ marginTop: 14 }}>{summary}</p>}</div>}</Modal>}
      {creating && <FormModal wide title="Write a review" submit="Share review" onClose={() => setCreating(false)} initial={{ cycle }} fields={[{ name: "emp_id", label: "Person", type: "select", half: true, options: (people.data || []).filter((p) => p.id !== user.id && (can("performance:write", "org") || rows.some((r) => r.emp_id === p.id) || p.reports_to === user.id)).map((p) => [p.id, p.name]) }, { name: "cycle", label: "Review period", half: true, maxLength: 60 }, { name: "manager_rating", label: "Rating, 1 to 5", type: "number", min: 1, max: 5, step: 0.1, half: true }, { name: "strengths", label: "Strengths", half: true, optional: true }, { name: "feedback", label: "Feedback", type: "textarea", maxLength: 2000, hint: "They can read this" }, { name: "goals_achieved", label: "Goals met", optional: true }]} onSubmit={async (v) => { await post("/performance", v); await reload(); setCreating(false); setCycle(v.cycle); notify("Review shared"); }} />}
    </>
  );
}

export function Performance({ team }) {
  const from = useApi(`/performance${team ? "?view=team" : ""}`);
  return (
    <Page title="Reviews">
      <Load from={from}>{(rows) => (team ? <TeamReviews rows={rows} reload={from.reload} /> : rows.length ? rows.map((r) => <Card key={r.id} title={r.cycle}><Body r={r} /></Card>) : <Card><Empty title="No reviews yet">Your manager's reviews will show here.</Empty></Card>)}</Load>
    </Page>
  );
}

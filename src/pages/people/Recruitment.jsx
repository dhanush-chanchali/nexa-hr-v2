import { useState } from "react";
import { Plus, Sparkles } from "lucide-react";
import { useAuth } from "../../app/auth.jsx";
import { useToast } from "../../app/toast.jsx";
import { FormModal } from "../../components/ui/Form.jsx";
import { Button, Empty, Load, Modal, Page, Segmented } from "../../components/ui/index.jsx";
import { useAction } from "../../hooks/useAction.js";
import { useApi } from "../../hooks/useApi.js";
import { date } from "../../lib/format.js";
import { post, put } from "../../services/api.js";

const STAGES = ["Applied", "Screening", "Interview", "Offer", "Hired", "Rejected"];

function Candidate({ person, onClose, onMoved }) {
  const { can, user } = useAuth();
  const [run, busy] = useAction();
  const [questions, setQuestions] = useState(null);
  const edit = can("recruitment:write", "org") && !user.viewed_by;
  return (
    <Modal title={person.name} onClose={onClose}>
      <div className="stack" style={{ gap: 22 }}>
        <dl className="facts">{[["Role", person.role], ["Experience", person.experience], ["Email", person.email], ["Phone", person.phone || "Not added"], ["Applied", date(person.applied_date)], ["Department", person.department]].map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        {person.notes && <p>{person.notes}</p>}
        {edit && <label className="field"><span>Stage</span><select value={person.stage} disabled={busy} onChange={async (e) => { const stage = e.target.value; if (await run(() => put(`/recruitment/${person.id}/stage`, { stage }), `Moved to ${stage}`)) { await onMoved(); onClose(); } }}>{STAGES.map((s) => <option key={s}>{s}</option>)}</select></label>}
        {edit && <div><Button size="small" icon={Sparkles} disabled={busy} onClick={async () => { const r = await run(() => post("/ai/candidate", { id: person.id })); if (r) setQuestions(r.text); }}>{busy ? "Working…" : "Suggest interview questions"}</Button>{questions && <p className="prose" style={{ marginTop: 14 }}>{questions}</p>}</div>}
      </div>
    </Modal>
  );
}

export function Recruitment() {
  const { can, user } = useAuth();
  const from = useApi("/recruitment");
  const notify = useToast();
  const [view, setView] = useState("active");
  const [creating, setCreating] = useState(false);
  const [open, setOpen] = useState(null);
  const departments = useApi("/departments");
  return (
    <Page title="Recruitment" actions={<><Segmented label="View" value={view} onChange={setView} options={[["active", "In progress"], ["closed", "Closed"]]} />{can("recruitment:write", "org") && !user.viewed_by && <Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>Add a candidate</Button>}</>}>
      <Load from={from}>
        {(rows) => (
          <div className="board">
            {STAGES.filter((s) => ["Hired", "Rejected"].includes(s) === (view === "closed")).map((stage) => {
              const list = rows.filter((r) => r.stage === stage);
              return <section key={stage}><h3>{stage}<span className="muted num">{list.length}</span></h3>{list.map((r) => <button key={r.id} type="button" className="card" onClick={() => setOpen(r)}><span className="strong">{r.name}</span><span className="small">{r.role}</span><span className="muted small">{r.experience}, applied {date(r.applied_date)}</span></button>)}{!list.length && <Empty slim title="No one here" />}</section>;
            })}
          </div>
        )}
      </Load>
      {open && <Candidate person={open} onClose={() => setOpen(null)} onMoved={from.reload} />}
      {creating && <FormModal title="Add a candidate" onClose={() => setCreating(false)} fields={[{ name: "name", label: "Name", half: true }, { name: "role", label: "Role", half: true }, { name: "email", label: "Email", type: "email", half: true }, { name: "phone", label: "Phone", type: "tel", half: true, optional: true }, { name: "department", label: "Department", type: "select", options: (departments.data || []).map((d) => d.name), half: true }, { name: "experience", label: "Experience", half: true, placeholder: "4 years" }, { name: "notes", label: "Notes", type: "textarea", optional: true, maxLength: 500 }]} onSubmit={async (v) => { await post("/recruitment", v); await from.reload(); setCreating(false); notify("Candidate added"); }} />}
    </Page>
  );
}

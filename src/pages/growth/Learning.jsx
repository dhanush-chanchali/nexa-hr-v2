import { useState } from "react";
import { Plus } from "lucide-react";
import { useAuth } from "../../app/auth.jsx";
import { useToast } from "../../app/toast.jsx";
import { DataTable } from "../../components/ui/DataTable.jsx";
import { FormModal } from "../../components/ui/Form.jsx";
import { Button, Card, Empty, Load, Page, Status, Track } from "../../components/ui/index.jsx";
import { useAction } from "../../hooks/useAction.js";
import { useApi } from "../../hooks/useApi.js";
import { date, daysUntil, plural } from "../../lib/format.js";
import { post } from "../../services/api.js";

export function Learning({ admin }) {
  const { user } = useAuth();
  const from = useApi("/trainings");
  const [run, busy] = useAction();
  const [creating, setCreating] = useState(false);
  const notify = useToast();
  const columns = [{ key: "title", label: "Course", render: (r) => <span><span className="strong">{r.title}</span><br /><span className="muted small">{r.category}, {r.duration}</span></span> }, { key: "instructor", label: "Taught by" }, { key: "enrolled", label: "Joined", align: "right" }, { key: "completed", label: "Finished", align: "right" }, { key: "rate", label: "Completion", value: (r) => r.completed / (r.enrolled || 1), render: (r) => <span className="row" style={{ minWidth: 140 }}><span className="grow"><Track value={(r.completed / (r.enrolled || 1)) * 100} label="Completion" /></span><span className="num small">{Math.round((r.completed / (r.enrolled || 1)) * 100)}%</span></span> }];
  return (
    <Page title="Learning" actions={admin && !user.viewed_by && <Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>Add a course</Button>}>
      <Load from={from}>
        {(rows) => (admin ? <DataTable rows={rows} columns={columns} empty="No courses yet" /> : !rows.length ? <Card><Empty title="No courses yet" /></Card> : (
          <div className="grid two even">{rows.map((c) => {
            const joined = c.progress !== null;
            const at = Math.round(((c.progress || 0) / 100) * c.modules);
            return (
              <Card key={c.id}>
                <div className="row between" style={{ alignItems: "flex-start" }}><h2>{c.title}</h2>{c.completed_at ? <Status tone="good">Finished</Status> : c.due_date && <Status tone={daysUntil(c.due_date) < 0 ? "bad" : "warn"}>{daysUntil(c.due_date) < 0 ? "Overdue" : `Due ${date(c.due_date)}`}</Status>}</div>
                <p className="muted small" style={{ margin: "4px 0 20px" }}>{c.duration}, {plural(c.modules, "part")}, with {c.instructor}</p>
                {joined && <Track value={c.progress} label={`${c.title} progress`} />}
                <div className="row between" style={{ marginTop: 16, minHeight: 34 }}><span className="muted small">{c.completed_at ? `Certificate ${c.certificate_no}` : joined ? `${at} of ${c.modules} parts done` : `${plural(c.enrolled, "colleague")} joined`}</span>
                  {!c.completed_at && !user.viewed_by && <Button size="small" disabled={busy} onClick={async () => { if (await run(() => post(`/trainings/${c.id}/advance`), joined ? (at + 1 >= c.modules ? "Course finished" : "Part marked as done") : "You've joined the course")) from.reload(); }}>{joined ? `Mark part ${at + 1} as done` : "Join"}</Button>}</div>
              </Card>
            );
          })}</div>
        ))}
      </Load>
      {creating && <FormModal title="Add a course" onClose={() => setCreating(false)} fields={[{ name: "title", label: "Title", maxLength: 150 }, { name: "category", label: "Kind", type: "select", options: ["Compliance", "Technical", "Leadership", "Communication"], half: true }, { name: "duration", label: "Length", half: true, placeholder: "3 hours" }, { name: "instructor", label: "Taught by", half: true }, { name: "modules", label: "Number of parts", type: "number", min: 1, max: 50, half: true }]} onSubmit={async (v) => { await post("/trainings", v); await from.reload(); setCreating(false); notify("Course added"); }} />}
    </Page>
  );
}

import { useAuth } from "../../app/auth.jsx";
import { Card, Empty, Load, Page, Person, Status, Track } from "../../components/ui/index.jsx";
import { useAction } from "../../hooks/useAction.js";
import { useApi } from "../../hooks/useApi.js";
import { date, shortDate, today } from "../../lib/format.js";
import { put } from "../../services/api.js";

export function Onboarding({ team }) {
  const { user } = useAuth();
  const from = useApi(`/onboarding${team ? "?view=team" : ""}`);
  const [run, busy] = useAction();
  return (
    <Page title={team ? "Onboarding" : "Your onboarding"} intro={team ? "People who joined in the last few months." : null}>
      <Load from={from}>
        {(tasks) => {
          const people = [...new Map(tasks.map((t) => [t.emp_id, t])).values()];
          if (!people.length) return <Card><Empty title={team ? "No one is joining right now" : "Nothing left to do"}>{team ? "New starters will show here." : "Your first-weeks checklist is finished or was never needed."}</Empty></Card>;
          return people.map((p) => {
            const mine = tasks.filter((t) => t.emp_id === p.emp_id);
            const done = mine.filter((t) => t.done_at).length;
            return (
              <Card key={p.emp_id}>
                <div className="row between wrap" style={{ marginBottom: 16 }}><Person name={p.emp_name} note={`${p.designation}, joined ${date(p.join_date)}`} /><span className="muted num">{done} of {mine.length} done</span></div>
                <Track value={(done / mine.length) * 100} label="Onboarding progress" />
                <ul style={{ marginTop: 14 }}>{mine.map((t) => (
                  <li key={t.id} className="row between"><label className="check grow"><input type="checkbox" checked={!!t.done_at} disabled={busy || !!user.viewed_by || (!team && t.owner !== "New hire")} onChange={async (e) => { if (await run(() => put(`/onboarding/${t.id}`, { done: e.target.checked }))) from.reload(); }} /><span className={t.done_at ? "muted" : "strong"}>{t.title}</span></label>
                    {!t.done_at && t.due_date < today() && <Status tone="bad">Overdue</Status>}<span className="muted small">{t.owner === "New hire" && !team ? "You" : t.owner}, {shortDate(t.due_date)}</span></li>
                ))}</ul>
              </Card>
            );
          });
        }}
      </Load>
    </Page>
  );
}

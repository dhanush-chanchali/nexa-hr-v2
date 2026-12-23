import { HandHeart, Heart } from "lucide-react";
import { useAuth } from "../../app/auth.jsx";
import { useToast } from "../../app/toast.jsx";
import { FormModal } from "../../components/ui/Form.jsx";
import { Avatar, Button, Card, Empty, Load, Page } from "../../components/ui/index.jsx";
import { useAction, useNewForm } from "../../hooks/useAction.js";
import { useApi } from "../../hooks/useApi.js";
import { date } from "../../lib/format.js";
import { post } from "../../services/api.js";

export function Kudos() {
  const { user } = useAuth();
  const from = useApi("/kudos");
  const people = useApi("/employees");
  const [creating, open, close] = useNewForm();
  const [run] = useAction();
  const notify = useToast();
  return (
    <Page title="Kudos" intro="Say thank you where everyone can see it." actions={!user.viewed_by && <Button variant="primary" icon={HandHeart} onClick={open}>Send kudos</Button>}>
      <Load from={from}>
        {(rows) => (rows.length ? <div className="grid two even">{rows.map((k) => (
          <Card key={k.id}><div className="row" style={{ marginBottom: 14 }}><Avatar name={k.recipient_name} /><div className="grow"><div className="strong">{k.recipient_name}</div><div className="kudos-badge">{k.badge_type}</div></div></div>
            <p>{k.message}</p><div className="row between" style={{ marginTop: 16 }}><button type="button" className={`like num ${k.liked ? "on" : ""}`} aria-pressed={!!k.liked} aria-label={`Like, ${k.likes} so far`} disabled={!!user.viewed_by} onClick={async () => { if (await run(() => post(`/kudos/${k.id}/like`))) from.reload(); }}><Heart size={17} strokeWidth={1.7} />{k.likes}</button><span className="muted small">From {k.sender_name}, {date(k.created_at)}</span></div></Card>))}</div> : <Card><Empty title="No kudos yet">Be the first to thank someone.</Empty></Card>)}
      </Load>
      {creating && people.data && <FormModal title="Send kudos" submit="Send" onClose={close} fields={[{ name: "recipient_id", label: "Who to?", type: "select", options: people.data.filter((p) => p.id !== user.id).map((p) => [p.id, `${p.name}, ${p.department}`]) }, { name: "badge_type", label: "For being a", type: "select", options: ["Team Player", "Problem Solver", "Customer Hero", "Great Leader", "Fast Learner"] }, { name: "message", label: "What did they do?", type: "textarea", maxLength: 500 }]} onSubmit={async (v) => { await post("/kudos", v); await from.reload(); close(); notify("Kudos sent"); }} />}
    </Page>
  );
}

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useAuth } from "../../app/auth.jsx";
import { useToast } from "../../app/toast.jsx";
import { FormModal } from "../../components/ui/Form.jsx";
import { Button, Card, Confirm, Empty, Load, Page, Status } from "../../components/ui/index.jsx";
import { useAction } from "../../hooks/useAction.js";
import { useApi } from "../../hooks/useApi.js";
import { date } from "../../lib/format.js";
import { del, post } from "../../services/api.js";

export function Announcements() {
  const { can, user } = useAuth();
  const from = useApi("/announcements");
  const [creating, setCreating] = useState(false);
  const [removing, setRemoving] = useState(null);
  const [run] = useAction();
  const notify = useToast();
  const write = can("announcements:write", "org") && !user.viewed_by;
  return (
    <Page title="Announcements" actions={write && <Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>New announcement</Button>}>
      <Load from={from}>
        {(rows) => (rows.length ? <div className="stack">{rows.map((a) => (
          <Card key={a.id}><div className="row between" style={{ alignItems: "flex-start" }}><h2 style={{ fontSize: 19 }}>{a.title}</h2><span className="row" style={{ gap: 4 }}>{!!a.pinned && <Status>Pinned</Status>}{write && <button type="button" className="icon-button" aria-label={`Delete ${a.title}`} onClick={() => setRemoving(a)}><Trash2 size={17} strokeWidth={1.7} /></button>}</span></div>
            <p className="prose" style={{ margin: "10px 0 16px" }}>{a.content}</p><p className="muted small">{a.author}, {date(a.created_at)}</p></Card>))}</div> : <Card><Empty title="No announcements yet" /></Card>)}
      </Load>
      {creating && <FormModal title="New announcement" submit="Publish" onClose={() => setCreating(false)} initial={{ category: "Company News" }} fields={[{ name: "title", label: "Title", maxLength: 150 }, { name: "content", label: "Message", type: "textarea", rows: 6, maxLength: 3000 }, { name: "category", label: "Kind", type: "select", options: ["Company News", "Policy Update", "Events & Culture"] }, { name: "pinned", label: "Keep it at the top", type: "checkbox" }]} onSubmit={async (v) => { await post("/announcements", v); await from.reload(); setCreating(false); notify("Published, and everyone was notified"); }} />}
      {removing && <Confirm title="Delete this announcement?" action="Delete" danger onClose={() => setRemoving(null)} onConfirm={async () => { if (await run(() => del(`/announcements/${removing.id}`), "Deleted")) await from.reload(); setRemoving(null); }}>“{removing.title}” disappears for everyone.</Confirm>}
    </Page>
  );
}

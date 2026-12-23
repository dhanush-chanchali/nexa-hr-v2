import { useState } from "react";
import { Check, X } from "lucide-react";
import { useAuth } from "../../app/auth.jsx";
import { useAction } from "../../hooks/useAction.js";
import { put } from "../../services/api.js";
import { Button, Confirm, Status } from "./index.jsx";

// Approve or decline a request. Shows its status when it's decided, or when it's your own.
export function Decide({ row, url, onDone, allowed, waiting = "Pending" }) {
  const { user } = useAuth();
  const [run, busy] = useAction();
  const [declining, setDeclining] = useState(false);
  if (row.status !== waiting || !allowed || row.emp_id === user.id || user.viewed_by) return <Status>{row.status}</Status>;
  const send = async (status) => { if (await run(() => put(url, { status }), status === "Approved" ? "Approved" : "Declined")) await onDone(); };
  return (
    <span className="row" style={{ gap: 8, justifyContent: "flex-end" }}>
      <Button size="small" icon={Check} disabled={busy} onClick={() => send("Approved")}>Approve</Button>
      <Button size="small" variant="quiet" icon={X} disabled={busy} onClick={() => setDeclining(true)} aria-label={`Decline ${row.emp_name || ""}`} />
      {declining && <Confirm title="Decline this request?" action="Decline" danger onClose={() => setDeclining(false)} onConfirm={async () => { await send("Rejected"); setDeclining(false); }}>{row.emp_name} will be told that it was declined.</Confirm>}
    </span>
  );
}

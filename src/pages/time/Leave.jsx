import { useState } from "react";
import { CalendarPlus } from "lucide-react";
import { useAuth } from "../../app/auth.jsx";
import { DataTable } from "../../components/ui/DataTable.jsx";
import { FormModal } from "../../components/ui/Form.jsx";
import { Button, Confirm, Figure, Figures, Load, Page, Status } from "../../components/ui/index.jsx";
import { useAction, useNewForm } from "../../hooks/useAction.js";
import { useApi } from "../../hooks/useApi.js";
import { date, plural, range, today } from "../../lib/format.js";
import { post, put } from "../../services/api.js";

export function Leave() {
  const { user } = useAuth();
  const rows = useApi("/leaves");
  const balances = useApi("/leaves/balances");
  const [creating, open, close] = useNewForm();
  const [cancelling, setCancelling] = useState(null);
  const [run] = useAction();
  const reload = () => Promise.all([rows.reload(), balances.reload()]);
  const columns = [
    { key: "type", label: "Type", render: (r) => <span className="strong">{r.type}</span> },
    { key: "start_date", label: "Dates", render: (r) => range(r.start_date, r.end_date) },
    { key: "days", label: "Days", align: "right" },
    { key: "reason", label: "Reason", render: (r) => <span className="muted">{r.reason}</span> },
    { key: "status", label: "Status", render: (r) => <span title={r.decision_note || undefined}><Status>{r.status}</Status></span> },
    { key: "act", label: "", sort: false, align: "right", render: (r) => (r.status === "Pending" || (r.status === "Approved" && r.start_date > today())) && !user.viewed_by ? <Button size="small" variant="quiet" onClick={() => setCancelling(r)}>Cancel</Button> : null },
  ];
  return (
    <Page title="Leave" actions={<Button variant="primary" icon={CalendarPlus} onClick={open}>Apply for leave</Button>}>
      <Load from={balances}>{(list) => <Figures>{list.filter((b) => b.quota !== null && b.quota <= 30 && (b.type !== "Paternity Leave" || b.used + b.pending)).map((b) => <Figure key={b.type} label={b.type} value={b.left} unit={`of ${b.quota} days`} note={b.pending ? `${plural(b.pending, "day")} waiting for approval` : `${b.used} used`} />)}</Figures>}</Load>
      <Load from={rows}>{(list) => <DataTable rows={list} columns={columns} empty="No leave yet" emptyNote="Your requests will show here." />}</Load>
      {creating && balances.data && (
        <FormModal title="Apply for leave" submit="Send request" onClose={close} initial={{ start_date: "", end_date: "" }}
          fields={[
            { name: "type", label: "Type of leave", type: "select", options: balances.data.map((b) => [b.type, b.left === null ? `${b.type} (unpaid)` : `${b.type} (${b.left} left)`]) },
            { name: "start_date", label: "First day", type: "date", half: true }, { name: "end_date", label: "Last day", type: "date", half: true }, { name: "reason", label: "Reason", type: "textarea", maxLength: 500, hint: "Your manager sees this. Weekends and holidays aren't counted." },
          ]}
          onSubmit={async (v) => { const made = await post("/leaves", v); await reload(); close(); run(async () => made, `Request sent for ${plural(made.days, "day")}`); }} />
      )}
      {cancelling && <Confirm title="Cancel this leave?" action="Cancel leave" danger onClose={() => setCancelling(null)} onConfirm={async () => { if (await run(() => put(`/leaves/${cancelling.id}/cancel`), "Leave cancelled")) await reload(); setCancelling(null); }}>{cancelling.type}, {date(cancelling.start_date)}. The days go back to your balance.</Confirm>}
    </Page>
  );
}

import { useState } from "react";
import { Plus } from "lucide-react";
import { useAuth } from "../../app/auth.jsx";
import { useToast } from "../../app/toast.jsx";
import { DataTable } from "../../components/ui/DataTable.jsx";
import { FormModal } from "../../components/ui/Form.jsx";
import { Button, Load, Modal, Page, Person, Segmented, Status, Tabs } from "../../components/ui/index.jsx";
import { useAction, useNewForm } from "../../hooks/useAction.js";
import { useApi } from "../../hooks/useApi.js";
import { date } from "../../lib/format.js";
import { post, put } from "../../services/api.js";

const KINDS = ["Payroll Query", "Leave & Attendance", "IT Equipment", "Letter Request", "Policy Question", "Something else"];
export function Helpdesk({ team }) {
  const { user } = useAuth();
  const from = useApi(`/hr-requests${team ? "?view=team" : ""}`);
  const [creating, open, close] = useNewForm();
  const [ticket, setTicket] = useState(null);
  const [tab, setTab] = useState("open");
  const [run, busy] = useAction();
  const notify = useToast();
  const columns = [team && { key: "emp_name", label: "Name", render: (r) => <Person name={r.emp_name} note={r.department} /> }, { key: "subject", label: "Question", render: (r) => <span><span className="strong">{r.subject}</span><br /><span className="muted small">{r.category}</span></span> }, { key: "created_at", label: "Sent", render: (r) => date(r.created_at) }, team && { key: "priority", label: "Priority", render: (r) => (r.priority === "High" ? <Status>High</Status> : r.priority) }, { key: "status", label: "Status", render: (r) => <Status>{r.status}</Status> }].filter(Boolean);
  return (
    <Page title={team ? "HR tickets" : "HR help"} intro={team ? null : "Ask about pay, leave, equipment, letters or anything else."} actions={!team && !user.viewed_by && <Button variant="primary" icon={Plus} onClick={open}>Ask a question</Button>}>
      <Load from={from}>
        {(rows) => {
          const list = rows.filter((r) => (r.status !== "Resolved") === (tab === "open"));
          return <><Tabs label="View" value={tab} onChange={setTab} options={[["open", `Open (${rows.filter((r) => r.status !== "Resolved").length})`], ["done", "Resolved"]]} /><DataTable key={tab} rows={list} columns={columns} search={team ? "Search tickets" : null} onRow={setTicket} empty={tab === "open" ? "Nothing open" : "Nothing resolved yet"} /></>;
        }}
      </Load>
      {ticket && <Modal title={ticket.subject} onClose={() => setTicket(null)}><div className="stack" style={{ gap: 20 }}><p className="muted small">{ticket.emp_name}, {date(ticket.created_at)}, {ticket.category}</p><p className="prose">{ticket.description}</p>{team && !user.viewed_by ? <Segmented label="Status" value={ticket.status} options={["Open", "In Progress", "Resolved"].map((s) => [s, s])} onChange={async (status) => { if (!busy && await run(() => put(`/hr-requests/${ticket.id}/status`, { status }), "Status saved")) { setTicket({ ...ticket, status }); from.reload(); } }} /> : <div><Status>{ticket.status}</Status></div>}</div></Modal>}
      {creating && !team && <FormModal title="Ask a question" submit="Send" onClose={close} initial={{ priority: "Medium" }} fields={[{ name: "category", label: "About", type: "select", options: KINDS, half: true }, { name: "priority", label: "How urgent is it?", type: "select", options: ["Low", "Medium", "High"], half: true }, { name: "subject", label: "Subject", maxLength: 150 }, { name: "description", label: "Details", type: "textarea", maxLength: 2000 }]} onSubmit={async (v) => { await post("/hr-requests", v); await from.reload(); close(); notify("Sent to HR"); }} />}
    </Page>
  );
}

import { useState } from "react";
import { Paperclip, Plus } from "lucide-react";
import { useAuth } from "../../app/auth.jsx";
import { useToast } from "../../app/toast.jsx";
import { DataTable } from "../../components/ui/DataTable.jsx";
import { Decide } from "../../components/ui/Decide.jsx";
import { FormModal } from "../../components/ui/Form.jsx";
import { Button, Figure, Figures, Load, Page, Person, Status, Tabs } from "../../components/ui/index.jsx";
import { useAction, useNewForm } from "../../hooks/useAction.js";
import { useApi } from "../../hooks/useApi.js";
import { date, money, today } from "../../lib/format.js";
import { download, post } from "../../services/api.js";

const CATEGORIES = ["Travel & Fuel", "Meals", "Broadband Allowance", "Office Equipment", "Training", "Other"];
export function Expenses({ team }) {
  const { can } = useAuth();
  const from = useApi(`/expenses${team ? "?view=team" : ""}`);
  const [creating, open, close] = useNewForm();
  const [tab, setTab] = useState("waiting");
  const [run] = useAction();
  const notify = useToast();
  const columns = [
    team && { key: "emp_name", label: "Name", render: (r) => <Person name={r.emp_name} note={r.department} /> },
    { key: "title", label: "Expense", value: (r) => r.title || r.description, render: (r) => <span><span className={team ? "" : "strong"}>{r.title || r.description}</span><br /><span className="muted small">{[r.category, r.merchant].filter(Boolean).join(", ")}</span></span> },
    { key: "date", label: "Date", render: (r) => date(r.date) },
    { key: "file_id", label: "Receipt", sort: false, render: (r) => (r.file_id ? <Button size="small" variant="quiet" icon={Paperclip} onClick={() => run(() => download(`/files/${r.file_id}`))}>Open</Button> : <span className="muted small">None</span>) },
    { key: "amount", label: "Amount", align: "right", render: (r) => <b className="strong">{money(r.amount)}</b> },
    { key: "status", label: team ? "" : "Status", align: team ? "right" : "", render: (r) => (team ? <Decide row={r} url={`/expenses/${r.id}/status`} allowed={can("expense:approve", "team")} onDone={from.reload} /> : <Status>{r.status}</Status>) },
  ].filter(Boolean);
  const sum = (rows, status) => rows.filter((r) => r.status === status).reduce((s, r) => s + r.amount, 0);
  return (
    <Page title={team ? "Expense claims" : "Expenses"} actions={!team && <Button variant="primary" icon={Plus} onClick={open}>Claim an expense</Button>}>
      <Load from={from}>
        {(rows) => {
          const waiting = rows.filter((r) => r.status === "Pending");
          return (
            <>
              <Figures><Figure label="Waiting" value={money(sum(rows, "Pending"))} note={`${waiting.length} ${waiting.length === 1 ? "claim" : "claims"}`} /><Figure label="Approved this year" value={money(sum(rows.filter((r) => r.date.startsWith(today().slice(0, 4))), "Approved"))} /></Figures>
              {team && <Tabs label="View" value={tab} onChange={setTab} options={[["waiting", `Waiting (${waiting.length})`], ["all", "All claims"]]} />}
              <DataTable key={tab} rows={team && tab === "waiting" ? waiting : rows} columns={columns} search={team && tab === "all" ? "Search claims" : null} empty={team ? "Nothing is waiting" : "No claims yet"} />
            </>
          );
        }}
      </Load>
      {creating && !team && (
        <FormModal title="Claim an expense" submit="Send claim" onClose={close} initial={{ date: today() }}
          fields={[{ name: "title", label: "What was it for?", maxLength: 150 }, { name: "amount", label: "Amount in ₹", type: "number", min: 1, step: "0.01", half: true }, { name: "date", label: "Date", type: "date", max: today(), half: true }, { name: "category", label: "Category", type: "select", options: CATEGORIES, half: true }, { name: "merchant", label: "Paid to", optional: true, half: true, maxLength: 100 }, { name: "file_id", label: "Receipt", type: "file", purpose: "receipt", optional: true }]}
          onSubmit={async (v) => { await post("/expenses", v); await from.reload(); close(); notify("Claim sent"); }} />
      )}
    </Page>
  );
}

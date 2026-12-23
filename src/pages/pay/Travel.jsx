import { Plus } from "lucide-react";
import { useAuth } from "../../app/auth.jsx";
import { useToast } from "../../app/toast.jsx";
import { DataTable } from "../../components/ui/DataTable.jsx";
import { Decide } from "../../components/ui/Decide.jsx";
import { FormModal } from "../../components/ui/Form.jsx";
import { Button, Load, Page, Person, Status } from "../../components/ui/index.jsx";
import { useNewForm } from "../../hooks/useAction.js";
import { useApi } from "../../hooks/useApi.js";
import { money, range, today } from "../../lib/format.js";
import { post } from "../../services/api.js";

export function Travel({ team }) {
  const { can } = useAuth();
  const from = useApi(`/travel${team ? "?view=team" : ""}`);
  const [creating, open, close] = useNewForm();
  const notify = useToast();
  const columns = [
    team && { key: "emp_name", label: "Name", render: (r) => <Person name={r.emp_name} note={r.department} /> },
    { key: "destination", label: "Trip", render: (r) => <span><span className="strong">{r.destination}</span><br /><span className="muted small">{r.purpose}</span></span> },
    { key: "departure_date", label: "Dates", render: (r) => range(r.departure_date, r.return_date) }, { key: "estimated_cost", label: "Estimated cost", align: "right", render: (r) => money(r.estimated_cost) },
    { key: "status", label: team ? "" : "Status", align: team ? "right" : "", render: (r) => (team ? <Decide row={r} url={`/travel/${r.id}/status`} allowed={can("travel:approve", "team")} onDone={from.reload} /> : <Status>{r.status}</Status>) },
  ].filter(Boolean);
  return (
    <Page title={team ? "Travel requests" : "Travel"} actions={!team && <Button variant="primary" icon={Plus} onClick={open}>Request a trip</Button>}>
      <Load from={from}>{(rows) => <DataTable rows={rows} columns={columns} empty="No trips yet" />}</Load>
      {creating && !team && <FormModal title="Request a trip" submit="Send request" onClose={close} fields={[{ name: "destination", label: "Where to?", maxLength: 120 }, { name: "departure_date", label: "Leaving", type: "date", min: today(), half: true }, { name: "return_date", label: "Returning", type: "date", min: today(), half: true }, { name: "estimated_cost", label: "Estimated cost in ₹", type: "number", min: 1 }, { name: "purpose", label: "Reason for the trip", type: "textarea", maxLength: 300 }]} onSubmit={async (v) => { await post("/travel", v); await from.reload(); close(); notify("Request sent"); }} />}
    </Page>
  );
}

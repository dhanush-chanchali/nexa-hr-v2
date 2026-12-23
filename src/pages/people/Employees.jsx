import { useState } from "react";
import { Copy, Download, UserPlus } from "lucide-react";
import { useAuth } from "../../app/auth.jsx";
import { useToast } from "../../app/toast.jsx";
import { DataTable } from "../../components/ui/DataTable.jsx";
import { Form, FormModal } from "../../components/ui/Form.jsx";
import { Button, Confirm, Load, Modal, Page, Person, Status, Tabs } from "../../components/ui/index.jsx";
import { useAction, useNewForm } from "../../hooks/useAction.js";
import { useApi } from "../../hooks/useApi.js";
import { date, money, today } from "../../lib/format.js";
import { del, download, post, put } from "../../services/api.js";
import { Access, History, Personal } from "./EmployeeTabs.jsx";

function EmployeeModal({ person, people, onClose, onSaved, fields }) {
  const { can, user, refresh } = useAuth();
  const notify = useToast();
  const [run] = useAction();
  const [tab, setTab] = useState("job");
  const [leaving, setLeaving] = useState(false);
  const edit = can("employees:write", "org") && !user.viewed_by;
  const tabs = [["job", "Job"], can("pii:read", "org") && ["personal", "Personal"], ["history", "History"], can("users:manage", "org") && person.status === "Active" && ["access", "Access"]].filter(Boolean);
  const manager = people.find((p) => p.id === person.reports_to);
  const facts = [["Email", person.email], ["Phone", person.phone || "Not added"], ["Department", person.department], ["Location", person.location], ["Manager", manager?.name || "None"], ["Joined", date(person.join_date)], "salary" in person && ["Monthly salary", money(person.salary)], ["Employee ID", person.id]].filter(Boolean);
  return (
    <Modal wide title={person.name} onClose={onClose}>
      <Tabs label="Section" value={tab} onChange={setTab} options={tabs} />
      <div style={{ paddingTop: 22 }}>
        {tab === "job" && (edit ? <Form fields={fields} initial={{ ...person, reports_to: person.reports_to || "" }} submit="Save changes" onSubmit={async (v) => { await put(`/employees/${person.id}`, Object.fromEntries(fields.map((f) => [f.name, v[f.name]]).filter(([k, x]) => k !== "salary" || x !== null))); notify("Changes saved"); await onSaved(); onClose(); }} />
          : <dl className="facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>)}
        {tab === "personal" && <Personal id={person.id} />}
        {tab === "history" && <History id={person.id} people={people} />}
        {tab === "access" && <Access id={person.id} />}
      </div>
      {tab === "job" && person.status === "Active" && person.id !== user.id && !user.viewed_by && (edit || can("users:view_as", "org")) && (
        <div className="row wrap" style={{ marginTop: 26, paddingTop: 18, borderTop: "1px solid var(--line)" }}>
          {can("users:view_as", "org") && <Button size="small" onClick={async () => { if (await run(() => post("/auth/view-as", { emp_id: person.id }))) { location.hash = "/employee/dashboard"; await refresh(); } }}>View the app as {person.name.split(" ")[0]}</Button>}
          {edit && <Button size="small" variant="danger" onClick={() => setLeaving(true)}>Mark as left</Button>}
        </div>
      )}
      {leaving && <Confirm title={`Has ${person.name} left?`} action="Mark as left" danger onClose={() => setLeaving(false)} onConfirm={async () => { if (await run(() => del(`/employees/${person.id}`), `${person.name} no longer has access`)) { await onSaved(); onClose(); } else setLeaving(false); }}>They'll be signed out now and can't sign in again. Their records are kept.</Confirm>}
    </Modal>
  );
}

function Welcome({ made, onClose }) {
  const notify = useToast();
  return (
    <Modal title={`${made.employee.name} is added`} onClose={onClose}>
      <p>Give them this temporary password. They choose their own when they first sign in. <span className="strong">It won't be shown again.</span></p>
      <div className="slip-net" style={{ marginTop: 20 }}><span><span className="muted small">{made.employee.email}</span><br /><b style={{ fontSize: 22, letterSpacing: 0 }}>{made.temporary_password}</b></span><Button size="small" icon={Copy} onClick={() => navigator.clipboard.writeText(made.temporary_password).then(() => notify("Copied"), () => notify("Couldn't copy. Select the text instead.", "bad"))}>Copy</Button></div>
      <div className="modal-foot"><Button variant="primary" onClick={onClose}>Done</Button></div>
    </Modal>
  );
}

export function Employees() {
  const { can, user } = useAuth();
  const org = can("employees:read", "org");
  const [status, setStatus] = useState("Active");
  const [dept, setDept] = useState("");
  const from = useApi(`/employees?status=${org ? status : "Active"}`);
  const departments = useApi("/departments");
  const locations = useApi("/locations");
  const [creating, open, close] = useNewForm();
  const [chosen, setChosen] = useState(null);
  const [made, setMade] = useState(null);
  const [run, busy] = useAction();
  const people = from.data || [];
  const add = can("employees:write", "org") && !user.viewed_by;
  // A manager sees the people below them, at any level.
  const below = (id, seen = new Set()) => { for (const p of people) if (p.reports_to === id && !seen.has(p.id)) { seen.add(p.id); below(p.id, seen); } return seen; };
  const team = org ? null : below(user.id);
  const rows = people.filter((p) => (!team || team.has(p.id)) && (!dept || p.department === dept));
  const fields = (id) => [
    { name: "name", label: "Full name", half: true, maxLength: 100 }, { name: "email", label: "Work email", type: "email", half: true },
    { name: "designation", label: "Role", half: true, maxLength: 100 }, { name: "department", label: "Department", type: "select", half: true, options: (departments.data || []).map((d) => d.name) },
    { name: "location", label: "Location", type: "select", half: true, options: (locations.data || []).map((l) => l.name) }, { name: "reports_to", label: "Manager", type: "select", half: true, optional: true, options: people.filter((p) => p.id !== id && p.status === "Active").map((p) => [p.id, `${p.name}, ${p.designation}`]) },
    { name: "phone", label: "Phone", type: "tel", half: true, optional: true }, !id && { name: "join_date", label: "First day", type: "date", half: true }, can("salary:write", "org") && id !== user.id && { name: "salary", label: "Monthly salary in ₹", type: "number", min: 1, half: true, optional: true },
  ].filter(Boolean);
  const columns = [
    { key: "name", label: "Name", value: (r) => `${r.name} ${r.designation} ${r.id}`, render: (r) => <Person name={r.name} note={r.designation} /> }, { key: "department", label: "Department" }, { key: "location", label: "Location" }, { key: "join_date", label: "Joined", render: (r) => date(r.join_date) },
    can("salary:read", "org") && { key: "salary", label: "Monthly salary", align: "right", render: (r) => money(r.salary) }, status !== "Active" && { key: "status", label: "Status", render: (r) => <Status>{r.status === "Inactive" ? "Left" : r.status}</Status> },
  ].filter(Boolean);
  return (
    <Page title={org ? "Employees" : "Your team"} actions={<>{can("reports:read", "org") && <Button icon={Download} disabled={busy} onClick={() => run(() => download("/system/export-csv"), "List downloaded")}>Download list</Button>}{add && <Button variant="primary" icon={UserPlus} onClick={open}>Add an employee</Button>}</>}>
      <Load from={from}>{() => <DataTable rows={rows} columns={columns} search="Search by name, role or ID" onRow={setChosen} empty="No one here yet"
        filters={<>{org && <select className="input auto" value={dept} aria-label="Department" onChange={(e) => setDept(e.target.value)}><option value="">All departments</option>{(departments.data || []).map((d) => <option key={d.name}>{d.name}</option>)}</select>}{org && <select className="input auto" value={status} aria-label="Status" onChange={(e) => setStatus(e.target.value)}><option value="Active">Working here</option><option value="Inactive">Left</option><option value="All">Everyone</option></select>}</>} />}</Load>
      {chosen && <EmployeeModal key={chosen.id} person={chosen} people={people} fields={fields(chosen.id)} onClose={() => setChosen(null)} onSaved={from.reload} />}
      {creating && add && departments.data && locations.data && from.data && <FormModal wide title="Add an employee" submit="Add employee" onClose={close} initial={{ join_date: today() }} fields={fields(null)} onSubmit={async (v) => { const res = await post("/employees", Object.fromEntries(Object.entries(v).filter(([, x]) => x !== null))); await from.reload(); close(); setMade(res); }} />}
      {made && <Welcome made={made} onClose={() => setMade(null)} />}
    </Page>
  );
}

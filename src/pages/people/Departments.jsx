import { useState } from "react";
import { Plus } from "lucide-react";
import { useAuth } from "../../app/auth.jsx";
import { useToast } from "../../app/toast.jsx";
import { DataTable } from "../../components/ui/DataTable.jsx";
import { FormModal } from "../../components/ui/Form.jsx";
import { Button, Load, Page } from "../../components/ui/index.jsx";
import { useApi } from "../../hooks/useApi.js";
import { money } from "../../lib/format.js";
import { post, put } from "../../services/api.js";

export function Departments() {
  const { can, user } = useAuth();
  const from = useApi("/departments");
  const notify = useToast();
  const [open, setOpen] = useState(null);
  const edit = can("org:write", "org") && !user.viewed_by;
  const pay = from.data?.[0] && "total_payroll" in from.data[0];
  const columns = [{ key: "name", label: "Department", render: (d) => <span className="strong">{d.name}</span> }, { key: "code", label: "Code" }, { key: "headcount", label: "People", align: "right" }, pay && { key: "total_payroll", label: "Monthly salaries", align: "right", render: (d) => money(d.total_payroll) }].filter(Boolean);
  return (
    <Page title="Departments" actions={edit && <Button variant="primary" icon={Plus} onClick={() => setOpen({})}>Add a department</Button>}>
      <Load from={from}>{(rows) => <DataTable rows={rows} rowKey="dept_id" columns={columns} onRow={edit ? setOpen : undefined} />}</Load>
      {open && <FormModal title={open.dept_id ? `Edit ${open.name}` : "Add a department"} initial={{ name: open.name, code: open.code }} onClose={() => setOpen(null)} fields={[{ name: "name", label: "Name", maxLength: 60 }, { name: "code", label: "Short code", maxLength: 8, hint: "Up to 8 letters, like ENG" }]} onSubmit={async (v) => { await (open.dept_id ? put(`/departments/${open.dept_id}`, v) : post("/departments", v)); await from.reload(); setOpen(null); notify("Department saved"); }} />}
    </Page>
  );
}

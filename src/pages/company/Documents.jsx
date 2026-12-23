import { useState } from "react";
import { Download, FileText, Upload } from "lucide-react";
import { useAuth } from "../../app/auth.jsx";
import { useToast } from "../../app/toast.jsx";
import { DataTable } from "../../components/ui/DataTable.jsx";
import { FormModal } from "../../components/ui/Form.jsx";
import { Button, Card, Load, Page } from "../../components/ui/index.jsx";
import { useAction } from "../../hooks/useAction.js";
import { useApi } from "../../hooks/useApi.js";
import { date } from "../../lib/format.js";
import { download, post } from "../../services/api.js";

export function Documents({ team }) {
  const { user } = useAuth();
  const from = useApi(`/documents${team ? "?view=team" : ""}`);
  const [adding, setAdding] = useState(false);
  const [run, busy] = useAction();
  const notify = useToast();
  const get = (d) => (d.file_id ? <Button size="small" variant="quiet" icon={Download} disabled={busy} onClick={() => run(() => download(`/files/${d.file_id}`), "Downloaded")}>Download</Button> : <span className="muted small">No file</span>);
  const columns = [{ key: "title", label: "Document", render: (d) => <span className="row"><FileText size={19} strokeWidth={1.5} className="muted" /><span><span className="strong">{d.title}</span><br /><span className="muted small">{d.file_type}, {d.file_size}</span></span></span> }, team && { key: "emp_name", label: "Belongs to" }, { key: "category", label: "Kind" }, { key: "upload_date", label: "Added", render: (d) => date(d.upload_date) }, { key: "file_id", label: "", sort: false, align: "right", render: get }].filter(Boolean);
  return (
    <Page title="Documents" actions={!team && !user.viewed_by && <Button variant="primary" icon={Upload} onClick={() => setAdding(true)}>Add a document</Button>}>
      <Load from={from}>
        {(rows) => {
          const policies = rows.filter((d) => !d.emp_id);
          return <>{policies.length > 0 && <Card title="Company policies"><ul className="list">{policies.map((d) => <li key={d.id}><FileText size={19} strokeWidth={1.5} className="muted" /><div className="grow"><div className="strong">{d.title}</div><div className="muted small">Updated {date(d.upload_date)}</div></div>{get(d)}</li>)}</ul></Card>}
            <DataTable rows={rows.filter((d) => d.emp_id)} columns={columns} search={team ? "Search by name or document" : null} empty="No documents yet" emptyNote={team ? null : "Add contracts, certificates or ID copies. Only you and HR can open them."} /></>;
        }}
      </Load>
      {adding && <FormModal title="Add a document" onClose={() => setAdding(false)} fields={[{ name: "file_id", label: "File", type: "file", purpose: "document" }, { name: "title", label: "Name", maxLength: 150 }, { name: "category", label: "Kind", type: "select", options: ["Contract", "Identity", "Tax", "Education", "Other"] }]} onSubmit={async (v) => { await post("/documents", v); await from.reload(); setAdding(false); notify("Document added"); }} />}
    </Page>
  );
}

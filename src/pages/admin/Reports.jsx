import { useState } from "react";
import { Download } from "lucide-react";
import { useAuth } from "../../app/auth.jsx";
import { Button, Card, Page } from "../../components/ui/index.jsx";
import { useAction } from "../../hooks/useAction.js";
import { useApi } from "../../hooks/useApi.js";
import { monthName } from "../../lib/format.js";
import { download } from "../../services/api.js";

export function Reports() {
  const { can } = useAuth();
  const [run, busy] = useAction();
  const runs = useApi(can("payroll:read", "org") ? "/payroll/runs" : null);
  const [month, setMonth] = useState("");
  const chosen = month || runs.data?.runs[0]?.month;
  const get = (path) => <Button icon={Download} disabled={busy} onClick={() => run(() => download(path), "Report downloaded")}>Download</Button>;
  return (
    <Page title="Reports" intro="Each report is a CSV file that opens in Excel or Google Sheets.">
      <Card><ul className="list">
        <li><div className="grow"><div className="strong">Employee list</div><div className="muted small">Everyone, past and present{can("salary:read", "org") ? ", with salaries" : ""}</div></div>{get("/system/export-csv")}</li>
        {chosen && <li className="wrap"><div className="grow"><div className="strong">Payroll register</div><div className="muted small">Every earning and deduction, by person</div></div><select className="input auto" value={chosen} aria-label="Month" onChange={(e) => setMonth(e.target.value)}>{runs.data.runs.map((r) => <option key={r.month} value={r.month}>{monthName(r.month)}</option>)}</select>{get(`/payroll/runs/${chosen}/export`)}</li>}
        {can("audit:read", "org") && <li><div className="grow"><div className="strong">Activity log</div><div className="muted small">Who did what, latest 10,000 entries</div></div>{get("/audit/export")}</li>}
      </ul></Card>
    </Page>
  );
}

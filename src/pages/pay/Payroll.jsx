import { useState } from "react";
import { Download } from "lucide-react";
import { useAuth } from "../../app/auth.jsx";
import { DataTable } from "../../components/ui/DataTable.jsx";
import { Button, Card, Confirm, Empty, Figure, Figures, Load, Modal, Page, Person, Status } from "../../components/ui/index.jsx";
import { useAction } from "../../hooks/useAction.js";
import { useApi } from "../../hooks/useApi.js";
import { bigMoney, date, money, monthName, plural, today } from "../../lib/format.js";
import { download, post } from "../../services/api.js";
import { Slip } from "./Payslips.jsx";

export function Payroll() {
  const { can, user } = useAuth();
  const runs = useApi("/payroll/runs");
  const [chosen, setChosen] = useState(null);
  const month = chosen || runs.data?.next || runs.data?.runs[0]?.month;
  const detail = useApi(month ? `/payroll/runs/${month}` : null);
  const settings = useApi("/settings");
  const [run, busy] = useAction();
  const [confirming, setConfirming] = useState(false);
  const [slip, setSlip] = useState(null);
  const columns = [
    { key: "name", label: "Name", render: (r) => <Person name={r.name} note={r.designation} /> },
    { key: "department", label: "Department" }, { key: "lop_days", label: "Unpaid days", align: "right" },
    { key: "gross", label: "Gross", align: "right", render: (r) => money(r.gross) }, { key: "totalDeductions", label: "Deductions", align: "right", render: (r) => money(r.totalDeductions) }, { key: "net", label: "Take-home", align: "right", render: (r) => <b className="strong">{money(r.net)}</b> },
  ];
  const open = detail.data?.status === "Ready";
  return (
    <Page title="Payroll" intro="Works out each person's pay from salary, attendance and leave. It doesn't move any money: pay people from your bank as usual."
      actions={detail.data && (open ? can("payroll:run", "org") && !user.viewed_by && <Button variant="primary" onClick={() => setConfirming(true)}>Finish {monthName(month)}</Button> : <Button icon={Download} disabled={busy} onClick={() => run(() => download(`/payroll/runs/${month}/export`), "Register downloaded")}>Download register</Button>)}>
      <Load from={runs}>
        {({ runs: list, next }) => (
          <div className="slip-layout">
            <nav className="card slip-list" aria-label="Months" style={{ padding: 8 }}>
              {next && <button type="button" className={month === next ? "on" : ""} onClick={() => setChosen(next)}><span className="strong">{monthName(next)}</span><Status tone="warn">To do</Status></button>}
              {list.slice(0, 12).map((r) => <button key={r.month} type="button" className={month === r.month ? "on" : ""} onClick={() => setChosen(r.month)}><span className="strong">{monthName(r.month)}</span><span className="muted small">{bigMoney(r.net)}</span></button>)}
            </nav>
            <Load from={detail}>
              {(d) => (
                <div className="stack" style={{ gap: 20 }}>
                  <Figures><Figure label="People" value={d.totals.employees} /><Figure label="Gross" value={bigMoney(d.totals.gross).split(" ")[0]} unit={bigMoney(d.totals.gross).split(" ")[1]} /><Figure label="Deductions" value={bigMoney(d.totals.deductions).split(" ")[0]} unit={bigMoney(d.totals.deductions).split(" ")[1]} /><Figure label="Take-home" value={bigMoney(d.totals.net).split(" ")[0]} unit={bigMoney(d.totals.net).split(" ")[1]} note={`Pay date ${date(d.pay_date)}`} /></Figures>
                  {open && today().startsWith(d.month) && <p className="muted">{monthName(d.month)} isn't over yet, so attendance can still change these figures.</p>}
                  {d.skipped.length > 0 && <Card><h2>{plural(d.skipped.length, "person", "people")} left out</h2><p className="muted" style={{ marginTop: 6 }}>{d.skipped.map((s) => s.name).join(", ")} {d.skipped.length === 1 ? "has" : "have"} no salary set.</p></Card>}
                  {d.slips.length ? <DataTable rows={d.slips} rowKey="emp_id" columns={columns} search="Search by name or team" onRow={d.status === "Finalised" ? setSlip : undefined} /> : <Card><Empty title="No one to pay yet">Set a salary for at least one employee.</Empty></Card>}
                </div>
              )}
            </Load>
          </div>
        )}
      </Load>
      {confirming && <Confirm title={`Finish ${monthName(month)}?`} action="Finish payroll" onClose={() => setConfirming(false)} onConfirm={async () => { if (await run(() => post(`/payroll/runs/${month}`), `${monthName(month)} payslips are ready`)) { setChosen(month); await Promise.all([runs.reload(), detail.reload()]); } setConfirming(false); }}>
        {plural(detail.data.totals.employees, "payslip")} will be published, {money(detail.data.totals.net)} in total. They can't be changed afterwards.{today().startsWith(month) ? ` ${monthName(month)} isn't over, so later absences won't be counted.` : ""}</Confirm>}
      {slip && <Modal wide title={slip.name} onClose={() => setSlip(null)}><Slip slip={slip} company={settings.data?.company_name} /></Modal>}
    </Page>
  );
}

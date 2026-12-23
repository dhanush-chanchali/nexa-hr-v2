import { Bars, Columns } from "../../components/ui/Charts.jsx";
import { Card, Empty, Figure, Figures, Load, Page } from "../../components/ui/index.jsx";
import { useApi } from "../../hooks/useApi.js";
import { date, money, monthName, shortMonth } from "../../lib/format.js";

export function Salary() {
  return (
    <Page title="Salary">
      <Load from={useApi("/payroll/salary")}>
        {(d) => (
          <>
            <Figures><Figure label="Monthly salary" value={money(d.monthly)} note="Before deductions" /><Figure label="Yearly salary" value={money(d.monthly * 12)} />{d.latest && <Figure label={`${monthName(d.latest.month)} take-home`} value={money(d.latest.net)} />}</Figures>
            {!d.latest ? <Card><Empty title="No payslips yet">The breakdown appears after your first payroll.</Empty></Card> : (
              <div className="grid two">
                <Card title="How your salary is made up"><Bars format={money} items={d.latest.earnings.map((e) => ({ label: e.label.replace(" allowance", ""), value: e.full }))} /></Card>
                <Card title="What comes off it"><Bars format={money} max={d.latest.gross / 4} items={d.latest.deductions.map((e) => ({ label: e.label.replace(/ \(.*/, ""), value: e.amount }))} /><p className="muted small" style={{ marginTop: 20 }}>Based on {monthName(d.latest.month)}. Income tax uses the new tax regime.</p></Card>
                <Card title="Take-home by month"><Columns label="Take-home by month" format={money} items={d.history.map((h) => ({ label: shortMonth(h.month), title: monthName(h.month), value: h.net }))} /></Card>
                <Card title="Salary changes"><ul className="list">{d.revisions.map((r) => <li key={r.effective_from}><div className="grow"><div className="strong">{r.reason}</div><div className="muted small">From {date(r.effective_from)}</div></div><span className="strong num">{money(r.monthly_gross)}</span></li>)}</ul></Card>
              </div>
            )}
          </>
        )}
      </Load>
    </Page>
  );
}

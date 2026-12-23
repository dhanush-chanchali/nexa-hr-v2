import { useState } from "react";
import { Printer } from "lucide-react";
import { useApi } from "../../hooks/useApi.js";
import { Brand } from "../../components/layout/Brand.jsx";
import { Button, Card, Empty, Load, Page } from "../../components/ui/index.jsx";
import { date, money, monthName, plural } from "../../lib/format.js";

const Line = ({ label, amount, total }) => <div className={`slip-line num ${total ? "total" : ""}`}><span>{label}</span><span>{money(amount)}</span></div>;

export function Slip({ slip, company }) {
  const facts = [["Name", slip.name], ["Employee ID", slip.emp_id], ["Role", slip.designation], ["Department", slip.department], ["PAN", slip.pan], ["UAN", slip.uan], ["Bank", <>{slip.bank_name} <span className="keep">{slip.bank_account}</span></>], ["Paid days", `${slip.days_in_month - slip.lop_days} of ${slip.days_in_month}`]];
  return (
    <article className="card slip">
      <div className="slip-top"><div><Brand /><p className="muted small" style={{ marginTop: 10 }}>{company}</p></div><div><h2>{monthName(slip.month)}</h2><p className="muted small">Payslip {slip.number}<br />Paid {date(slip.pay_date)}</p></div></div>
      <dl className="facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v || "Not added"}</dd></div>)}</dl>
      <div className="slip-cols">
        <div><h3>Earnings</h3>{slip.earnings.map((e) => <Line key={e.code} {...e} />)}<Line total label="Gross pay" amount={slip.gross} /></div>
        <div><h3>Deductions</h3>{slip.deductions.filter((d) => d.amount).map((d) => <Line key={d.code} {...d} />)}<Line total label="Total deductions" amount={slip.totalDeductions} /></div>
      </div>
      {slip.lop_days > 0 && <p className="muted small" style={{ marginBottom: 20 }}>{plural(slip.lop_days, "unpaid day")} took {money(slip.monthly_gross - slip.gross)} off your usual {money(slip.monthly_gross)}.</p>}
      <div className="slip-net"><span>Take-home pay</span><b className="num">{money(slip.net)}</b></div>
      <p className="muted small" style={{ marginTop: 20 }}>On top of this, the company paid {slip.employer.map((e) => `${money(e.amount)} for ${e.label.replace("Company ", "").toLowerCase().replace("(eps)", "(EPS)")}`).join(", ")}.</p>
    </article>
  );
}

export function Payslips() {
  const from = useApi("/payroll/payslips");
  const settings = useApi("/settings");
  const [chosen, setChosen] = useState(null);
  return (
    <Page title="Payslips" actions={from.data?.length > 0 && <Button variant="primary" icon={Printer} onClick={() => window.print()}>Print or save as PDF</Button>}>
      <Load from={from}>
        {(slips) => {
          const slip = slips.find((s) => s.number === chosen) || slips[0];
          return !slip ? <Card><Empty title="No payslips yet">Your first one appears after payroll runs.</Empty></Card> : (
            <div className="slip-layout">
              <nav className="card slip-list no-print" aria-label="Months" style={{ padding: 8 }}>{slips.slice(0, 12).map((s) => <button key={s.number} type="button" className={s === slip ? "on" : ""} aria-current={s === slip || undefined} onClick={() => setChosen(s.number)}><span className="strong">{monthName(s.month)}</span><span className="muted small num">{money(s.net)}</span></button>)}</nav>
              <Slip slip={slip} company={settings.data?.company_name} />
            </div>
          );
        }}
      </Load>
    </Page>
  );
}

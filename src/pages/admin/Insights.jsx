import { useState } from "react";
import { Bars, Columns } from "../../components/ui/Charts.jsx";
import { DataTable } from "../../components/ui/DataTable.jsx";
import { Card, Figure, Figures, Load, Modal, Page, Person, Status, Track } from "../../components/ui/index.jsx";
import { useApi } from "../../hooks/useApi.js";
import { monthName, plural, shortMonth } from "../../lib/format.js";

const TONE = { High: "bad", Medium: "warn", Low: "good" };
export function Insights() {
  const [open, setOpen] = useState(null);
  const columns = [{ key: "name", label: "Name", render: (r) => <Person name={r.name} note={r.designation} /> }, { key: "department", label: "Department" }, { key: "why", label: "Main reason", sort: false, value: (r) => r.factors[0]?.reason, render: (r) => <span className="muted">{[...r.factors].sort((a, b) => b.points - a.points)[0]?.reason || "Nothing stands out"}</span> }, { key: "score", label: "Score", render: (r) => <span className="row" style={{ minWidth: 120 }}><span className="grow"><Track value={r.score} label="Score" /></span><span className="num">{r.score}</span></span> }, { key: "level", label: "Level", value: (r) => r.score, render: (r) => <Status tone={TONE[r.level]}>{r.level}</Status> }];
  return (
    <Page title="People insights" intro="The score adds up points from fixed rules about tenure, pay, absence and reviews. It's a reason to have a conversation, not a prediction.">
      <Load from={useApi("/analytics")}>
        {({ workforce: w, risk }) => (
          <>
            <Figures><Figure label="People" value={w.headcount} /><Figure label="Joined in 12 months" value={w.joiners} /><Figure label="Left in 12 months" value={w.leavers} note={`${w.attrition}% of the average headcount`} /><Figure label="Average time here" value={w.average_tenure} unit="years" /></Figures>
            <div className="grid two"><Card title="Unpaid days by month"><Columns label="Unpaid days by month" format={(n) => plural(n, "day")} items={w.unpaid_by_month.map((m) => ({ label: shortMonth(m.month), title: monthName(m.month), value: m.days }))} /></Card><Card title="Gender"><Bars items={w.gender.map((g) => ({ label: g.label, value: g.n }))} /></Card></div>
            <DataTable rows={risk} columns={columns} search="Search by name or team" onRow={setOpen} />
          </>
        )}
      </Load>
      {open && <Modal title={open.name} onClose={() => setOpen(null)}><p className="muted" style={{ marginBottom: 16 }}>{open.score} points out of 100</p><ul className="risk-factors">{open.factors.map((f) => <li key={f.reason}><b className="num">+{f.points}</b><span>{f.reason}</span></li>)}{!open.factors.length && <li><b>0</b><span>None of the rules apply</span></li>}</ul></Modal>}
    </Page>
  );
}

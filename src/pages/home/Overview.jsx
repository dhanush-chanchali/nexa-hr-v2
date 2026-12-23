import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { useAuth } from "../../app/auth.jsx";
import { Bars, Columns } from "../../components/ui/Charts.jsx";
import { Card, Empty, Figure, Figures, Load, Page, Person } from "../../components/ui/index.jsx";
import { useApi } from "../../hooks/useApi.js";
import { bigMoney, date, monthName, range, shortMonth, today, weekdayDate } from "../../lib/format.js";

export function Overview() {
  const { user } = useAuth();
  const from = useApi("/dashboard/team");
  const wide = user.permissions["employees:read"] === "org";
  return (
    <Page title={wide ? "Company overview" : "Overview"} intro={weekdayDate(today())}>
      <Load from={from}>
        {(d) => {
          const a = d.attendance;
          const inToday = (a.Working || 0) + (a["Checked out"] || 0);
          const waiting = d.pending.filter((p) => p.count);
          return (
            <>
              {d.headcount > 0 && (
                <Figures>
                  <Figure label={wide ? "People" : "Your team"} value={d.headcount} />
                  <Figure label="In today" value={inToday} unit={`of ${d.headcount}`} />
                  <Figure label="On leave" value={a["On leave"] || 0} />
                  {a.Holiday || a["Weekly off"] ? <Figure label="Day off" value={(a.Holiday || 0) + (a["Weekly off"] || 0)} /> : <Figure label="Not in yet" value={a["Not in yet"] || 0} />}
                  {d.payroll?.length > 0 && <Figure label={`${monthName(d.payroll.at(-1).month)} pay`} value={bigMoney(d.payroll.at(-1).net).split(" ")[0]} unit={bigMoney(d.payroll.at(-1).net).split(" ")[1]} />}
                </Figures>
              )}
              <div className="grid main-side">
                <div className="stack" style={{ gap: 20 }}>
                  <Card title="Waiting for you">
                    {!waiting.length && <Empty slim title="Nothing is waiting" />}
                    <div className="list">{waiting.map((p) => <Link key={p.path} to={p.path} className="item"><span className="strong grow">{p.label}</span><span className="count num">{p.count}</span><ChevronRight size={17} className="muted" /></Link>)}</div>
                  </Card>
                  {d.payroll?.length > 0 && <Card title="Monthly take-home paid" to="/admin/payroll" linkText="Payroll"><Columns label="Take-home pay by month" format={bigMoney} items={d.payroll.map((r) => ({ label: shortMonth(r.month), title: monthName(r.month), value: r.net }))} /></Card>}
                </div>
                <div className="stack" style={{ gap: 20 }}>
                  {d.away.length > 0 && <Card title="Away in the next two weeks" to="/admin/leave" linkText="Leave"><ul className="list">{d.away.map((l) => <li key={l.id + l.start_date}><Person name={l.name} note={range(l.start_date, l.end_date)} /></li>)}</ul></Card>}
                  {d.departments.length > 1 && <Card title="People by department"><Bars items={d.departments.map((x) => ({ label: x.name, value: x.count }))} /></Card>}
                  {d.joiners.length > 0 && <Card title="New joiners"><ul className="list">{d.joiners.map((j) => <li key={j.id}><Person name={j.name} note={`${j.department}, joined ${date(j.join_date)}`} /></li>)}</ul></Card>}
                </div>
              </div>
            </>
          );
        }}
      </Load>
    </Page>
  );
}

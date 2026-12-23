import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import { useAttendance } from "../../app/attendance.jsx";
import { useAuth } from "../../app/auth.jsx";
import { Dial } from "../../components/ui/Charts.jsx";
import { Button, Card, Empty, Figure, Load, Person, Skeleton, Status, Track } from "../../components/ui/index.jsx";
import { useApi } from "../../hooks/useApi.js";
import { date, daysUntil, hours, money, monthName, plural, punchTime, range, shortDate, today, weekdayDate } from "../../lib/format.js";

function Today() {
  const { user } = useAuth();
  const { data, error, isIn, seconds, serverNow, busy, toggle, load } = useAttendance();
  const hour = Number(new Date(serverNow).toLocaleTimeString("en-GB", { hour: "2-digit", timeZone: "Asia/Kolkata" }).slice(0, 2));
  const greeting = hour < 5 ? "Good evening" : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const sessions = (data?.today.punches || []).map((p) => [Date.parse(p.in_at), p.out_at ? Date.parse(p.out_at) : serverNow]);
  const last = data?.today.last_out;
  return (
    <section className="hero">
      <div>
        <p className="date">{weekdayDate(today())}</p>
        <h1>{greeting}, {user.name.split(" ")[0]}</h1>
        <dl>
          <div><dt>First in</dt><dd>{punchTime(data?.today.first_in) || "Not yet"}</dd></div>
          <div><dt>{isIn ? "Working since" : "Last out"}</dt><dd>{punchTime(isIn ? data.open.punch_in : last) || "Not yet"}</dd></div>
          <div><dt>Worked today</dt><dd>{hours(seconds)}</dd></div>
        </dl>
        {error && !data ? <p>{error.message} <button type="button" className="link" style={{ color: "var(--hero-ink)" }} onClick={load}>Try again</button></p>
          : <Button variant={isIn ? "outline" : "primary"} disabled={busy || !data || !!user.viewed_by} onClick={toggle}>{isIn ? "Check out" : "Check in"}</Button>}
      </div>
      <Dial sessions={sessions} now={serverNow} main={`${Math.floor(seconds / 3600)}:${String(Math.floor(seconds / 60) % 60).padStart(2, "0")}:${String(Math.floor(seconds) % 60).padStart(2, "0")}`} sub={isIn ? "Working" : seconds ? "Checked out" : "Not checked in"} label={`Worked ${hours(seconds)} today`} />
    </section>
  );
}

function Payslip({ slip }) {
  const [shown, setShown] = useState(false);
  return (
    <Card title="Latest payslip" to="/employee/payslips" linkText="Open">
      <Figure label={monthName(slip.month)} value={shown ? money(slip.net) : "₹ • • • • •"} note={`Take-home, paid ${date(slip.pay_date)}`} />
      <Button size="small" variant="quiet" icon={shown ? EyeOff : Eye} style={{ marginTop: 14, marginLeft: -12 }} onClick={() => setShown(!shown)}>{shown ? "Hide amount" : "Show amount"}</Button>
    </Card>
  );
}

// Rarely used types only show once someone has used them.
const balances = (d) => d.balances.filter((b) => !/Paternity|Maternity/.test(b.type) || b.used + b.pending);
const when = (ymd) => { const n = daysUntil(ymd); return n === 0 ? "Today" : n === 1 ? "Tomorrow" : `In ${n} days`; };

export function MyHome() {
  const home = useApi("/dashboard/me");
  const { can } = useAuth();
  useEffect(() => { document.title = "Home · Nexa HR"; }, []);
  return (
    <div className="page">
      <Today />
      <Load from={home} loading={<div className="grid three"><Skeleton height={190} /><Skeleton height={190} /><Skeleton height={190} /></div>}>
        {(d) => (
          <>
            {balances(d).length > 0 && (
              <Card title="Leave left this year" action={<Link className="card-link" to="/employee/leave?new=1">Apply for leave</Link>}>
                <div className="balances">{balances(d).map((b) => <div key={b.type}><Figure label={b.type.replace(" Leave", "")} value={b.left} unit={`of ${b.quota}`} /><div style={{ marginTop: 14 }}><Track value={(b.left / b.quota) * 100} label={`${b.type} left`} /></div></div>)}</div>
              </Card>
            )}
            <div className="grid main-side">
              <div className="stack" style={{ gap: 20 }}>
                {d.announcement && <Card title={d.announcement.title} to="/employee/announcements"><p className="prose">{d.announcement.content}</p><p className="muted small" style={{ marginTop: 14 }}>{d.announcement.author}, {shortDate(d.announcement.created_at)}</p></Card>}
                {can("goals:read") && (
                  <Card title="Your goals" to="/employee/goals">
                    {!d.goals.length && !d.courses.length && <Empty slim title="No open goals" />}
                    <ul className="list">
                      {d.goals.map((g) => <li key={g.id}><div className="grow"><div className="row between"><span className="strong clip">{g.title}</span><span className="muted small num">{g.progress}%</span></div><div style={{ margin: "10px 0 2px" }}><Track value={g.progress} label={g.title} /></div></div></li>)}
                      {d.courses.map((c) => <li key={c.title}><div className="grow"><Link className="strong" to="/employee/learning">{c.title}</Link><div className="muted small">Course due {shortDate(c.due_date)}</div></div><Status tone={daysUntil(c.due_date) < 0 ? "bad" : "warn"}>{daysUntil(c.due_date) < 0 ? "Overdue" : when(c.due_date)}</Status></li>)}
                    </ul>
                  </Card>
                )}
              </div>
              <div className="stack" style={{ gap: 20 }}>
                {d.payslip && <Payslip slip={d.payslip} />}
                <Card title="Coming up" to="/employee/holidays" linkText="Holidays">
                  <ul className="list">
                    {d.leave.map((l) => <li key={`l${l.id}`}><div className="grow"><div className="strong">{l.type}</div><div className="muted small">{range(l.start_date, l.end_date)}</div></div><Status>{l.status}</Status></li>)}
                    {d.holidays.map((h) => <li key={h.id}><div className="grow"><div className="strong">{h.name}</div><div className="muted small">{shortDate(h.date)}{h.optional ? ", optional" : ""}</div></div><span className="muted small">{when(h.date)}</span></li>)}
                  </ul>
                </Card>
                {(d.out.length > 0 || d.anniversaries.length > 0) && (
                  <Card title={d.out.length ? `${plural(d.out.length, "person", "people")} away today` : "Work anniversaries"}>
                    <ul className="list">
                      {d.out.slice(0, 5).map((p) => <li key={p.id}><Person name={p.name} note={p.end_date === today() ? "Back tomorrow" : `Away until ${shortDate(p.end_date)}`} /></li>)}
                      {d.anniversaries.map((p) => <li key={`a${p.id}`}><Person name={p.name} note={`${plural(Number(today().slice(0, 4)) - Number(p.join_date.slice(0, 4)), "year")} here on ${shortDate(p.join_date)}`} /></li>)}
                    </ul>
                  </Card>
                )}
              </div>
            </div>
          </>
        )}
      </Load>
    </div>
  );
}

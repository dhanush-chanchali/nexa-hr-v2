import { useAttendance } from "../../app/attendance.jsx";
import { useAuth } from "../../app/auth.jsx";
import { Button, Card, Empty, Figure, Figures, Page, Status } from "../../components/ui/index.jsx";
import { clock, hours, punchTime, shortDate, today } from "../../lib/format.js";
import { MonthGrid } from "./MonthGrid.jsx";

export function Attendance() {
  const { data, isIn, seconds, busy, toggle } = useAttendance();
  const { user } = useAuth();
  return (
    <Page title="Attendance" intro={isIn ? `Checked in at ${punchTime(data.open.punch_in)}` : "You're not checked in"}
      actions={<><span className="strong num" style={{ alignSelf: "center", fontSize: 18 }}>{clock(seconds)}</span><Button variant={isIn ? "" : "primary"} disabled={busy || !data || !!user.viewed_by} onClick={toggle}>{isIn ? "Check out" : "Check in"}</Button></>}>
      <MonthGrid>
        {(d) => <Figures><Figure label="Days worked" value={d.counts.present} /><Figure label="Average day" value={hours(d.average_seconds)} /><Figure label="On leave" value={d.counts.leave} /><Figure label="Absent" value={d.counts.absent} note={d.counts.absent ? "Absent days aren't paid" : null} /></Figures>}
      </MonthGrid>
      <Card title="Recent days">
        {data && !data.days.length && <Empty slim title="Your check-ins will show here" />}
        <ul className="list">
          {data?.days.map((x) => (
            <li key={x.date}>
              <span className="strong" style={{ width: 90 }}>{x.date === today() ? "Today" : shortDate(x.date)}</span>
              <span className="grow muted num">{punchTime(x.first_in)} to {x.active ? "now" : punchTime(x.last_out) || "no check-out"}{x.sessions > 1 ? `, in ${x.sessions} parts` : ""}</span>
              {x.missed_punch_out && !x.active && <Status>Missed check-out</Status>}
              <span className="strong num">{hours(x.active ? seconds : x.worked_seconds)}</span>
            </li>
          ))}
        </ul>
      </Card>
    </Page>
  );
}

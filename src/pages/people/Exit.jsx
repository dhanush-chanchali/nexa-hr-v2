import { useState } from "react";
import { useAuth } from "../../app/auth.jsx";
import { useToast } from "../../app/toast.jsx";
import { FormModal } from "../../components/ui/Form.jsx";
import { Button, Card, Empty, Load, Page, Person, Status } from "../../components/ui/index.jsx";
import { useAction } from "../../hooks/useAction.js";
import { useApi } from "../../hooks/useApi.js";
import { addDays, date, daysUntil, plural, today } from "../../lib/format.js";
import { post, put } from "../../services/api.js";

const STEPS = [["it", "it_clearance", "IT: laptop and accounts returned"], ["finance", "finance_clearance", "Finance: advances and claims settled"], ["hr", "hr_clearance", "HR: handover and paperwork finished"]];

export function Exit({ team }) {
  const { can, user } = useAuth();
  const from = useApi(`/exit${team ? "?view=team" : ""}`);
  const settings = useApi("/settings");
  const [run, busy] = useAction();
  const [open, setOpen] = useState(false);
  const notify = useToast();
  const notice = Number(settings.data?.notice_period_days) || 60;
  return (
    <Page title={team ? "Exits" : "Resignation"}>
      <Load from={from}>
        {(rows) => (
          <>
            {!rows.length && <Card><Empty title={team ? "No one is leaving" : "You haven't resigned"} action={!team && !user.viewed_by && settings.data && <Button onClick={() => setOpen(true)}>Resign</Button>}>{team ? "Resignations will show here." : `The notice period is ${plural(notice, "day")}. Talk to your manager or HR first if you can.`}</Empty></Card>}
            {rows.map((x) => {
              const left = daysUntil(x.requested_lwd);
              return (
                <Card key={x.id}>
                  <div className="row between wrap" style={{ marginBottom: 22 }}><Person name={x.emp_name} note={`${x.designation}, ${x.department}`} /><Status>{x.status}</Status></div>
                  <dl className="facts"><div><dt>Resigned</dt><dd>{date(x.resignation_date)}</dd></div><div><dt>Last day requested</dt><dd>{date(x.requested_lwd)}{left > 0 ? `, in ${plural(left, "day")}` : ""}</dd></div>{x.reason && <div><dt>Reason</dt><dd>{x.reason}</dd></div>}</dl>
                  <ul className="list" style={{ marginTop: 24 }}>{STEPS.map(([key, column, label]) => (
                    <li key={key}><span className="grow">{label}</span>{x[column] !== "Approved" && team && x.emp_id !== user.id && can(`clearance:${key}`, "org") && !user.viewed_by ? <Button size="small" disabled={busy} onClick={async () => { if (await run(() => put(`/exit/${x.id}/clearance`, { department: key }), "Marked as done")) from.reload(); }}>Mark as done</Button> : <Status>{x[column] === "Approved" ? "Done" : "Pending"}</Status>}</li>
                  ))}</ul>
                </Card>
              );
            })}
          </>
        )}
      </Load>
      {open && <FormModal title="Resign" submit="Send resignation" onClose={() => setOpen(false)} initial={{ requested_lwd: addDays(today(), notice) }} fields={[{ name: "requested_lwd", label: "Last working day", type: "date", min: addDays(today(), 1), hint: `Your ${notice}-day notice ends on ${date(addDays(today(), notice))}` }, { name: "reason", label: "Reason", type: "textarea", maxLength: 500, hint: "Only HR can see this" }]} onSubmit={async (v) => { await post("/exit", v); await from.reload(); setOpen(false); notify("Your manager has been told"); }} />}
    </Page>
  );
}

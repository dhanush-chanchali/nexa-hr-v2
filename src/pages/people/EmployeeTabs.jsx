import { useState } from "react";
import { Eye } from "lucide-react";
import { useAuth } from "../../app/auth.jsx";
import { Button, Load, Status } from "../../components/ui/index.jsx";
import { useAction } from "../../hooks/useAction.js";
import { useApi } from "../../hooks/useApi.js";
import { date, dateTime } from "../../lib/format.js";
import { post, put } from "../../services/api.js";

export const SENSITIVE = [["pan", "PAN"], ["aadhaar", "Aadhaar"], ["uan", "UAN"], ["esic", "ESIC"], ["bank_account", "Bank account"]];

// Shows the last four digits. Revealing the rest is written to the activity log.
export function Secret({ id, field, masked }) {
  const { user } = useAuth();
  const [value, setValue] = useState(null);
  const [run, busy] = useAction();
  if (!masked) return <span className="muted">Not added</span>;
  return <span className="row wrap" style={{ gap: 2 }}><span className="num keep">{value || masked}</span>{!value && !user.viewed_by && <Button size="small" variant="quiet" icon={Eye} disabled={busy} onClick={async () => { const r = await run(() => post(`/employees/${id}/reveal`, { field })); if (r) setValue(r.value); }}>Reveal</Button>}</span>;
}

export function Personal({ id }) {
  return (
    <Load from={useApi(`/employees/${id}/personal`)}>
      {(p) => (
        <dl className="facts">
          {[["Date of birth", date(p.dob)], ["Gender", p.gender], ["Personal email", p.personal_email], ["Address", p.address], ["Blood group", p.blood_group], ["Emergency contact", [p.emergency_name, p.emergency_relation && `(${p.emergency_relation})`, p.emergency_phone].filter(Boolean).join(" ")], ["Bank", p.bank_name], ["IFSC", p.ifsc]].map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v || <span className="muted">Not added</span>}</dd></div>)}
          {SENSITIVE.map(([key, label]) => <div key={key}><dt>{label}</dt><dd><Secret id={id} field={key} masked={p[key]} /></dd></div>)}
        </dl>
      )}
    </Load>
  );
}

export function History({ id, people }) {
  const name = (m) => people.find((p) => p.id === m)?.name;
  return <Load from={useApi(`/employees/${id}/history`)}>{(rows) => <ul className="list">{rows.map((h) => <li key={h.effective_from + h.reason}><div className="grow"><div className="strong">{h.reason}</div><div className="muted small">{h.designation}, {h.department}, {h.location}{name(h.reports_to) ? `. Reports to ${name(h.reports_to)}` : ""}</div></div><span className="muted small">{date(h.effective_from)}</span></li>)}</ul>}</Load>;
}

export function Access({ id }) {
  const { user } = useAuth();
  const roles = useApi("/roles");
  const account = useApi(`/employees/${id}/access`);
  const [picked, setPicked] = useState(null);
  const [run, busy] = useAction();
  const mine = id === user.id;
  return (
    <Load from={account}>{(a) => {
      const on = picked || a.roles;
      return (
        <div className="stack">
          <p className="muted">{a.last_login_at ? `Last signed in ${dateTime(a.last_login_at)}. ` : "Hasn't signed in yet. "}Two-step sign-in is {a.totp_enabled ? "on" : "off"}.</p>
          <Load from={roles}>{(list) => <div>{list.map((r) => <label key={r.id} className="check" style={{ padding: "7px 0" }}><input type="checkbox" disabled={mine || !!user.viewed_by} checked={on.includes(r.id)} onChange={(e) => setPicked(e.target.checked ? [...on, r.id] : on.filter((x) => x !== r.id))} /><span><span className="strong">{r.name}</span><br /><span className="muted small">{r.description}</span></span></label>)}</div>}</Load>
          {mine ? <Status>Another super admin has to change your access</Status> : <div className="modal-foot" style={{ marginTop: 0 }}><Button variant="primary" disabled={busy || !picked || !on.length} onClick={async () => { if (await run(() => put(`/employees/${id}/access`, { roles: on }), "Access saved")) { await account.reload(); setPicked(null); } }}>Save access</Button></div>}
        </div>
      );
    }}</Load>
  );
}

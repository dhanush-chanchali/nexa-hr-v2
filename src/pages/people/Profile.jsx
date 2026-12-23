import { useState } from "react";
import { useAuth } from "../../app/auth.jsx";
import { useToast } from "../../app/toast.jsx";
import { FormModal } from "../../components/ui/Form.jsx";
import { Avatar, Button, Card, Load, Modal, Page, Status } from "../../components/ui/index.jsx";
import { useApi } from "../../hooks/useApi.js";
import { date, dateTime } from "../../lib/format.js";
import { post, put } from "../../services/api.js";
import { SENSITIVE, Secret } from "./EmployeeTabs.jsx";

const PERSONAL = [
  { name: "phone", label: "Phone", type: "tel", half: true, optional: true }, { name: "personal_email", label: "Personal email", type: "email", half: true, optional: true }, { name: "dob", label: "Date of birth", type: "date", half: true, optional: true }, { name: "gender", label: "Gender", type: "select", options: ["Female", "Male", "Other"], half: true, optional: true },
  { name: "address", label: "Home address", optional: true, maxLength: 300 }, { name: "blood_group", label: "Blood group", half: true, optional: true, maxLength: 5 }, { name: "emergency_name", label: "Emergency contact", half: true, optional: true }, { name: "emergency_relation", label: "Relation", half: true, optional: true }, { name: "emergency_phone", label: "Their phone", type: "tel", half: true, optional: true },
];

function TwoStep({ onClose }) {
  const { refresh } = useAuth();
  const [setup, setSetup] = useState(null);
  const [codes, setCodes] = useState(null);
  if (codes) return <Modal title="Save your backup codes" onClose={() => { refresh(); onClose(); }}><p>Each code works once if you lose your phone. They won't be shown again.</p><div className="slip-net num" style={{ marginTop: 18, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>{codes.map((c) => <span key={c} className="strong">{c}</span>)}</div><div className="modal-foot"><Button variant="primary" onClick={() => { refresh(); onClose(); }}>I've saved them</Button></div></Modal>;
  if (!setup) return <FormModal title="Two-step sign-in" submit="Get my key" onClose={onClose} fields={[]} onSubmit={async () => setSetup(await post("/auth/two-factor/start"))}>{() => <p>You'll need an authenticator app, such as Google Authenticator or 1Password. It gives you a new code each time you sign in.</p>}</FormModal>;
  return (
    <FormModal title="Add this key to your app" submit="Turn on" onClose={onClose} fields={[{ name: "code", label: "The 6-digit code your app shows", inputMode: "numeric", autoComplete: "one-time-code", maxLength: 6 }]} onSubmit={async (v) => setCodes((await post("/auth/two-factor/confirm", v)).backup_codes)}>
      {() => <div style={{ order: -1 }}><p>Choose “enter a setup key” in your app, then type this in. <a className="link" href={setup.uri}>Open it on this device</a> if your app is here.</p><p className="strong num" style={{ marginTop: 12, overflowWrap: "anywhere", fontSize: 17 }}>{setup.secret.match(/.{4}/g).join(" ")}</p></div>}
    </FormModal>
  );
}

export function Profile() {
  const { user, refresh } = useAuth();
  const notify = useToast();
  const from = useApi(`/employees/${user.id}/personal`);
  const sessions = useApi("/auth/sessions");
  const [open, setOpen] = useState(null);
  const locked = !!user.viewed_by;
  return (
    <Page title="Profile">
      <Card><div className="row wrap" style={{ gap: 22 }}><Avatar size="large" name={user.name} /><div className="grow"><h2 style={{ fontSize: 24, fontWeight: 500 }}>{user.name}</h2><p className="muted">{user.designation}, {user.department}</p></div></div>
        <dl className="facts" style={{ marginTop: 26 }}>{[["Employee ID", user.id], ["Work email", user.email], ["Location", user.location], ["Manager", user.manager?.name || "None"]].map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></Card>
      <Load from={from}>
        {(p) => (
          <>
            <Card title="Personal details" action={!locked && <Button size="small" onClick={() => setOpen("personal")}>Edit</Button>}>
              <dl className="facts">{[["Phone", p.phone], ["Personal email", p.personal_email], ["Date of birth", date(p.dob)], ["Gender", p.gender], ["Blood group", p.blood_group], ["Home address", p.address], ["Emergency contact", [p.emergency_name, p.emergency_phone].filter(Boolean).join(", ")]].map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v || <span className="muted">Not added</span>}</dd></div>)}</dl>
            </Card>
            <Card title="Bank and tax"><dl className="facts"><div><dt>Bank</dt><dd>{p.bank_name || <span className="muted">Not added</span>}</dd></div>{SENSITIVE.map(([key, label]) => <div key={key}><dt>{label}</dt><dd><Secret id={user.id} field={key} masked={p[key]} /></dd></div>)}</dl></Card>
            {open === "personal" && <FormModal wide title="Personal details" initial={p} fields={PERSONAL} onClose={() => setOpen(null)} onSubmit={async (v) => { await put("/me/personal", Object.fromEntries(PERSONAL.map((f) => [f.name, v[f.name] ?? null]))); await from.reload(); setOpen(null); notify("Your details are saved"); }} />}
          </>
        )}
      </Load>
      {!locked && (
        <Card title="Security">
          <ul className="list">
            <li><div className="grow"><div className="strong">Password</div><div className="muted small">Changing it signs out your other devices</div></div><Button size="small" onClick={() => setOpen("password")}>Change</Button></li>
            <li><div className="grow"><div className="strong">Two-step sign-in</div><div className="muted small">Asks for a code from your phone as well</div></div>{user.two_factor && <Status tone="good">On</Status>}<Button size="small" onClick={() => setOpen(user.two_factor ? "off" : "on")}>{user.two_factor ? "Turn off" : "Set up"}</Button></li>
            {sessions.data?.slice(0, 4).map((s) => <li key={s.created_at}><div className="grow"><div className="strong">{/iPhone|Android/.test(s.user_agent) ? "Phone" : /Mac/.test(s.user_agent) ? "Mac" : /Windows/.test(s.user_agent) ? "Windows PC" : "Computer"}</div><div className="muted small">Signed in {dateTime(s.created_at)}</div></div>{!!s.current && <Status>This device</Status>}</li>)}
          </ul>
        </Card>
      )}
      {open === "password" && <FormModal title="Change your password" submit="Change password" onClose={() => setOpen(null)} fields={[{ name: "current_password", label: "Current password", type: "password", autoComplete: "current-password" }, { name: "new_password", label: "New password", type: "password", autoComplete: "new-password", hint: "At least 10 characters, with a letter and a number" }]} onSubmit={async (v) => { notify((await post("/auth/change-password", v)).message); setOpen(null); sessions.reload(); }} />}
      {open === "on" && <TwoStep onClose={() => setOpen(null)} />}
      {open === "off" && <FormModal title="Turn off two-step sign-in" submit="Turn off" onClose={() => setOpen(null)} fields={[{ name: "password", label: "Your password", type: "password", autoComplete: "current-password" }]} onSubmit={async (v) => { notify((await post("/auth/two-factor/off", v)).message); await refresh(); setOpen(null); }} />}
    </Page>
  );
}

import { useEffect, useState } from "react";
import { Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../../app/auth.jsx";
import { useToast } from "../../app/toast.jsx";
import { Brand } from "../../components/layout/Brand.jsx";
import { Dial } from "../../components/ui/Charts.jsx";
import { Form } from "../../components/ui/Form.jsx";
import { Button } from "../../components/ui/index.jsx";
import { api, post } from "../../services/api.js";

const ROLE_NAMES = { super_admin: "Super admin", hr_admin: "HR admin", payroll_admin: "Payroll admin", manager: "Manager", employee: "Employee", recruiter: "Recruiter", finance_admin: "Finance admin", it_admin: "IT admin", auditor: "Auditor", contractor: "Contractor" };

function Frame({ title, intro, children }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    document.title = `${title} · Nexa HR`;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [title]);
  const time = new Date(now).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" });
  return (
    <div className="auth">
      <div className="auth-art"><Brand /><Dial clock now={now} main={time.replace(/ ?[ap]m/i, "")} sub="India time" label={`The time in India is ${time}`} /><h2>Every working day, in good order.</h2></div>
      <main className="auth-form"><div className="auth-box"><div><h1>{title}</h1>{intro && <p className="muted" style={{ marginTop: 8 }}>{intro}</p>}</div>{children}</div></main>
    </div>
  );
}

export function Login() {
  const { user, setUser } = useAuth();
  const from = useLocation().state?.from;
  const [mode, setMode] = useState("password"); // password, code or forgot
  const [held, setHeld] = useState(null);
  const [sent, setSent] = useState("");
  const [demo, setDemo] = useState([]);
  const [busy, setBusy] = useState(false);
  const notify = useToast();
  useEffect(() => { api("/auth/demo-accounts").then(setDemo).catch(() => {}); }, []); // only exists in demo mode
  if (user) return <Navigate to={from || (user.roles.length > 1 && !user.roles.every((r) => ["employee", "manager"].includes(r)) ? "/admin/dashboard" : "/employee/dashboard")} replace />;

  async function signIn(values) {
    const res = await post("/auth/login", values);
    if (res.needs_code) { setHeld(values); setMode("code"); } else setUser(res.user);
  }
  async function pickDemo(emp_id) {
    setBusy(true);
    try { setUser((await post("/auth/demo-login", { emp_id })).user); } catch (err) { notify(err.message, "bad"); }
    setBusy(false);
  }
  const back = <button type="button" className="link" style={{ justifySelf: "start" }} onClick={() => { setMode("password"); setSent(""); }}>Back to sign in</button>;

  if (mode === "code") return <Frame title="Enter your code" intro="Open your authenticator app, or use one of your backup codes."><Form key="code" submit="Continue" fields={[{ name: "code", label: "Code", autoComplete: "one-time-code", autoFocus: true, maxLength: 40 }]} onSubmit={({ code }) => signIn({ ...held, code })} />{back}</Frame>;
  if (mode === "forgot") return <Frame title="Reset your password" intro={sent || "We'll send a link that works once, for 30 minutes."}>{!sent && <Form key="forgot" submit="Send the link" fields={[{ name: "email", label: "Work email", type: "email", autoComplete: "username", autoFocus: true }]} onSubmit={async (v) => setSent((await post("/auth/forgot-password", v)).message)} />}{back}</Frame>;
  return (
    <Frame title="Sign in" intro="Use your work email.">
      <Form key="password" submit="Sign in" fields={[{ name: "email", label: "Work email", type: "email", autoComplete: "username" }, { name: "password", label: "Password", type: "password", autoComplete: "current-password" }]} onSubmit={signIn} />
      <button type="button" className="link small" style={{ justifySelf: "start" }} onClick={() => setMode("forgot")}>Forgot your password?</button>
      {demo.length > 0 && (
        <>
          <div className="or">or try a sample account</div>
          <div className="demo">{demo.map((a) => <button key={a.emp_id} type="button" disabled={busy} onClick={() => pickDemo(a.emp_id)}><span className="strong">{ROLE_NAMES[a.role]}</span><small>{a.blurb}</small></button>)}</div>
        </>
      )}
    </Frame>
  );
}

const newPassword = [{ name: "password", label: "New password", type: "password", autoComplete: "new-password", hint: "At least 10 characters, with a letter and a number", autoFocus: true }];

export function Reset() {
  const { token } = useParams();
  const navigate = useNavigate();
  const notify = useToast();
  return <Frame title="Choose a new password"><Form fields={newPassword} submit="Save password" onSubmit={async ({ password }) => { notify((await post("/auth/reset-password", { token, password })).message); navigate("/login"); }} /></Frame>;
}

export function NewPassword() {
  const { refresh, signOut } = useAuth();
  const notify = useToast();
  return (
    <Frame title="Choose your own password" intro="You signed in with a temporary one.">
      <Form submit="Save and continue" fields={[{ name: "current_password", label: "Temporary password", type: "password", autoComplete: "current-password" }, { ...newPassword[0], name: "new_password", autoFocus: false }]}
        onSubmit={async (v) => { await post("/auth/change-password", v); notify("Password saved"); await refresh(); }} />
      <Button variant="quiet" onClick={signOut}>Sign out</Button>
    </Frame>
  );
}

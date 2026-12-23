import { useEffect, useState } from "react";
import { Download, Search } from "lucide-react";
import { Button, Empty, Load, Modal, Page } from "../../components/ui/index.jsx";
import { useAction } from "../../hooks/useAction.js";
import { useApi } from "../../hooks/useApi.js";
import { dateTime } from "../../lib/format.js";
import { download } from "../../services/api.js";

const VERBS = { SIGN_IN: "Signed in", SIGN_OUT: "Signed out", SIGN_IN_FAILED: "Wrong password", ACCOUNT_LOCKED: "Account locked", PII_REVEALED: "Revealed a private number", VIEW_AS_START: "Started viewing as someone", VIEW_AS_STOP: "Stopped viewing as someone", PUNCH_IN: "Checked in", PUNCH_OUT: "Checked out", PAYROLL_FINALISED: "Finished payroll", ACCESS_CHANGED: "Changed access", ENROL: "Joined a course", TWO_FACTOR_ON: "Turned on two-step sign-in", TWO_FACTOR_OFF: "Turned off two-step sign-in" };
const words = (s) => VERBS[s] || s.toLowerCase().replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());
const lines = (json) => (json ? Object.entries(JSON.parse(json)).map(([k, v]) => [k.replaceAll("_", " "), v !== null && typeof v === "object" ? JSON.stringify(v) : String(v ?? "empty")]) : []);

export function AuditLog() {
  const [typed, setTyped] = useState("");
  const [query, setQuery] = useState({ search: "", page: 1 });
  const [open, setOpen] = useState(null);
  const [run, busy] = useAction();
  useEffect(() => { const t = setTimeout(() => setQuery((q) => (q.search === typed ? q : { search: typed, page: 1 })), 300); return () => clearTimeout(t); }, [typed]);
  const from = useApi(`/audit?${new URLSearchParams(query)}`);
  return (
    <Page title="Activity log" intro="Every sign-in, change, approval and download. Entries can't be edited or deleted." actions={<Button icon={Download} disabled={busy} onClick={() => run(() => download("/audit/export"), "Log downloaded")}>Download</Button>}>
      <label className="search-button" style={{ cursor: "text", background: "var(--surface)", boxShadow: "var(--shadow)", height: 44, width: "min(360px, 100%)", justifyContent: "flex-start", padding: "0 14px" }}><Search size={17} /><input type="search" style={{ flex: 1, minWidth: 0, border: 0, background: "none", outline: "none", boxShadow: "none" }} placeholder="Person, action or ID" aria-label="Search the log" value={typed} onChange={(e) => setTyped(e.target.value)} /></label>
      <Load from={from}>
        {(d) => (
          <section className="card flush">
            {!d.items.length ? <Empty title="No matches" /> : <div className="table-scroll"><table className="cards"><thead><tr><th>Action</th><th>Who</th><th>On</th><th>When</th></tr></thead><tbody>{d.items.map((a) => <tr key={a.id} className="click" tabIndex={0} onClick={() => setOpen(a)} onKeyDown={(e) => e.key === "Enter" && setOpen(a)}><td className="main strong">{words(a.action)}</td><td data-label="Who">{a.actor_name || "Not signed in"}</td><td data-label="On">{a.entity.replaceAll("_", " ")} {a.entity_id}</td><td data-label="When" className="muted num">{dateTime(a.at)}</td></tr>)}</tbody></table></div>}
            {d.total > d.size && <div className="pager"><span className="num">Page {d.page} of {Math.ceil(d.total / d.size)}</span><span className="row"><Button size="small" disabled={d.page === 1} onClick={() => setQuery({ ...query, page: query.page - 1 })}>Newer</Button><Button size="small" disabled={d.page * d.size >= d.total} onClick={() => setQuery({ ...query, page: query.page + 1 })}>Older</Button></span></div>}
          </section>
        )}
      </Load>
      {open && <Modal title={words(open.action)} onClose={() => setOpen(null)}><dl className="facts">{[["Who", open.actor_name || "Not signed in"], ["Roles", open.actor_roles?.replaceAll("_", " ").replaceAll(",", ", ")], ["When", dateTime(open.at)], ["Address", open.ip], ["On", `${open.entity.replaceAll("_", " ")} ${open.entity_id || ""}`]].filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        {[["Before", lines(open.before_json)], ["After", lines(open.after_json)]].filter(([, l]) => l.length).map(([title, l]) => <div key={title} style={{ marginTop: 24 }}><h3 style={{ marginBottom: 8 }}>{title}</h3>{l.map(([k, v]) => <div key={k} className="slip-line"><span className="muted">{k}</span><span style={{ overflowWrap: "anywhere", textAlign: "right" }}>{v}</span></div>)}</div>)}</Modal>}
    </Page>
  );
}

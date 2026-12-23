import { useState } from "react";
import { Mail, Phone, Search } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { Avatar, Button, Empty, Load, Modal, Page, Person } from "../../components/ui/index.jsx";
import { useApi } from "../../hooks/useApi.js";
import { date } from "../../lib/format.js";

export function PersonCard({ person, people, onClose, children }) {
  const manager = people.find((p) => p.id === person.reports_to);
  const team = people.filter((p) => p.reports_to === person.id).length;
  const facts = [["Department", person.department], ["Location", person.location], ["Manager", manager?.name || "None"], team && ["Team", `${team} direct reports`], ["Joined", date(person.join_date)], ["Employee ID", person.id]].filter(Boolean);
  return (
    <Modal title="Employee" onClose={onClose}>
      <div className="stack" style={{ gap: 24 }}>
        <div className="row" style={{ gap: 18 }}><Avatar size="large" name={person.name} /><div><h2 style={{ fontSize: 23, fontWeight: 500 }}>{person.name}</h2><p className="muted">{person.designation}</p></div></div>
        <div className="row wrap"><a className="btn small" href={`mailto:${person.email}`}><Mail size={15} />{person.email}</a>{person.phone && <a className="btn small" href={`tel:${person.phone.replace(/\s/g, "")}`}><Phone size={15} />{person.phone}</a>}</div>
        <dl className="facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        {children}
      </div>
    </Modal>
  );
}

export function Directory() {
  const from = useApi("/employees");
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState("");
  const [dept, setDept] = useState("");
  const [limit, setLimit] = useState(24);
  return (
    <Page title="Directory">
      <Load from={from}>
        {(people) => {
          const q = query.trim().toLowerCase();
          const shown = people.filter((p) => (!dept || p.department === dept) && (!q || `${p.name} ${p.designation} ${p.location} ${p.email}`.toLowerCase().includes(q)));
          const open = people.find((p) => p.id === params.get("id"));
          return (
            <>
              <div className="row wrap">
                <label className="search-button" style={{ cursor: "text", background: "var(--surface)", boxShadow: "var(--shadow)", height: 44, width: 340, justifyContent: "flex-start", padding: "0 14px" }}><Search size={17} /><input type="search" style={{ flex: 1, minWidth: 0, border: 0, background: "none", outline: "none", boxShadow: "none" }} placeholder="Name, role or city" aria-label="Search the directory" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
                <select className="input auto" value={dept} aria-label="Department" onChange={(e) => setDept(e.target.value)}><option value="">All departments</option>{[...new Set(people.map((p) => p.department))].sort().map((d) => <option key={d}>{d}</option>)}</select>
              </div>
              {!shown.length && <Empty title="No one matches">Try a shorter search.</Empty>}
              <div className="people">{shown.slice(0, limit).map((p) => <button key={p.id} type="button" className="card" onClick={() => setParams({ id: p.id })}><Person name={p.name} note={p.designation} /><span className="muted small">{p.department}, {p.location}</span></button>)}</div>
              {shown.length > limit && <Button className="block" onClick={() => setLimit(limit + 36)}>Show more</Button>}
              {open && <PersonCard person={open} people={people} onClose={() => setParams({}, { replace: true })} />}
            </>
          );
        }}
      </Load>
    </Page>
  );
}

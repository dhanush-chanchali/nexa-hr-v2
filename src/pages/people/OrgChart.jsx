import { useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { Button, Card, Load, Page, Person } from "../../components/ui/index.jsx";
import { useApi } from "../../hooks/useApi.js";
import { PersonCard } from "./Directory.jsx";

export function OrgChart() {
  const from = useApi("/employees");
  const [open, setOpen] = useState(() => new Set(["top"]));
  const [person, setPerson] = useState(null);
  const tree = useMemo(() => {
    const below = {};
    const ids = new Set((from.data || []).map((p) => p.id));
    for (const p of from.data || []) (below[ids.has(p.reports_to) ? p.reports_to : "top"] ||= []).push(p);
    return below;
  }, [from.data]);
  const toggle = (id) => setOpen((s) => { const next = new Set(s); if (!next.delete(id)) next.add(id); return next; });
  const everyone = () => setOpen(new Set(["top", ...Object.keys(tree)]));
  const isOpen = (id, depth) => (depth === 0 ? !open.has(`-${id}`) : open.has(id));
  const branch = (parent, depth) => (
    <ul>{(tree[parent] || []).map((p) => {
      const team = tree[p.id];
      const shown = team && isOpen(p.id, depth);
      return (
        <li key={p.id}>
          <div className="org-node">
            <button type="button" className="person" onClick={() => setPerson(p)}><Person name={p.name} note={p.designation} /></button>
            {team && <button type="button" className="row muted small" style={{ gap: 2 }} aria-expanded={!!shown} aria-label={`${shown ? "Hide" : "Show"} ${p.name}'s team`} onClick={() => toggle(depth === 0 ? `-${p.id}` : p.id)}><span className="icon-button"><ChevronDown size={17} /></span>{team.length}</button>}
          </div>
          {shown && branch(p.id, depth + 1)}
        </li>
      );
    })}</ul>
  );
  return (
    <Page title="Org chart" actions={<><Button onClick={everyone}>Open all</Button><Button variant="quiet" onClick={() => setOpen(new Set(["top"]))}>Close all</Button></>}>
      <Load from={from}>{(people) => <><Card className="org">{branch("top", 0)}</Card>{person && <PersonCard person={person} people={people} onClose={() => setPerson(null)} />}</>}</Load>
    </Page>
  );
}

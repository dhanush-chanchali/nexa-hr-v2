import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CalendarPlus, LogIn, LogOut, Moon, Receipt, Search, UserRound } from "lucide-react";
import { ADMIN, MY_SPACE, allowed, hasAdmin } from "../../app/nav.js";
import { useAttendance } from "../../app/attendance.jsx";
import { useAuth } from "../../app/auth.jsx";
import { useTheme } from "../../app/theme.jsx";
import { useApi } from "../../hooks/useApi.js";

export function CommandPalette({ onClose }) {
  const ref = useRef(null);
  const listRef = useRef(null);
  const navigate = useNavigate();
  const { can } = useAuth();
  const { isIn, toggle } = useAttendance();
  const theme = useTheme();
  const people = useApi("/employees");
  const [query, setQuery] = useState("");
  const [on, setOn] = useState(0);
  useEffect(() => { ref.current.showModal(); }, []);

  const groups = useMemo(() => {
    const pages = (space, note) => allowed(can, space).flatMap(([, items]) => items).map(([label, to, Icon]) => ({ label, note, Icon, run: () => navigate(to) }));
    const actions = [
      { label: isIn ? "Check out" : "Check in", Icon: isIn ? LogOut : LogIn, run: toggle },
      can("leave:apply") && { label: "Apply for leave", Icon: CalendarPlus, run: () => navigate("/employee/leave?new=1") },
      can("expense:read") && { label: "Claim an expense", Icon: Receipt, run: () => navigate("/employee/expenses?new=1") },
      { label: "Switch light or dark mode", Icon: Moon, run: theme.toggle },
    ].filter(Boolean);
    const q = query.trim().toLowerCase();
    const match = (list) => list.filter((x) => `${x.label} ${x.note || ""}`.toLowerCase().includes(q));
    const folk = q ? (people.data || []).map((p) => ({ label: p.name, note: p.designation, Icon: UserRound, run: () => navigate(`/employee/directory?id=${p.id}`) })) : [];
    return [["Actions", match(actions)], ["Pages", match([...pages(MY_SPACE, ""), ...(hasAdmin(can) ? pages(ADMIN, "Admin") : [])]).slice(0, q ? 8 : 6)], ["People", match(folk).slice(0, 6)]].filter(([, items]) => items.length);
  }, [query, people.data, can, isIn, toggle, theme, navigate]);
  const flat = groups.flatMap(([, items]) => items);
  const choose = (item) => { onClose(); item.run(); };
  const move = (to) => { setOn(to); requestAnimationFrame(() => listRef.current?.querySelector(".on")?.scrollIntoView({ block: "nearest" })); };

  return (
    <dialog ref={ref} className="palette" aria-label="Search" onCancel={(e) => { e.preventDefault(); onClose(); }} onMouseDown={(e) => e.target === ref.current && onClose()}
      onKeyDown={(e) => {
        if (e.key === "ArrowDown") { e.preventDefault(); move((on + 1) % Math.max(1, flat.length)); }
        if (e.key === "ArrowUp") { e.preventDefault(); move((on - 1 + flat.length) % Math.max(1, flat.length)); }
        if (e.key === "Enter" && flat[on]) { e.preventDefault(); choose(flat[on]); }
      }}>
      <label className="palette-input"><Search size={19} strokeWidth={1.7} /><input autoFocus value={query} placeholder="Search people, pages and actions" aria-label="Search people, pages and actions" onChange={(e) => { setQuery(e.target.value); setOn(0); }} /></label>
      <div className="palette-list" ref={listRef}>
        {!flat.length && <p className="empty slim">Nothing matches “{query}”</p>}
        {groups.map(([name, items]) => (
          <div key={name}><div className="group">{name}</div>{items.map((item) => { const i = flat.indexOf(item); return <button key={item.label + item.note} type="button" className={`menu-item ${i === on ? "on" : ""}`} onMouseMove={() => i !== on && setOn(i)} onClick={() => choose(item)}><item.Icon size={17} strokeWidth={1.7} />{item.label}{item.note && <small>{item.note}</small>}</button>; })}</div>
        ))}
      </div>
    </dialog>
  );
}

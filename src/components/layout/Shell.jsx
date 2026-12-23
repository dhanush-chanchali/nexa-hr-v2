import { Suspense, useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { ChevronDown } from "lucide-react";
import { ADMIN, MY_SPACE, allowed, hasAdmin } from "../../app/nav.js";
import { useAuth } from "../../app/auth.jsx";
import { useToast } from "../../app/toast.jsx";
import { post } from "../../services/api.js";
import { Segmented, Skeleton } from "../ui/index.jsx";
import { Brand } from "./Brand.jsx";
import { CommandPalette } from "./CommandPalette.jsx";
import { Topbar } from "./Topbar.jsx";

const readClosed = () => { try { return JSON.parse(localStorage.getItem("nexa_nav_closed")) || []; } catch { return []; } };

function Sidebar({ open, admin }) {
  const { can, user } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [closed, setClosed] = useState(readClosed);
  const toggle = (key) => {
    const next = closed.includes(key) ? closed.filter((k) => k !== key) : [...closed, key];
    setClosed(next);
    try { localStorage.setItem("nexa_nav_closed", JSON.stringify(next)); } catch { /* not saved in private browsing */ }
  };
  const space = admin ? "admin" : "me";
  return (
    <aside className={`sidebar ${open ? "open" : ""}`} aria-label="Main menu">
      <Brand />
      {hasAdmin(can) && <div className="space-switch"><Segmented label="Space" value={space} onChange={(v) => navigate(v === "admin" ? "/admin/dashboard" : "/employee/dashboard")} options={[["me", "My space"], ["admin", user.roles.some((r) => !["employee", "manager"].includes(r)) ? "Admin" : "My team"]]} /></div>}
      <nav className="nav">
        {allowed(can, admin ? ADMIN : MY_SPACE).map(([name, items]) => {
          const key = `${space}/${name}`;
          const isOpen = !name || !closed.includes(key) || items.some(([, to]) => pathname.startsWith(to));
          return (
            <div key={key}>
              {name && <button type="button" className="nav-group" aria-expanded={isOpen} onClick={() => toggle(key)}>{name}<ChevronDown size={14} /></button>}
              {isOpen && items.map(([label, to, Icon]) => <NavLink key={to} to={to}><Icon size={18} strokeWidth={1.6} />{label}</NavLink>)}
            </div>
          );
        })}
      </nav>
    </aside>
  );
}

export function Shell() {
  const { user, refresh } = useAuth();
  const notify = useToast();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const admin = pathname.startsWith("/admin");

  useEffect(() => { setMenuOpen(false); window.scrollTo(0, 0); }, [pathname]);
  useEffect(() => {
    const onKey = (e) => {
      const typing = e.target.closest?.("input, textarea, select, dialog");
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setSearching((s) => !s); }
      else if (e.key === "/" && !typing) { e.preventDefault(); setSearching(true); }
      else if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  async function stopViewing() {
    try {
      await post("/auth/view-as/stop");
      await refresh();
    } catch (err) { notify(err.message, "bad"); }
  }

  return (
    <>
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById("main").focus(); }}>Skip to content</a>
      {user.viewed_by && <div className="view-as" role="status">Viewing as {user.name}. Nothing can be changed.<button type="button" onClick={stopViewing}>Go back to {user.viewed_by.name.split(" ")[0]}</button></div>}
      <div className="app">
        <Sidebar open={menuOpen} admin={admin} />
        {menuOpen && <div className="scrim" onClick={() => setMenuOpen(false)} />}
        <Topbar onMenu={() => setMenuOpen(true)} onSearch={() => setSearching(true)} />
        <main className="content" id="main" tabIndex={-1} style={{ outline: "none", boxShadow: "none" }}>
          <Suspense fallback={<div className="stack"><Skeleton height={44} width={260} /><Skeleton height={260} /></div>}><Outlet /></Suspense>
        </main>
      </div>
      {searching && <CommandPalette onClose={() => setSearching(false)} />}
    </>
  );
}

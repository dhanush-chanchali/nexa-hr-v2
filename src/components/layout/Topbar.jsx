import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, CalendarPlus, CircleHelp, HandHeart, LogOut, Menu as MenuIcon, Moon, Plus, Receipt, Search, Sun, UserPlus, UserRound, UserRoundX } from "lucide-react";
import { useAttendance } from "../../app/attendance.jsx";
import { useAuth } from "../../app/auth.jsx";
import { useTheme } from "../../app/theme.jsx";
import { api, post } from "../../services/api.js";
import { ago, clock } from "../../lib/format.js";
import { Avatar, Empty, Menu } from "../ui/index.jsx";

function Notifications() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [data, setData] = useState({ unread: 0, items: [] });
  const load = useCallback(() => api("/notifications").then(setData).catch(() => {}), []);
  useEffect(() => {
    load();
    const timer = setInterval(() => document.visibilityState === "visible" && load(), 60000);
    return () => clearInterval(timer);
  }, [load, user.id]);
  const read = (id) => post("/notifications/read", id ? { id } : {}).then(load).catch(() => {});
  return (
    <Menu className="notes" onOpen={load} label={data.unread ? `Notifications, ${data.unread} unread` : "Notifications"} trigger={<button type="button" className="icon-button"><Bell size={19} strokeWidth={1.7} />{data.unread > 0 && <span className="badge-dot" />}</button>}>
      {(close) => (
        <>
          <div className="notes-head"><h2>Notifications</h2>{data.unread > 0 && <button type="button" className="card-link" onClick={() => read()}>Mark all as read</button>}</div>
          <div className="notes-list">
            {!data.items.length && <Empty slim title="You're all caught up" />}
            {data.items.map((n) => (
              <button key={n.id} type="button" className={`note ${n.read_at ? "" : "unread"}`} onClick={() => { if (!n.read_at) read(n.id); close(); if (n.link) navigate(n.link); }}>
                <span className="dot" /><span><span className="strong">{n.title}</span><br /><span className="small">{n.body}</span><br /><span className="muted small">{ago(n.created_at)}</span></span>
              </button>
            ))}
          </div>
        </>
      )}
    </Menu>
  );
}

export function Topbar({ onMenu, onSearch }) {
  const { user, can, signOut } = useAuth();
  const { theme, toggle } = useTheme();
  const { isIn, seconds, data } = useAttendance();
  const navigate = useNavigate();
  const item = (Icon, label, to) => <button key={to} type="button" className="menu-item" onClick={() => navigate(to)}><Icon size={17} strokeWidth={1.7} />{label}</button>;
  return (
    <header className="topbar">
      <button type="button" className="icon-button menu-only" onClick={onMenu} aria-label="Open menu"><MenuIcon size={20} /></button>
      <button type="button" className="search-button" onClick={onSearch} aria-label="Search"><Search size={17} strokeWidth={1.7} /><span>Search people and pages</span><kbd>{/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘K" : "Ctrl K"}</kbd></button>
      <span className="spacer" />
      {data && <button type="button" className="punch-pill num" onClick={() => navigate("/employee/dashboard")} aria-label={isIn ? "Checked in. Open home." : "Not checked in. Open home."}><span className={`dot ${isIn ? "live" : ""}`} />{isIn ? clock(seconds) : "Not checked in"}</button>}
      <span className="quick-create">
        <Menu label="Create" trigger={<button type="button" className="icon-button"><Plus size={20} strokeWidth={1.7} /></button>}>
          {can("leave:apply") && item(CalendarPlus, "Apply for leave", "/employee/leave?new=1")}
          {can("expense:read") && item(Receipt, "Claim an expense", "/employee/expenses?new=1")}
          {can("helpdesk:read") && item(CircleHelp, "Ask HR", "/employee/hr-requests?new=1")}
          {item(HandHeart, "Send kudos", "/employee/kudos?new=1")}
          {can("employees:write", "org") && item(UserPlus, "Add an employee", "/admin/employees?new=1")}
        </Menu>
      </span>
      <Notifications />
      <button type="button" className="icon-button" onClick={toggle} aria-label={theme === "dark" ? "Use light mode" : "Use dark mode"}>{theme === "dark" ? <Sun size={19} strokeWidth={1.7} /> : <Moon size={19} strokeWidth={1.7} />}</button>
      <Menu label="Your account" trigger={<button type="button" style={{ borderRadius: "50%", marginLeft: 6 }}><Avatar name={user.name} /></button>}>
        <div className="menu-head"><div className="strong">{user.name}</div><div className="muted small">{user.designation}</div></div>
        {item(UserRound, "Profile and security", "/employee/profile")}
        {item(UserPlus, "Onboarding", "/employee/onboarding")}
        {can("exit:read") && item(UserRoundX, "Resignation", "/employee/exit")}
        <button type="button" className="menu-item" onClick={signOut}><LogOut size={17} strokeWidth={1.7} />Sign out</button>
      </Menu>
    </header>
  );
}

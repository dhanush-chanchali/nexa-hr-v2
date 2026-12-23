import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api, post } from "../services/api.js";
import { useAuth } from "./auth.jsx";
import { useToast } from "./toast.jsx";
import { punchTime } from "../lib/format.js";

const AttendanceContext = createContext(null);
export const useAttendance = () => useContext(AttendanceContext);

// One copy of today's punches, shared by the top bar, the home page and the attendance page.
export function AttendanceProvider({ children }) {
  const { user } = useAuth();
  const notify = useToast();
  const [data, setData] = useState(null);
  const [offset, setOffset] = useState(0); // server clock minus this computer's clock
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const accept = useCallback((d) => {
    setData(d);
    setOffset(Date.parse(d.now) - Date.now());
    setNow(Date.now());
    setError(null);
  }, []);
  const load = useCallback(() => api("/attendance/summary").then(accept).catch(setError), [accept]);
  useEffect(() => {
    load();
    const onFocus = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onFocus);
    return () => document.removeEventListener("visibilitychange", onFocus);
  }, [load, user?.id]);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const toggle = useCallback(async () => {
    setBusy(true);
    try {
      const wasIn = !!data?.open;
      const next = await post(wasIn ? "/attendance/punch-out" : "/attendance/punch-in");
      accept(next);
      notify(wasIn ? `Checked out at ${punchTime(next.today.last_out)}` : `Checked in at ${punchTime(next.open.punch_in)}`);
    } catch (err) {
      notify(err.message, "bad");
      load();
    } finally {
      setBusy(false);
    }
  }, [data, accept, notify, load]);

  const value = useMemo(() => {
    const serverNow = now + offset;
    const running = data?.open ? Math.max(0, (serverNow - Date.parse(data.open.punch_in_at)) / 1000) : 0;
    return { data, error, busy, toggle, load, serverNow, isIn: !!data?.open, seconds: (data?.today.worked_seconds || 0) + running };
  }, [data, error, busy, toggle, load, now, offset]);
  return <AttendanceContext.Provider value={value}>{children}</AttendanceContext.Provider>;
}

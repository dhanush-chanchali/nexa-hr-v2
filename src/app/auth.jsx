import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api, post, whenSignedOut } from "../services/api.js";

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);
const WIDTH = { self: 1, team: 2, org: 3 };

export function AuthProvider({ children }) {
  // undefined = still checking, null = signed out
  const [user, setUser] = useState(undefined);
  const [error, setError] = useState(null);
  const refresh = useCallback(async () => {
    setError(null);
    try {
      setUser((await api("/auth/me")).user);
    } catch (err) {
      if (err.status === 401) setUser(null);
      else setError(err);
    }
  }, []);
  useEffect(() => {
    whenSignedOut(() => setUser(null));
    refresh();
  }, [refresh]);

  const value = useMemo(() => ({
    user, error, refresh, setUser,
    // can("leave:approve", "team"): hides what someone can't use. The server checks again.
    can: (permission, scope = "self") => (WIDTH[user?.permissions[permission]] || 0) >= WIDTH[scope],
    async signOut() {
      await post("/auth/logout").catch(() => {});
      setUser(null);
    },
  }), [user, error, refresh]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

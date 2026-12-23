import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../services/api.js";

// Loads a path and keeps it. Pass null to wait. reload() fetches again without a loading flash.
export function useApi(path) {
  const [state, setState] = useState({ path: null, data: null, error: null });
  const latest = useRef(path);
  latest.current = path;
  const load = useCallback(async () => {
    if (!path) return;
    try {
      const data = await api(path);
      if (latest.current === path) setState({ path, data, error: null });
    } catch (error) {
      if (latest.current === path) setState((s) => ({ path, data: s.path === path ? s.data : null, error }));
    }
  }, [path]);
  useEffect(() => { load(); }, [load]);
  const current = state.path === path;
  return { data: current ? state.data : null, error: current && !state.data ? state.error : null, loading: !!path && !current, reload: load };
}

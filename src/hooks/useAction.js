import { useCallback, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useToast } from "../app/toast.jsx";

// Runs a request from a button: one at a time, with a message either way.
export function useAction() {
  const notify = useToast();
  const [busy, setBusy] = useState(false);
  const run = useCallback(async (work, message) => {
    setBusy(true);
    try {
      const result = await work();
      if (message) notify(message);
      return result ?? true;
    } catch (err) {
      notify(err.message, "bad");
      return null;
    } finally {
      setBusy(false);
    }
  }, [notify]);
  return [run, busy];
}

// Open state for a "new" form that can also be opened by a link ending in ?new=1.
export function useNewForm() {
  const [params, setParams] = useSearchParams();
  const [open, setOpen] = useState(false);
  const close = () => { setOpen(false); if (params.has("new")) setParams({}, { replace: true }); };
  return [open || params.has("new"), () => setOpen(true), close];
}

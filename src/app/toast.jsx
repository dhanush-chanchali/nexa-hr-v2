import { createContext, useCallback, useContext, useState } from "react";
import { Check, CircleAlert } from "lucide-react";

const ToastContext = createContext(() => {});
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const notify = useCallback((message, tone = "good") => {
    const id = Math.random();
    setToasts((t) => [...t.slice(-2), { id, message, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tone === "bad" ? 6500 : 3800);
  }, []);
  return (
    <ToastContext.Provider value={notify}>
      {children}
      <div className="toasts" role="status">
        {toasts.map((t) => <div key={t.id} className="toast">{t.tone === "bad" ? <CircleAlert size={18} /> : <Check size={18} />}{t.message}</div>)}
      </div>
    </ToastContext.Provider>
  );
}

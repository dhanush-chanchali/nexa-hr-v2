import { cloneElement, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { CloudOff, Inbox, X } from "lucide-react";
import { initials } from "../../lib/format.js";

export function Button({ children, variant = "", size = "", icon: Icon, className = "", type = "button", ...rest }) {
  return <button type={type} className={`btn ${variant} ${size} ${className}`} {...rest}>{Icon && <Icon size={size === "small" ? 15 : 17} strokeWidth={1.8} />}{children}</button>;
}

export function Page({ title, intro, actions, children }) {
  useEffect(() => { document.title = title ? `${title} · Nexa HR` : "Nexa HR"; }, [title]);
  return (
    <div className="page">
      <header className="page-head"><div><h1>{title}</h1>{intro && <p>{intro}</p>}</div>{actions && <div className="page-actions">{actions}</div>}</header>
      {children}
    </div>
  );
}

export function Card({ title, action, to, linkText = "View all", flush, className = "", children }) {
  return (
    <section className={`card ${flush ? "flush" : ""} ${className}`}>
      {title && <div className="card-head"><h2>{title}</h2>{action}{to && <Link className="card-link" to={to}>{linkText}</Link>}</div>}
      {children}
    </section>
  );
}

export const Avatar = ({ name, size = "" }) => <span className={`avatar ${size}`} aria-hidden="true">{initials(name)}</span>;
export const Person = ({ name, note, size }) => <div className="person"><Avatar name={name} size={size} /><div><div className="strong clip">{name}</div>{note && <div className="muted small clip">{note}</div>}</div></div>;

const TONES = { good: ["Approved", "Completed", "Resolved", "Verified", "Published", "Active", "Hired", "Cleared", "Finalised", "Working", "Done"], warn: ["Pending", "Submitted", "Open", "In Progress", "Under Review", "Offer", "Medium", "Late", "Overdue"], bad: ["Rejected", "High", "Absent", "Missed check-out"] };
export function Status({ children, tone }) {
  return <span className={`status ${tone ?? Object.keys(TONES).find((t) => TONES[t].includes(children)) ?? ""}`}>{children}</span>;
}

export const Figure = ({ label, value, unit, note }) => <div className="figure"><span>{label}</span><b>{value}{unit && <em>{unit}</em>}</b>{note && <small>{note}</small>}</div>;
export const Figures = ({ children }) => <div className="figures">{children}</div>;
export const Track = ({ value, label }) => <div className="track" role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin="0" aria-valuemax="100" aria-label={label}><i style={{ width: `${Math.min(100, Math.max(0, value))}%` }} /></div>;

export function Segmented({ value, onChange, options, label }) {
  return <div className="segmented" role="group" aria-label={label}>{options.map(([id, text]) => <button key={id} type="button" className={value === id ? "on" : ""} aria-pressed={value === id} onClick={() => onChange(id)}>{text}</button>)}</div>;
}
export function Tabs({ value, onChange, options, label }) {
  return <div className="tabs" role="tablist" aria-label={label}>{options.map(([id, text]) => <button key={id} type="button" role="tab" aria-selected={value === id} className={value === id ? "on" : ""} onClick={() => onChange(id)}>{text}</button>)}</div>;
}

export function Empty({ title, children, icon: Icon = Inbox, action, slim }) {
  if (slim) return <p className="empty slim">{title}</p>;
  return <div className="empty"><Icon size={26} strokeWidth={1.4} /><h3>{title}</h3>{children && <p>{children}</p>}{action}</div>;
}
export const Skeleton = ({ height = 20, width = "100%" }) => <div className="skeleton" style={{ height, width }} />;
const Loading = () => <div className="stack" aria-busy="true" aria-label="Loading"><Skeleton height={120} /><Skeleton height={240} /></div>;

// Shows loading and error states, then the page: <Load from={useApi("/x")}>{(data) => ...}</Load>
export function Load({ from, children, loading = <Loading /> }) {
  if (from.data) return children(from.data);
  if (from.error) return <Card><Empty icon={CloudOff} title={from.error.status === 403 ? "You don't have access to this" : "This didn't load"} action={from.error.status !== 403 && <Button onClick={from.reload}>Try again</Button>}>{from.error.status !== 403 && from.error.message}</Empty></Card>;
  return loading;
}

export function Modal({ title, onClose, wide, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const before = document.activeElement;
    ref.current.showModal();
    ref.current.querySelector(".modal-body :is(input:not(.sr), select, textarea)")?.focus(); // start in the first field, not on Close
    return () => before?.focus?.();
  }, []);
  return (
    <dialog ref={ref} className={`modal ${wide ? "wide" : ""}`} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }} onMouseDown={(e) => e.target === ref.current && onClose()}>
      <div className="modal-head"><h2>{title}</h2><button type="button" className="icon-button" onClick={onClose} aria-label="Close"><X size={19} /></button></div>
      <div className="modal-body">{children}</div>
    </dialog>
  );
}

export function Confirm({ title, children, action, danger, onConfirm, onClose }) {
  const [busy, setBusy] = useState(false);
  return (
    <Modal title={title} onClose={onClose}>
      <p>{children}</p>
      <div className="modal-foot"><Button variant="quiet" onClick={onClose}>Cancel</Button><Button variant={danger ? "danger" : "primary"} disabled={busy} onClick={async () => { setBusy(true); await onConfirm(); setBusy(false); }}>{action}</Button></div>
    </Modal>
  );
}

// A button that opens a menu. Closes on Escape, on an outside click and after a choice.
export function Menu({ trigger, children, className = "", label, onOpen }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (e.type === "keydown" ? e.key === "Escape" : !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", close); };
  }, [open]);
  return (
    <div className="menu-wrap" ref={ref}>
      {cloneElement(trigger, { onClick: () => { if (!open) onOpen?.(); setOpen(!open); }, "aria-expanded": open, "aria-haspopup": "true", "aria-label": label })}
      {open && <div className={`menu ${className}`}>{typeof children === "function" ? children(() => setOpen(false)) : <div onClick={() => setOpen(false)}>{children}</div>}</div>}
    </div>
  );
}

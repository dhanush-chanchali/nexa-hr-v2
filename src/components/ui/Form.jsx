import { useId, useState } from "react";
import { FileUp } from "lucide-react";
import { upload } from "../../services/api.js";
import { Button, Modal } from "./index.jsx";

export function Field({ label, name, type = "text", options, value, onChange, error, hint, optional, half, ...rest }) {
  const id = useId();
  const props = { id, name, value: value ?? "", onChange: (e) => onChange(e.target.value), "aria-invalid": error ? true : undefined, "aria-describedby": error || hint ? `${id}-note` : undefined, required: !optional, ...rest };
  if (type === "checkbox") return <label className={`check ${half ? "half" : ""}`}><input type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} />{label}</label>;
  if (type === "file") return <FileField {...{ label, value, onChange, error, optional, purpose: rest.purpose }} />;
  return (
    <label className={`field ${half ? "half" : ""}`} htmlFor={id}>
      <span>{label}{optional && <i> (optional)</i>}</span>
      {type === "select" ? <select {...props}><option value="">Choose…</option>{options.map((o) => (Array.isArray(o) ? <option key={o[0]} value={o[0]}>{o[1]}</option> : <option key={o}>{o}</option>))}</select>
        : type === "textarea" ? <textarea {...props} /> : <input type={type} {...props} />}
      {(error || hint) && <small id={`${id}-note`} className={error ? "error" : ""}>{error ? `This ${error}` : hint}</small>}
    </label>
  );
}

function FileField({ label, value, onChange, purpose, optional }) {
  const [state, setState] = useState({});
  async function pick(file) {
    if (!file) return;
    setState({ busy: true });
    try {
      const saved = await upload(file, purpose);
      setState({ name: saved.name });
      onChange(saved.id);
    } catch (err) {
      setState({ error: err.message });
      onChange("");
    }
  }
  return (
    <div className="field">
      <span>{label}{optional && <i> (optional)</i>}</span>
      <label className="drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); pick(e.dataTransfer.files[0]); }}>
        <input className="sr" type="file" accept=".pdf,.png,.jpg,.jpeg" onChange={(e) => pick(e.target.files[0])} />
        <FileUp size={20} strokeWidth={1.5} /><b className="strong">{state.busy ? "Uploading…" : value ? state.name : "Choose a file or drop it here"}</b><span className="muted small">PDF, PNG or JPG, up to 10 MB</span>
      </label>
      {state.error && <small className="error" role="alert">{state.error}</small>}
    </div>
  );
}

// fields: [{ name, label, type, options, half, optional, hint }]. onSubmit throws to show an error.
export function Form({ fields, initial = {}, submit = "Save", onSubmit, onCancel, children }) {
  const [values, setValues] = useState(initial);
  const [failed, setFailed] = useState(null);
  const [busy, setBusy] = useState(false);
  async function send(e) {
    e.preventDefault();
    setBusy(true);
    setFailed(null);
    try {
      await onSubmit(Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v === "" ? null : v])));
    } catch (err) {
      setFailed(err);
    } finally {
      setBusy(false);
    }
  }
  const shown = fields.filter((f) => f && (!f.when || f.when(values)));
  return (
    <form onSubmit={send}>
      <div className="form">
        {shown.map(({ when, ...f }) => <Field key={f.name} {...f} value={values[f.name]} error={failed?.fields?.[f.name]} onChange={(v) => setValues((s) => ({ ...s, [f.name]: v }))} />)}
        {children?.(values)}
        {failed && <p className="form-error" role="alert">{failed.message}</p>}
      </div>
      <div className="modal-foot">{onCancel && <Button variant="quiet" onClick={onCancel}>Cancel</Button>}<Button variant="primary" type="submit" disabled={busy}>{busy ? "Saving…" : submit}</Button></div>
    </form>
  );
}

export const FormModal = ({ title, wide, onClose, ...form }) => <Modal title={title} wide={wide} onClose={onClose}><Form {...form} onCancel={onClose} /></Modal>;

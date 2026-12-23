import { useAuth } from "../../app/auth.jsx";
import { useToast } from "../../app/toast.jsx";
import { Form } from "../../components/ui/Form.jsx";
import { Card, Load, Page } from "../../components/ui/index.jsx";
import { useApi } from "../../hooks/useApi.js";
import { put } from "../../services/api.js";

const GROUPS = [
  ["Company", [{ name: "company_name", label: "Company name", maxLength: 120 }, { name: "work_hours", label: "Office hours", maxLength: 60, half: true }, { name: "notice_period_days", label: "Notice period, in days", type: "number", min: 0, max: 180, half: true }]],
  ["Yearly leave", [{ name: "casual_leaves", label: "Casual leave", type: "number", min: 0, max: 60, half: true }, { name: "sick_leaves", label: "Sick leave", type: "number", min: 0, max: 60, half: true }, { name: "earned_leaves", label: "Earned leave", type: "number", min: 0, max: 60, half: true }]],
  ["AI help", [{ name: "ai_model", label: "Ollama model", maxLength: 80, hint: "Used for review summaries and interview questions. It runs on this computer." }]],
];
export function Settings() {
  const { user } = useAuth();
  const from = useApi("/settings");
  const notify = useToast();
  return (
    <Page title="Settings">
      <Load from={from}>{(s) => GROUPS.map(([title, fields]) => <Card key={title} title={title}><Form initial={s} fields={fields.map((f) => ({ ...f, disabled: !!user.viewed_by }))} onSubmit={async (v) => { await put("/settings", Object.fromEntries(fields.map((f) => [f.name, v[f.name]]))); await from.reload(); notify("Settings saved"); }} /></Card>)}</Load>
    </Page>
  );
}

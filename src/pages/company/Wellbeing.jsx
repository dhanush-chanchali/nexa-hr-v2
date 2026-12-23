import { Annoyed, Frown, Laugh, Meh, Smile } from "lucide-react";
import { useAuth } from "../../app/auth.jsx";
import { useToast } from "../../app/toast.jsx";
import { Form } from "../../components/ui/Form.jsx";
import { Card, Empty, Figure, Figures, Load, Page } from "../../components/ui/index.jsx";
import { useAction } from "../../hooks/useAction.js";
import { useApi } from "../../hooks/useApi.js";
import { shortDate, today } from "../../lib/format.js";
import { post } from "../../services/api.js";
import { useState } from "react";

const MOODS = [[1, "Awful", Frown], [2, "Low", Annoyed], [3, "Okay", Meh], [4, "Good", Smile], [5, "Great", Laugh]];
const Suggestions = () => <Load from={useApi("/wellness/suggestions")}>{(rows) => <Card title="Suggestions received">{!rows.length && <Empty slim title="None yet" />}<ul className="list">{rows.map((s) => <li key={s.id}><p className="grow">{s.body}</p><span className="muted small">{shortDate(s.at)}</span></li>)}</ul></Card>}</Load>;

export function Wellbeing() {
  const { can, user } = useAuth();
  const from = useApi("/wellness");
  const [run, busy] = useAction();
  const [sent, setSent] = useState(0);
  const notify = useToast();
  return (
    <Page title="Wellbeing" intro="Private to you. Your manager and HR can't see your mood or these figures.">
      <Load from={from}>
        {(d) => {
          const last = d.moods.at(-1);
          const now = last && new Date(last.at).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) === today() ? last.mood : null;
          return (
            <>
              <Card title="How are you today?"><div className="moods">{MOODS.map(([n, label, Icon]) => <button key={n} type="button" className={now === n ? "on" : ""} aria-pressed={now === n} disabled={busy || !!user.viewed_by} onClick={async () => { if (await run(() => post("/wellness/mood", { mood: n }), "Saved, just for you")) from.reload(); }}><Icon size={30} strokeWidth={1.3} />{label}</button>)}</div>
                {d.moods.length > 1 && <p className="muted small" style={{ marginTop: 18 }}>Recently: {d.moods.slice(-7).map((m) => `${MOODS[m.mood - 1][1].toLowerCase()} on ${shortDate(m.at)}`).join(", ")}</p>}</Card>
              <Figures>{d.signals.map((s) => <Figure key={s.label} label={s.label} value={s.value.split(" ")[0] === "No" ? "None yet" : s.value.split(" ")[0]} unit={s.value.startsWith("No") ? null : s.value.split(" ")[1]} note={s.watch ? <span style={{ color: "var(--warn)" }}>{s.hint}</span> : "Looks fine"} />)}</Figures>
            </>
          );
        }}
      </Load>
      {!user.viewed_by && <Card title="Suggestion box"><p className="muted" style={{ marginBottom: 16 }}>HR sees the words and the date, not who wrote it.</p><Form key={sent} submit="Send without my name" fields={[{ name: "body", label: "Your suggestion", type: "textarea", maxLength: 1000 }]} onSubmit={async (v) => { await post("/wellness/suggestion", v); setSent(sent + 1); notify("Sent without your name"); }} /></Card>}
      {can("announcements:write", "org") && <Suggestions key={`s${sent}`} />}
    </Page>
  );
}

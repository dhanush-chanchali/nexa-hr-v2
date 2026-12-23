import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useAuth } from "../../app/auth.jsx";
import { useToast } from "../../app/toast.jsx";
import { FormModal } from "../../components/ui/Form.jsx";
import { Button, Card, Confirm, Empty, Load, Page, Segmented, Status } from "../../components/ui/index.jsx";
import { useAction } from "../../hooks/useAction.js";
import { useApi } from "../../hooks/useApi.js";
import { daysUntil, shortMonth, today, weekdayDate } from "../../lib/format.js";
import { del, post } from "../../services/api.js";

export function Holidays() {
  const { can, user } = useAuth();
  const from = useApi("/holidays");
  const notify = useToast();
  const [run] = useAction();
  const [year, setYear] = useState(null);
  const [creating, setCreating] = useState(false);
  const [removing, setRemoving] = useState(null);
  const manage = can("settings:write", "org") && !user.viewed_by;
  return (
    <Page title="Holidays" intro="Optional holidays are ones you can choose to take as leave." actions={manage && <Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>Add a holiday</Button>}>
      <Load from={from}>
        {(rows) => {
          const next = rows.find((h) => h.date >= today() && !h.optional);
          const years = [...new Set(rows.map((h) => h.date.slice(0, 4)))].filter((y) => y >= today().slice(0, 4));
          const chosen = year || (years.includes(today().slice(0, 4)) && today() < `${today().slice(0, 4)}-12-01` ? today().slice(0, 4) : years.at(-1));
          const list = rows.filter((h) => h.date.startsWith(chosen));
          const n = next && daysUntil(next.date);
          return (
            <>
              {next && <section className="next-holiday"><div><p>Next holiday</p><h2>{next.name}</h2><p>{weekdayDate(next.date)}</p></div><div className="days"><b>{n === 0 ? "Today" : n}</b>{n > 0 && (n === 1 ? "day to go" : "days to go")}</div></section>}
              <Card title={`${chosen || "All"} calendar`} action={years.length > 1 && <Segmented label="Year" value={chosen} onChange={setYear} options={years.map((y) => [y, y])} />}>
                {!list.length && <Empty title="No holidays yet">{manage ? "Add the days your office is closed." : "HR hasn't added any yet."}</Empty>}
                <ul className="list">
                  {list.map((h) => (
                    <li key={h.id} style={h.date < today() ? { opacity: 0.55 } : undefined}>
                      <div className="holiday-date"><b className="num">{Number(h.date.slice(8))}</b><small>{shortMonth(h.date.slice(0, 7))}</small></div>
                      <div className="grow"><div className="strong">{h.name}</div><div className="muted small">{h.day}</div></div>
                      {!!h.optional && <Status>Optional</Status>}
                      {manage && h.date > today() && <button type="button" className="icon-button" aria-label={`Remove ${h.name}`} onClick={() => setRemoving(h)}><Trash2 size={17} strokeWidth={1.7} /></button>}
                    </li>
                  ))}
                </ul>
              </Card>
            </>
          );
        }}
      </Load>
      {creating && <FormModal title="Add a holiday" onClose={() => setCreating(false)} fields={[{ name: "name", label: "Name", maxLength: 80 }, { name: "date", label: "Date", type: "date" }, { name: "optional", label: "Optional: people choose whether to take it", type: "checkbox" }]} onSubmit={async (v) => { await post("/holidays", v); await from.reload(); setCreating(false); notify("Holiday added"); }} />}
      {removing && <Confirm title={`Remove ${removing.name}?`} action="Remove" danger onClose={() => setRemoving(null)} onConfirm={async () => { if (await run(() => del(`/holidays/${removing.id}`), "Holiday removed")) await from.reload(); setRemoving(null); }}>{weekdayDate(removing.date)} becomes a normal day.</Confirm>}
    </Page>
  );
}

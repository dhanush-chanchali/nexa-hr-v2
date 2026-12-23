import { useEffect, useId, useRef } from "react";
import { Track } from "./index.jsx";

// Rows of labelled bars. The number is always printed, so nothing depends on reading a length.
export function Bars({ items, format = (n) => n, max }) {
  const top = max || Math.max(1, ...items.map((i) => i.value));
  return <ul className="bars">{items.map((i) => <li key={i.label}><span className="clip">{i.label}</span><Track value={(i.value / top) * 100} label={i.label} /><span className="strong num">{format(i.value)}</span></li>)}</ul>;
}

// One column per month, with the exact figure on hover or focus.
export function Columns({ items, format, label }) {
  const top = Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="columns" aria-label={label}>
      {items.map((i) => <li key={i.label + i.title} tabIndex={0} aria-label={`${i.title}: ${format(i.value)}`}><i className="bar" style={{ height: `${(i.value / top) * 86}%` }} /><small>{i.label}</small><span className="tip num">{i.title}: {format(i.value)}</span></li>)}
    </ul>
  );
}

const point = (angle, r) => [150 + r * Math.sin(angle), 150 - r * Math.cos(angle)];
const angleOf = (ms) => { // where the hour hand would point, in India
  const d = new Date(ms + 5.5 * 3600000);
  return ((d.getUTCHours() % 12) + d.getUTCMinutes() / 60 + d.getUTCSeconds() / 3600) * (Math.PI / 6);
};

const minuteAngle = (ms) => ((ms / 60000) % 60 + 30) * (Math.PI / 30); // India is 30 minutes off UTC's hour

// Glides round once a minute. It reads the clock on every frame, so it can't drift.
function SecondsDot() {
  const ref = useRef(null);
  useEffect(() => {
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    let frame;
    const move = () => {
      const seconds = (Date.now() / 1000) % 60;
      ref.current.setAttribute("transform", `rotate(${(calm.matches ? Math.floor(seconds) : seconds) * 6} 150 150)`);
      frame = requestAnimationFrame(move);
    };
    move();
    return () => cancelAnimationFrame(frame);
  }, []);
  return <circle ref={ref} className="second" cx="150" cy="2" r="2.6" />;
}

// A watch face. The large dot is the hour; with `clock`, smaller ones mark the minute and second. Each stretch of work is an arc between the times it started and ended.
export function Dial({ sessions = [], now, main, sub, label, clock }) {
  const id = useId();
  const arc = ([from, to]) => {
    const a = angleOf(from);
    const sweep = Math.min(Math.PI * 1.999, Math.max(0.02, ((to - from) / 3600000) * (Math.PI / 6)));
    const [x1, y1] = point(a, 118);
    const [x2, y2] = point(a + sweep, 118);
    return `M${x1} ${y1} A118 118 0 ${sweep > Math.PI ? 1 : 0} 1 ${x2} ${y2}`;
  };
  const [hx, hy] = point(angleOf(now), 118);
  const [mx, my] = point(minuteAngle(now), 137.5);
  return (
    <svg className="dial" viewBox="0 0 300 300" role="img" aria-labelledby={id}>
      <title id={id}>{label}</title>
      {Array.from({ length: 60 }, (_, i) => {
        const a = (i * Math.PI) / 30;
        const hour = i % 5 === 0;
        const [x1, y1] = point(a, 143);
        const [x2, y2] = point(a, hour ? 132 : 137);
        return <line key={i} className={`tick ${hour ? "hour" : ""}`} x1={x1} y1={y1} x2={x2} y2={y2} strokeWidth={hour ? 1.6 : 1} strokeLinecap="round" />;
      })}
      <circle className="ring" cx="150" cy="150" r="118" fill="none" strokeWidth="8" />
      {sessions.map((s) => <path key={s[0]} className="arc" d={arc(s)} fill="none" strokeWidth="8" strokeLinecap="round" />)}
      <circle className="hand" cx={hx} cy={hy} r="6.5" />
      {clock && <><circle className="minute" cx={mx} cy={my} r="4" /><SecondsDot /></>}
      {[[12, 0], [3, 1], [6, 2], [9, 3]].map(([n, q]) => { const [x, y] = point((q * Math.PI) / 2, 96); return <text key={n} x={x} y={y + 5} textAnchor="middle" fontSize="14">{n}</text>; })}
      {main && <text className="time" x="150" y="156" textAnchor="middle">{main}</text>}
      {sub && <text x="150" y="182" textAnchor="middle" fontSize="14">{sub}</text>}
    </svg>
  );
}

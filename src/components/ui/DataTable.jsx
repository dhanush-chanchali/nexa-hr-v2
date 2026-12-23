import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { Empty } from "./index.jsx";

// columns: [{ key, label, render, value (for sorting and search), align }]. The first column titles the row on phones.
export function DataTable({ rows, columns, search, filters, empty = "Nothing here yet", emptyNote, onRow, size = 15, rowKey = "id", sort: startSort }) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState(startSort || null);
  const [page, setPage] = useState(0);
  const valueOf = (c, row) => (c.value ? c.value(row) : row[c.key]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    let out = q ? rows.filter((r) => columns.some((c) => String(valueOf(c, r) ?? "").toLowerCase().includes(q))) : rows;
    const col = sort && columns.find((c) => c.key === sort.key);
    if (col) out = [...out].sort((a, b) => {
      const [x, y] = [valueOf(col, a) ?? "", valueOf(col, b) ?? ""];
      return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y))) * (sort.down ? -1 : 1);
    });
    return out;
  }, [rows, columns, query, sort]);
  const last = Math.max(0, Math.ceil(shown.length / size) - 1);
  const at = Math.min(page, last);

  return (
    <section className="card flush">
      {(search || filters) && (
        <div className="table-tools">
          {search && <label className="search-button field-search" style={{ cursor: "text" }}><Search size={16} /><input style={{ flex: 1, minWidth: 0, border: 0, background: "none", outline: "none", boxShadow: "none" }} type="search" placeholder={search} aria-label={search} value={query} onChange={(e) => { setQuery(e.target.value); setPage(0); }} /></label>}
          {filters}
        </div>
      )}
      {!shown.length ? <Empty title={query ? "No matches" : empty}>{query ? "Try a shorter search." : emptyNote}</Empty> : (
        <div className="table-scroll">
          <table className="cards">
            <thead><tr>{columns.map((c) => (
              <th key={c.key} className={c.align === "right" ? "right" : ""} aria-sort={sort?.key === c.key ? (sort.down ? "descending" : "ascending") : undefined}>
                {c.label && c.sort !== false ? <button type="button" onClick={() => setSort({ key: c.key, down: sort?.key === c.key ? !sort.down : false })}>{c.label}{sort?.key === c.key && (sort.down ? <ArrowDown size={13} /> : <ArrowUp size={13} />)}</button> : c.label || <span className="sr">Actions</span>}
              </th>))}</tr></thead>
            <tbody>{shown.slice(at * size, (at + 1) * size).map((row) => (
              <tr key={row[rowKey]} className={onRow ? "click" : ""} tabIndex={onRow ? 0 : undefined} onClick={onRow && ((e) => !e.target.closest("button, a") && onRow(row))} onKeyDown={onRow && ((e) => e.key === "Enter" && e.target === e.currentTarget && onRow(row))}>
                {columns.map((c, i) => <td key={c.key} data-label={c.label || ""} className={`${i === 0 ? "main" : ""} ${c.align === "right" ? "right num" : ""}`}>{c.render ? c.render(row) : row[c.key]}</td>)}
              </tr>))}</tbody>
          </table>
        </div>
      )}
      {last > 0 && (
        <div className="pager"><span className="num">{at * size + 1}–{Math.min(shown.length, (at + 1) * size)} of {shown.length}</span>
          <div className="row" style={{ gap: 4 }}><button type="button" className="icon-button" disabled={!at} onClick={() => setPage(at - 1)} aria-label="Previous page"><ChevronLeft size={18} /></button><button type="button" className="icon-button" disabled={at === last} onClick={() => setPage(at + 1)} aria-label="Next page"><ChevronRight size={18} /></button></div>
        </div>
      )}
    </section>
  );
}

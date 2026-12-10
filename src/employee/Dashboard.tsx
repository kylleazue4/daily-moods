import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { autoGroup, drillPeriod, report, yearly, yearPeriod, type Filters, type Group, type Sale, type YearPeriod } from "../lib/analytics.ts";
import { axisTicks, labelled } from "../lib/chart.ts";
import { api, useAccount, useDb } from "../lib/data.ts";
import { kitchenQueue } from "../lib/orders.ts";
import type { PayMethod } from "../lib/types.ts";
import { ErrorNote, METHOD_LABEL, money, PageHead, paymentText, StatusBadge, when } from "../ui.tsx";
import { Stat } from "./Admin.tsx";

type Metric = "sales" | "orders" | "average";
const METRICS: Record<Metric, string> = { sales: "Sales", orders: "Orders", average: "Average order" };
const RANGES = [["7d", "7 days"], ["30d", "30 days"], ["90d", "90 days"], ["ytd", "This year"], ["1y", "1 year"], ["3y", "3 years"], ["5y", "5 years"], ["all", "All time"], ["custom", "Custom"]] as const;
type Range = (typeof RANGES)[number][0];
const GROUPS: [Group | "auto", string][] = [["auto", "Auto"], ["day", "Day"], ["week", "Week"], ["month", "Month"], ["year", "Year"]];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const CHANNEL_LABEL: Record<string, string> = { walk_in: "Walk-in", online: "Online pickup" };

const show = (metric: Metric, value: number) => (metric === "orders" ? value.toLocaleString("en-PH") : money(Math.round(value)));
const short = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(n >= 1e4 ? 0 : 1)}k` : String(Math.round(n)));
const hourText = (h: number) => `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`;
const dateText = (d: Date, group: Group) =>
  group === "hour" ? `${d.toLocaleDateString("en-PH", { month: "short", day: "numeric" })}, ${hourText(d.getHours())}`
  : group === "year" ? String(d.getFullYear())
  : group === "month" ? `${MONTHS[d.getMonth()]} ${d.getFullYear()}`
  : `${group === "week" ? "Week of " : ""}${d.toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" })}`;
const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const fromIso = (text: string) => new Date(`${text}T00:00:00`);

function rangeDates(range: Range, today: Date, oldest: Date, custom: { from: string; to: string }): [Date, Date] {
  const y = today.getFullYear(), m = today.getMonth(), d = today.getDate();
  if (range === "custom") {
    const a = custom.from ? fromIso(custom.from) : oldest;
    const b = custom.to ? fromIso(custom.to) : today;
    return a <= b ? [a, b] : [b, a];
  }
  if (range === "all") return [oldest, today];
  if (range === "ytd") return [new Date(y, 0, 1), today];
  if (range.endsWith("y")) return [new Date(y - parseInt(range), m, d + 1), today];
  return [new Date(y, m, d - parseInt(range) + 1), today];
}

/** Older orders are fetched once; the live recent orders replace their copies. */
function useSales() {
  const live = useDb().orders;
  const [history, setHistory] = useState<Sale[]>();
  const [error, setError] = useState("");
  const load = useCallback(() => {
    setError("");
    api.salesHistory().then(setHistory, (e) => setError(e instanceof Error ? e.message : "Could not load older sales."));
  }, []);
  useEffect(load, [load]);
  const sales = useMemo(() => {
    const byId = new Map<string, Sale>((history ?? []).map((o) => [o.id, o]));
    for (const o of live) byId.set(o.id, o);
    return [...byId.values()];
  }, [history, live]);
  return { sales, loading: !history && !error, error, load };
}

/* ---------- Pieces ---------- */
const Section = ({ title, text, children }: { title: string; text: string; children: ReactNode }) => (
  <section className="space-y-3">
    <div className="border-b border-line pb-2">
      <h2 className="text-lg font-extrabold tracking-tight">{title}</h2>
      <p className="text-sm text-muted">{text}</p>
    </div>
    {children}
  </section>
);

function Delta({ now, before }: { now: number; before: number }) {
  if (!before) return <span className="text-xs text-muted">No earlier data to compare</span>;
  const change = ((now - before) / before) * 100;
  return <span className={`badge ${change >= 0 ? "badge-ok" : "badge-bad"}`}>{change >= 0 ? "▲" : "▼"} {Math.abs(change).toFixed(1)}%</span>;
}

const Pick = ({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) => (
  <label className="min-w-36 flex-1 text-xs font-bold text-muted">
    {label}
    <select className="input mt-1 !min-h-10 text-ink" value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
    </select>
  </label>
);

function Segmented<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: [T, string][] }) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map(([v, text]) => <button key={v} className={`segment !px-3 ${value === v ? "segment-on" : ""}`} aria-pressed={value === v} onClick={() => onChange(v)}>{text}</button>)}
    </div>
  );
}

/** One measure in one colour, with the value printed beside each bar. Clicking a bar narrows the dashboard to it. */
function Bars({ title, rows, onPick }: { title: string; rows: { key: string; label: string; value: number }[]; onPick: (key: string, label: string) => void }) {
  const total = rows.reduce((sum, r) => sum + r.value, 0);
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="card">
      <h3 className="mb-4 font-bold">{title}</h3>
      {!rows.length && <p className="text-sm text-muted">No sales match.</p>}
      <ul className="space-y-3">
        {rows.map((r) => (
          <li key={r.key} className="text-sm">
            <button type="button" className="block w-full cursor-pointer rounded text-left hover:bg-sand/60" onClick={() => onPick(r.key, r.label)}>
              <span className="mb-1 flex justify-between gap-3"><span>{r.label}</span><span className="text-muted">{money(r.value)} · {Math.round((r.value / total) * 100)}%</span></span>
              <span className="block h-2 rounded-full bg-sand"><span className="block h-2 rounded-full bg-chart" style={{ width: `${(r.value / max) * 100}%` }} /></span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Numbers down the left of a plot, with a faint line across for each. */
function Plot({ ticks, format, height, children }: { ticks: number[]; format: (n: number) => string; height: string; children: ReactNode }) {
  const top = ticks[ticks.length - 1];
  return (
    <div className={`mt-2 flex gap-2 ${height}`}>
      <div className="relative w-11 shrink-0 text-right text-[11px] text-muted" aria-hidden="true">
        {ticks.map((t) => <span key={t} className="absolute right-0 translate-y-1/2 leading-none" style={{ bottom: `${(t / top) * 100}%` }}>{format(t)}</span>)}
      </div>
      <div className="relative min-w-0 flex-1">
        {ticks.map((t) => <div key={t} className={`absolute inset-x-0 border-t ${t ? "border-line/70" : "border-line"}`} style={{ bottom: `${(t / top) * 100}%` }} />)}
        <div className="absolute inset-0">{children}</div>
      </div>
    </div>
  );
}

function Columns({ title, note, labels, values, onPick }: { title: string; note: string; labels: string[]; values: number[]; onPick: (index: number) => void }) {
  const ticks = axisTicks(Math.max(...values));
  const max = ticks[ticks.length - 1];
  const peak = values.indexOf(Math.max(...values));
  return (
    <div className="card">
      <h3 className="font-bold">{title}</h3>
      <p className="mb-3 text-sm text-muted">{values[peak] ? <>Busiest: <b className="text-ink">{labels[peak]}</b> ({values[peak].toLocaleString()} {note})</> : "No sales match."}</p>
      <Plot ticks={ticks} format={short} height="h-44">
        <div className="flex h-full items-end gap-1">
          {values.map((v, i) => (
            <button type="button" key={labels[i]} title={`${labels[i]}: ${v} ${note}`} aria-label={`${labels[i]}: ${v} ${note}`} disabled={!v} onClick={() => onPick(i)}
              className="flex h-full flex-1 cursor-pointer items-end rounded-t hover:bg-sand/60 disabled:cursor-default">
              <span className={`block w-full rounded-t ${i === peak && v ? "bg-chart" : "bg-[#eac977]"}`} style={{ height: `${(v / max) * 100}%` }} />
            </button>
          ))}
        </div>
      </Plot>
      <div className="mt-1 ml-13 flex gap-1 text-center text-[10px] leading-tight text-muted">{labels.map((l) => <span key={l} className="min-w-0 flex-1 overflow-hidden">{l}</span>)}</div>
    </div>
  );
}

/** The main chart. Sales and orders stack walk-in on online; an average cannot be stacked. */
function Trend({ series, group, metric, onPick }: { series: ReturnType<typeof report>["series"]; group: Group; metric: Metric; onPick: (date: Date) => void }) {
  const [hover, setHover] = useState<number>();
  const [table, setTable] = useState(false);
  const ticks = axisTicks(Math.max(...series.map((b) => b.total[metric])));
  const max = ticks[ticks.length - 1];
  const marks = labelled(series.length, 10);
  const axisText = (d: Date) =>
    group === "hour" ? hourText(d.getHours())
    : group === "year" ? String(d.getFullYear())
    : group === "month" ? `${MONTHS[d.getMonth()]} ’${String(d.getFullYear()).slice(2)}`
    : `${MONTHS[d.getMonth()]} ${d.getDate()}`;
  const shown = series[Math.min(hover ?? series.length - 1, series.length - 1)];
  const parts = metric === "average" ? ([["total", "bg-chart"]] as const) : ([["online", "bg-[#eac977]"], ["walk_in", "bg-chart"]] as const);
  const detail = (b: (typeof series)[number]) =>
    `${show(metric, b.total[metric])}${metric === "average" ? "" : ` (${show(metric, b.walk_in[metric])} walk-in, ${show(metric, b.online[metric])} online)`}`;
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted">{dateText(shown.date, group)}: <b className="text-ink">{detail(shown)}</b></p>
        <div className="flex items-center gap-4 text-xs text-muted">
          {metric !== "average" && (
            <span className="flex gap-3">
              <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-chart" />Walk-in</span>
              <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-[#eac977]" />Online</span>
            </span>
          )}
          <button className="btn btn-soft" onClick={() => setTable(!table)}>{table ? "Show chart" : "Show table"}</button>
        </div>
      </div>
      {table ? (
        <div className="table-wrap max-h-72 overflow-y-auto">
          <table className="table">
            <thead><tr><th>Period</th><th>Orders</th><th>Walk-in sales</th><th>Online sales</th><th>Sales</th><th>Average</th></tr></thead>
            <tbody>{series.map((b) => <tr key={b.date.getTime()}><td>{dateText(b.date, group)}</td><td>{b.total.orders}</td><td>{money(b.walk_in.sales)}</td><td>{money(b.online.sales)}</td><td>{money(b.total.sales)}</td><td>{money(Math.round(b.total.average))}</td></tr>)}</tbody>
          </table>
        </div>
      ) : (
        <>
          <Plot ticks={ticks} format={(n) => (metric === "orders" ? short(n) : `₱${short(n)}`)} height="h-72">
            <div className="flex h-full items-stretch gap-px sm:gap-0.5" onMouseLeave={() => setHover(undefined)}>
              {series.map((b, i) => (
                <button key={b.date.getTime()} onClick={() => group !== "hour" && b.total.orders > 0 && onPick(b.date)} className={`${group !== "hour" && b.total.orders ? "cursor-pointer" : "cursor-default"} flex min-w-0 flex-1 flex-col items-center justify-end gap-px ${hover === i ? "bg-sand/60" : ""}`}
                  aria-label={`${dateText(b.date, group)}: ${detail(b)}`} onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)}>
                  {parts.map(([key, color]) => <span key={key} className={`w-full max-w-10 shrink-0 first:rounded-t ${color}`} style={{ height: `${(b[key][metric] / max) * 100}%` }} />)}
                </button>
              ))}
            </div>
          </Plot>
          {/* A tick under each labelled bar; phones show every other label. */}
          <div className="relative ml-13 h-6 text-[11px] whitespace-nowrap text-muted" aria-hidden="true">
            {marks.map((i, n) => (
              <span key={i} className={`absolute top-0 flex -translate-x-1/2 flex-col items-center ${(marks.length - 1 - n) % 2 ? "max-sm:hidden" : ""}`} style={{ left: `${((i + 0.5) / series.length) * 100}%` }}>
                <span className="h-1.5 border-l border-line" />
                {axisText(series[i].date)}
              </span>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** One line per year over the months, or the days or hours drilled into. The chosen year and the one before are coloured; the rest stay in the background. */
function Years({ rows, metric, period, onPick }: { rows: ReturnType<typeof yearly>; metric: Metric; period?: YearPeriod; onPick: (year: number, slot: number) => void }) {
  const [chosen, setChosen] = useState<number | undefined>(period?.date.getFullYear());
  const [hover, setHover] = useState<number>();
  const [table, setTable] = useState(false);
  if (!rows.length) return <div className="card text-sm text-muted">No sales match.</div>;

  const now = new Date();
  const focus = rows.find((y) => y.year === chosen) ?? rows[rows.length - 1];
  const before = rows.find((y) => y.year === focus.year - 1);
  const ticks = axisTicks(Math.max(...rows.flatMap((y) => y.slots.map((s) => s[metric]))));
  const max = ticks[ticks.length - 1];
  // No point for months still to come, or from before records began.
  const values = (y: (typeof rows)[number]) => y.slots.map((s, i) => (i < y.first || i > y.last ? null : s[metric]));
  const count = Math.max(...rows.map((y) => y.slots.length));
  const slots = Array.from({ length: count }, (_, i) => i);
  const month = MONTHS[period?.date.getMonth() ?? 0];
  const slotName = (i: number) => (!period ? MONTHS[i] : period.level === "day" ? `${month} ${i + 1}` : hourText(i));
  const tick = (i: number) => (!period ? MONTHS[i] : period.level === "day" ? String(i + 1) : hourText(i));
  const marks = new Set(labelled(count, period?.level === "hour" ? 8 : 16));
  const running = (y: (typeof rows)[number], i: number) => y.running && i === y.last;
  const x = (i: number) => ((i + 0.5) / count) * 100;
  const top = (value: number) => 100 - (value / max) * 100;
  const path = (points: (number | null)[], from: number, to: number) =>
    points.map((v, i) => (v === null || i < from || i > to ? "" : `${i === from || points[i - 1] === null ? "M" : "L"}${x(i)} ${top(v)}`)).join(" ");
  const style = (year: number) =>
    year === focus.year ? { stroke: "var(--color-chart)", width: 3 }
    : year === before?.year ? { stroke: "var(--color-compare)", width: 2 }
    : { stroke: "var(--color-muted)", width: 1, opacity: 0.3 };
  // Drawn last so they sit on top.
  const ordered = [...rows].sort((a, b) => Number(a === focus) * 2 + Number(a === before) - Number(b === focus) * 2 - Number(b === before));
  const marked = [before, focus].filter((y) => y !== undefined);

  return (
    <div className="card">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4 text-sm">
          {[focus, before].map((y) => y && <span key={y.year} className="flex items-center gap-2"><span className="h-1 w-5 rounded-full" style={{ background: style(y.year).stroke }} /><b>{y.year}</b></span>)}
          {rows.length > marked.length && <span className="flex items-center gap-2 text-muted"><span className="h-px w-5 bg-muted opacity-50" />Other years</span>}
        </div>
        <button className="btn btn-soft" onClick={() => setTable(!table)}>{table ? "Show chart" : "Show table"}</button>
      </div>

      {table ? (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Year</th>{slots.map((i) => <th key={i}>{slotName(i)}</th>)}</tr></thead>
            <tbody>{rows.map((y) => <tr key={y.year}><td><b>{y.year}</b></td>{slots.map((i) => { const v = values(y)[i] ?? null; return <td key={i}>{v === null ? "–" : short(v)}</td>; })}</tr>)}</tbody>
          </table>
        </div>
      ) : (
        <div className="flex gap-2">
          <div className="relative h-72 w-11 shrink-0 text-right text-[11px] text-muted" aria-hidden="true">
            {ticks.map((t) => <span key={t} className="absolute right-0 translate-y-1/2 leading-none" style={{ bottom: `${(t / max) * 100}%` }}>{short(t)}</span>)}
          </div>
          <div className="min-w-0 flex-1">
            <div className="relative h-72" onMouseLeave={() => setHover(undefined)}>
              {ticks.map((t) => <div key={t} className="absolute inset-x-0 border-t border-line/70" style={{ top: `${top(t)}%` }} />)}
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible" aria-hidden="true">
                {ordered.map((y) => {
                  const points = values(y);
                  const look = style(y.year);
                  const unfinished = y.running ? y.last : points.length;
                  const line = { fill: "none", stroke: look.stroke, strokeWidth: look.width, opacity: look.opacity, vectorEffect: "non-scaling-stroke", strokeLinejoin: "round", strokeLinecap: "round" } as const;
                  return (
                    <g key={y.year}>
                      <path d={path(points, 0, unfinished - 1)} {...line} />
                      {y.running && unfinished > 0 && <path d={path(points, unfinished - 1, unfinished)} {...line} strokeDasharray="4 5" />}
                    </g>
                  );
                })}
              </svg>
              {marked.map((y) => values(y).map((v, i) => v !== null && (
                <span key={`${y.year}-${i}`} className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-paper" style={{ left: `${x(i)}%`, top: `${top(v)}%`, background: style(y.year).stroke }} />
              )))}
              <div className="absolute inset-0 flex">
                {slots.map((i) => (
                  <button key={i} onClick={() => period?.level !== "hour" && (focus.slots[i]?.orders ?? 0) > 0 && onPick(focus.year, i)}
                    className={`min-w-0 flex-1 ${period?.level !== "hour" ? "cursor-pointer" : "cursor-default"} ${hover === i ? "bg-sand/40" : ""}`}
                    onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(undefined)}
                    aria-label={`${slotName(i)}: ${rows.map((y) => { const v = values(y)[i] ?? null; return `${y.year} ${v === null ? "no data" : show(metric, v)}`; }).join(", ")}`} />
                ))}
              </div>
              {hover !== undefined && hover < count && (
                <div className={`pointer-events-none absolute top-2 z-10 min-w-40 rounded-lg border border-line bg-paper p-3 text-xs shadow-lg ${hover < count / 2 ? "-translate-x-0" : "-translate-x-full"}`} style={{ left: `${x(hover)}%` }}>
                  <p className="mb-1 font-bold">{slotName(hover)}</p>
                  {[...rows].reverse().map((y) => {
                    const v = values(y)[hover] ?? null;
                    return v !== null && (
                      <p key={y.year} className={`flex justify-between gap-4 ${y === focus ? "font-extrabold" : "text-muted"}`}>
                        <span>{y.year}{running(y, hover) ? " (so far)" : ""}</span><span>{show(metric, v)}</span>
                      </p>
                    );
                  })}
                </div>
              )}
            </div>
            <div className="mt-2 flex text-center text-xs text-muted">{slots.map((i) => <span key={i} className="flex min-w-0 flex-1 justify-center whitespace-nowrap">{marks.has(i) ? tick(i) : ""}</span>)}</div>
          </div>
        </div>
      )}

      <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6" role="group" aria-label="Choose a year to highlight">
        {rows.map((y, i) => (
          <button key={y.year} aria-pressed={y === focus} onClick={() => setChosen(y.year)}
            className={`rounded-lg border p-3 text-left transition ${y === focus ? "border-mustard bg-mustard/15" : "border-line hover:border-mustard"}`}>
            <span className="block text-xs font-bold text-muted">{y.year}{y.running && " so far"}</span>
            <span className="block text-lg font-extrabold">{show(metric, y.total[metric])}</span>
            <span className="block text-xs text-muted">
              {rows[i - 1]?.year === y.year - 1 && !rows[i - 1].partial ? <><Delta now={y.toDate[metric]} before={rows[i - 1].toDate[metric]} /> {period ? "on the year before" : "to date"}</> : y.partial ? "Partial year" : "No fair comparison"}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

function Products({ rows, onPick }: { rows: { name: string; qty: number; sales: number }[]; onPick: (name: string) => void }) {
  const [by, setBy] = useState<"sales" | "qty">("sales");
  const [all, setAll] = useState(false);
  const sorted = [...rows].sort((a, b) => b[by] - a[by]);
  const max = Math.max(1, ...rows.map((r) => r[by]));
  return (
    <div className="card">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold">{all ? "All products" : "Top 5 products"}</h3>
        <Segmented label="Rank products by" value={by} onChange={setBy} options={[["sales", "By sales"], ["qty", "By pieces"]]} />
      </div>
      {!rows.length && <p className="text-sm text-muted">No sales match.</p>}
      <ol className="space-y-3">
        {sorted.slice(0, all ? undefined : 5).map((r, i) => (
          <li key={r.name} className="text-sm">
            <button type="button" className="block w-full cursor-pointer rounded text-left hover:bg-sand/60" onClick={() => onPick(r.name)}>
              <span className="mb-1 flex justify-between gap-3"><span><b className="mr-2 text-muted">{i + 1}</b>{r.name}</span><span className="text-muted">{r.qty.toLocaleString()} sold · {money(r.sales)}</span></span>
              <span className="block h-2 rounded-full bg-sand"><span className="block h-2 rounded-full bg-chart" style={{ width: `${(r[by] / max) * 100}%` }} /></span>
            </button>
          </li>
        ))}
      </ol>
      {rows.length > 5 && <button className="btn btn-soft mt-4" onClick={() => setAll(!all)}>{all ? "Show top 5" : `Show all ${rows.length}`}</button>}
    </div>
  );
}

/* ---------- Dashboard ---------- */
const greeting = (hour: number) => (hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening");

export function Dashboard() {
  const db = useDb();
  const me = useAccount();
  const { sales, loading, error, load } = useSales();
  const [range, setRange] = useState<Range>("30d");
  const [custom, setCustom] = useState({ from: "", to: "" });
  const [groupChoice, setGroup] = useState<Group | "auto">("auto");
  const [metric, setMetric] = useState<Metric>("sales");
  const [filters, setFilters] = useState<Filters>({});

  /* One entry per drill-down: where the dashboard was before it, and what was clicked. */
  const [trail, setTrail] = useState<{ label: string; dated: boolean; range: Range; custom: { from: string; to: string }; group: Group | "auto"; filters: Filters }[]>([]);

  const today = new Date();
  const oldest = new Date(sales.reduce((min, o) => Math.min(min, Date.parse(o.createdAt)), today.getTime()));
  const [from, to] = rangeDates(range, today, oldest, custom);
  const group = groupChoice === "auto" ? autoGroup(from, to) : groupChoice;
  const data = report(sales, { ...filters, from, to, group });
  const todays = report(sales, { from: today, to: today, group: "day" }).current;
  /* The years chart follows the dates only once something has been drilled into by date. */
  const period = trail.some((step) => step.dated) ? yearPeriod(from, to) : undefined;
  const years = yearly(sales, filters, today, period);
  const categories = [...new Set([...db.products.map((p) => p.category), ...sales.flatMap((o) => o.lines.map((l) => l.category))])].sort();
  const low = db.stock.filter((s) => s.qty <= s.reorderLevel);
  const waiting = kitchenQueue(db.orders).length;
  const filtered = Object.values(filters).some((v) => v !== undefined);
  const entries = (record: Record<string, number>, label: (key: string) => string = (k) => k) =>
    Object.entries(record).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([key, value]) => ({ key, label: label(key), value }));

  const drill = (label: string, next: { dates?: [Date, Date]; filters?: Filters }) => {
    const merged = { ...filters, ...next.filters };
    const dates = next.dates && { from: isoDay(next.dates[0]), to: isoDay(next.dates[1]) };
    const sameDates = !dates || (dates.from === isoDay(from) && dates.to === isoDay(to));
    if (sameDates && JSON.stringify(merged) === JSON.stringify(filters)) return;
    setTrail([...trail, { label, dated: !sameDates, range, custom, group: groupChoice, filters }]);
    setFilters(merged);
    if (dates) {
      setRange("custom");
      setCustom(dates);
      setGroup("auto");
    }
  };
  const rollUp = () => {
    const last = trail[trail.length - 1];
    setRange(last.range);
    setCustom(last.custom);
    setGroup(last.group);
    setFilters(last.filters);
    setTrail(trail.slice(0, -1));
  };
  const others = (Object.keys(METRICS) as Metric[]).filter((m) => m !== metric);

  return (
    <div className="space-y-8">
      <PageHead eyebrow="Overview" title={`${greeting(today.getHours())}, ${me?.name.split(" ")[0] ?? ""}`} text="Sales count paid orders only." />

      <div className="!mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat icon="wallet" label="Today's sales" value={money(todays.sales)} note={todays.orders ? `${money(Math.round(todays.average))} average order` : "No sales yet today"} />
        <Stat icon="chart" label="Paid orders today" value={String(todays.orders)} note={`${todays.items} ${todays.items === 1 ? "item" : "items"} sold`} />
        <Stat icon="bag" label="In the kitchen" value={String(waiting)} note={waiting ? "Orders not ready yet" : "Nothing waiting"} />
        <Stat icon="box" label="Low stock items" value={String(low.length)} note={low.length ? "At or below reorder level" : "Everything is stocked"} />
      </div>

      <div className="!mt-4 space-y-4">
        <div className="card space-y-3 !p-4">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Time range">
            {RANGES.map(([key, label]) => <button key={key} className={`chip ${range === key ? "chip-on" : ""}`} aria-pressed={range === key} onClick={() => setRange(key)}>{label}</button>)}
          </div>
          <div className="flex flex-wrap items-end gap-3">
            {range === "custom" && (["from", "to"] as const).map((key) => (
              <label key={key} className="min-w-36 flex-1 text-xs font-bold text-muted capitalize">
                {key}
                <input type="date" className="input mt-1 !min-h-10 text-ink" min={isoDay(oldest)} max={isoDay(today)} value={custom[key] || isoDay(key === "from" ? from : to)} onChange={(e) => setCustom({ ...custom, [key]: e.target.value })} />
              </label>
            ))}
            <Pick label="Channel" value={filters.channel ?? ""} onChange={(v) => setFilters({ ...filters, channel: (v || undefined) as Filters["channel"] })} options={[["", "All channels"], ["walk_in", "Walk-in"], ["online", "Online pickup"]]} />
            <Pick label="Payment" value={filters.method ?? ""} onChange={(v) => setFilters({ ...filters, method: (v || undefined) as PayMethod | undefined })} options={[["", "All payments"], ...Object.entries(METHOD_LABEL)]} />
            <Pick label="Category" value={filters.category ?? ""} onChange={(v) => setFilters({ ...filters, category: v || undefined })} options={[["", "All categories"], ...categories.map((c): [string, string] => [c, c])]} />
            <Pick label="Group by" value={groupChoice} onChange={(v) => setGroup(v as Group | "auto")} options={GROUPS} />
            {filtered && <button className="btn btn-ghost" onClick={() => setFilters({})}>Clear filters</button>}
          </div>
        </div>

        <ErrorNote message={error} />
        {error && <button className="btn btn-soft" onClick={load}>Try again</button>}

        {/* The focal point: one large figure and its trend. */}
        <section className="card !border-t-4 !border-t-mustard !p-6">
          <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="eyebrow">{METRICS[metric]} · {dateText(from, "day")} to {dateText(to, "day")}</p>
              <p className="mt-1 text-5xl font-extrabold tracking-tight sm:text-6xl">{show(metric, data.current[metric])}</p>
              <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
                <Delta now={data.current[metric]} before={data.comparable ? data.previous[metric] : 0} />
                {data.comparable && data.previous[metric] > 0 && <>against {show(metric, data.previous[metric])} in the period before</>}
                {loading && <span role="status">Loading older sales…</span>}
              </p>
            </div>
            <div className="flex flex-col items-end gap-3">
              <Segmented label="Measure" value={metric} onChange={setMetric} options={Object.entries(METRICS) as [Metric, string][]} />
              <dl className="flex gap-6 text-right">
                {others.map((m) => <div key={m}><dt className="text-xs text-muted">{METRICS[m]}</dt><dd className="text-xl font-extrabold">{show(m, data.current[m])}</dd></div>)}
                <div><dt className="text-xs text-muted">Items sold</dt><dd className="text-xl font-extrabold">{data.current.items.toLocaleString()}</dd></div>
              </dl>
            </div>
          </div>
          <p className="mb-3 text-xs text-muted">Click any bar to drill down.</p>
          <Trend series={data.series} group={group} metric={metric} onPick={(date) => drill(dateText(date, group), { dates: drillPeriod(date, group, from, to) })} />
        </section>
      </div>

      <Section title="Trend over the years" text={`${METRICS[metric]} ${!period ? "by month" : period.level === "day" ? `by day in ${MONTHS[period.date.getMonth()]}` : `by hour on ${MONTHS[period.date.getMonth()]} ${period.date.getDate()}`}, one line per year. Click a point to drill down; pick a year below to compare it with the one before.`}>
        <Years key={period ? `${period.level}${isoDay(period.date)}` : "months"} rows={years} metric={metric} period={period}
          onPick={(year, slot) => {
            const date = period ? new Date(year, period.date.getMonth(), slot + 1) : new Date(year, slot, 1);
            const level: Group = period ? "day" : "month";
            drill(dateText(date, level), { dates: drillPeriod(date, level, oldest, today) });
          }} />
      </Section>

      <Section title="What sells" text="For the time range and filters above.">
        <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
          <Products rows={data.products} onPick={(product) => drill(product, { filters: { product } })} />
          <Bars title="Sales by category" rows={entries(data.byCategory)} onPick={(category) => drill(category, { filters: { category } })} />
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <Bars title="Walk-in vs online" rows={entries(data.byChannel, (k) => CHANNEL_LABEL[k])} onPick={(k, label) => drill(label, { filters: { channel: k as Filters["channel"] } })} />
          <Bars title="Payment methods" rows={entries(data.byMethod, (k) => METHOD_LABEL[k as PayMethod])} onPick={(k, label) => drill(label, { filters: { method: k as PayMethod } })} />
        </div>
      </Section>

      <Section title="When customers buy" text="Plan staff and prep around the peaks.">
        <div className="grid gap-4 lg:grid-cols-2">
          <Columns title="Time of day" note="orders" labels={Array.from({ length: 13 }, (_, i) => `${((i + 9) % 12) + 1} ${i + 10 < 12 ? "AM" : "PM"}`)} values={Array.from({ length: 13 }, (_, i) => (i === 0 ? data.byHour.slice(0, 11) : i === 12 ? data.byHour.slice(22) : [data.byHour[i + 10]]).reduce((a, b) => a + b, 0))}
            onPick={(i) => drill(hourText(i + 10), { filters: { hours: i === 0 ? [0, 10] : i === 12 ? [22, 23] : [i + 10, i + 10] } })} />
          <Columns title="Day of the week" note="orders" labels={WEEKDAYS} values={data.byWeekday} onPick={(weekday) => drill(`${new Date(2026, 0, 5 + weekday).toLocaleDateString("en-PH", { weekday: "long" })}s`, { filters: { weekday } })} />
        </div>
      </Section>

      <Section title="Day-to-day" text="Stock to reorder and the latest orders.">
        <div className="grid gap-4 xl:grid-cols-[1fr_2fr]">
          <div className="card">
            <h3 className="mb-3 font-bold">Low stock</h3>
            {!low.length && <p className="text-sm text-muted">Everything is stocked.</p>}
            <ul className="divide-y divide-line text-sm">
              {low.slice(0, 5).map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-3 py-2.5">
                  <span><b className="block">{s.name}</b><span className="text-xs text-muted">Reorder at {s.reorderLevel} {s.unit}</span></span>
                  <span className="badge badge-bad">{s.qty.toLocaleString()} {s.unit} left</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="card table-wrap">
            <h3 className="mb-3 font-bold">Recent orders</h3>
            <table className="table">
              <thead><tr><th>Order</th><th>Time</th><th>Customer</th><th>Total</th><th>Payment</th><th>Status</th></tr></thead>
              <tbody>
                {db.orders.slice(0, 8).map((o) => (
                  <tr key={o.id}><td><b>{o.number}</b></td><td>{when(o.createdAt)}</td><td>{o.customerName}</td><td>{money(o.total)}</td><td>{paymentText(o)}</td><td><StatusBadge status={o.status} /></td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </Section>

      {trail.length > 0 && (
        <nav aria-label="Drill-down" className="sticky bottom-3 z-20 flex items-center gap-3 rounded-lg border border-mustard bg-paper p-2 shadow-lg">
          <button type="button" className="btn btn-primary shrink-0" onClick={rollUp}>← Back</button>
          <p className="min-w-0 truncate text-sm text-muted">All › <b className="text-ink">{trail.map((t) => t.label).join(" › ")}</b></p>
        </nav>
      )}
    </div>
  );
}

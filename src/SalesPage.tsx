import { CSSProperties, useMemo, useState } from "react";

/* =====================================================================
   SALES PAGE: an OLAP "data cube" explorer
   ---------------------------------------------------------------------
   Fact table  : one row = the sales of ONE product, on ONE day, through
                 ONE channel / order type / payment method.
   Measures    : Sales (₱), Units sold, Orders  (the numbers we add up)
   Dimensions  : Time     Year > Quarter > Month > Day
                 Product  Category > Item
                 Channel  Channel > Order type
                 Payment  Cash / GCash / Card
   The five OLAP operations (the admin picks ONE from a dropdown; Pivot opens first):
     SLICE      fix ONE dimension to ONE value
     DICE       pick SEVERAL values on SEVERAL dimensions
     DRILL-DOWN go from a summary to more detail (Year -> Quarter -> ...)
     ROLL-UP    go from detail back to a summary (Day -> Month -> ...)
     PIVOT      rotate the table: swap rows and columns
   The data is sample data made by a small program (not a database yet).
   ===================================================================== */

type Measure = "sales" | "units" | "orders";
type Attr =
  | "Year"
  | "Quarter"
  | "Month"
  | "Day"
  | "Category"
  | "Item"
  | "Channel"
  | "Order type"
  | "Payment";
type Hierarchy = "Time" | "Product" | "Channel";
type DiceDim = "Year" | "Quarter" | "Category" | "Channel" | "Payment";

type Row = {
  year: number;
  quarter: string;
  month: number; // 0 = Jan
  day: number;
  category: string;
  item: string;
  channel: string;
  orderType: string;
  payment: string;
  units: number;
  orders: number;
  sales: number;
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const PRODUCTS = [
  { item: "Mood Booster Burger", category: "Burgers", price: 189, base: 38 },
  { item: "Classic Cheeseburger", category: "Burgers", price: 139, base: 26 },
  { item: "Crispy Chicken Rice", category: "Rice Meals", price: 159, base: 32 },
  { item: "Chicken Teriyaki Bowl", category: "Rice Meals", price: 169, base: 20 },
  { item: "Sunshine Club Sandwich", category: "Sandwiches", price: 149, base: 29 },
  { item: "Grilled Cheese Melt", category: "Sandwiches", price: 119, base: 14 },
  { item: "Fresh Orange Fizz", category: "Drinks", price: 79, base: 27 },
  { item: "Mango Citrus Cooler", category: "Drinks", price: 89, base: 16 },
  { item: "Classic Milk Tea", category: "Drinks", price: 89, base: 23 },
  { item: "Brown Sugar Milk Tea", category: "Drinks", price: 109, base: 28 },
  { item: "Iced Caramel Macchiato", category: "Drinks", price: 129, base: 15 },
  { item: "Iced Americano", category: "Drinks", price: 89, base: 17 },
  { item: "Coke Float", category: "Drinks", price: 79, base: 22 },
  { item: "Lemon Iced Tea", category: "Drinks", price: 69, base: 19 },
  { item: "Strawberry Milkshake", category: "Drinks", price: 119, base: 14 },
  { item: "Mocha Frappe", category: "Drinks", price: 129, base: 12 },
];

const HIERARCHIES: Record<Hierarchy, Attr[]> = {
  Time: ["Year", "Quarter", "Month", "Day"],
  Product: ["Category", "Item"],
  Channel: ["Channel", "Order type"],
};

const DICE_DIMS: DiceDim[] = ["Year", "Quarter", "Category", "Channel", "Payment"];
const MEMBERS: Record<DiceDim, string[]> = {
  Year: ["2025", "2026"],
  Quarter: ["Q1", "Q2", "Q3", "Q4"],
  Category: ["Burgers", "Rice Meals", "Sandwiches", "Drinks"],
  Channel: ["Walk-in", "Online"],
  Payment: ["Cash", "GCash", "Card"],
};

const PIVOT_ATTRS: Attr[] = [
  "Year",
  "Quarter",
  "Month",
  "Category",
  "Item",
  "Channel",
  "Order type",
  "Payment",
];

const MEASURES: { id: Measure; label: string }[] = [
  { id: "sales", label: "Sales (₱)" },
  { id: "units", label: "Units sold" },
  { id: "orders", label: "Orders" },
];

/* ---------- 1. Build the sample fact table (same numbers every time) ---------- */

function makeRandom(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Split a whole number into parts that follow the given shares and still add up exactly.
function split(total: number, shares: number[]): number[] {
  const parts: number[] = [];
  let used = 0;
  let cumulative = 0;
  for (const share of shares) {
    cumulative += share;
    const upTo = Math.round(total * cumulative);
    parts.push(upTo - used);
    used = upTo;
  }
  return parts;
}

function buildFacts(): Row[] {
  const random = makeRandom(20251);
  const rows: Row[] = [];
  const end = new Date(2026, 10, 22);
  for (let date = new Date(2025, 0, 1); date <= end; date.setDate(date.getDate() + 1)) {
    const year = date.getFullYear();
    const month = date.getMonth();
    const weekday = date.getDay();
    const monthIndex = (year - 2025) * 12 + month;
    const weekend = weekday === 0 || weekday === 6 ? 1.28 : weekday === 5 ? 1.12 : 1;
    const growth = 1 + monthIndex * 0.03; // the business grows over time
    const onlineShare = Math.min(0.42, 0.14 + monthIndex * 0.012); // more online orders over time
    for (const product of PRODUCTS) {
      const hotDrinks = product.category === "Drinks" && month >= 2 && month <= 4;
      const season = hotDrinks ? 1.3 : month === 11 ? 1.12 : 1;
      const units = Math.round(
        product.base * weekend * growth * season * (0.82 + random() * 0.36),
      );
      const online = Math.min(units, Math.round(units * onlineShare * (0.9 + random() * 0.2)));
      const walkIn = units - online;
      const groups: [string, number, [string, number][], [string, number][]][] = [
        [
          "Walk-in",
          walkIn,
          [
            ["Dine-in", 0.55],
            ["Takeout", 0.45],
          ],
          [
            ["Cash", 0.58],
            ["GCash", 0.32],
            ["Card", 0.1],
          ],
        ],
        [
          "Online",
          online,
          [
            ["Pickup", 0.4],
            ["Delivery", 0.6],
          ],
          [
            ["GCash", 0.68],
            ["Cash", 0.32],
          ],
        ],
      ];
      for (const [channel, channelUnits, orderTypes, payments] of groups) {
        const byType = split(
          channelUnits,
          orderTypes.map(([, share]) => share),
        );
        orderTypes.forEach(([orderType], typeIndex) => {
          const byPayment = split(
            byType[typeIndex],
            payments.map(([, share]) => share),
          );
          payments.forEach(([payment], paymentIndex) => {
            const count = byPayment[paymentIndex];
            if (count <= 0) return;
            rows.push({
              year,
              quarter: `Q${Math.floor(month / 3) + 1}`,
              month,
              day: date.getDate(),
              category: product.category,
              item: product.item,
              channel,
              orderType,
              payment,
              units: count,
              orders: Math.max(1, Math.round(count / 1.6)),
              sales: count * product.price,
            });
          });
        });
      }
    }
  }
  return rows;
}

let factCache: Row[] | null = null;
function getFacts(): Row[] {
  if (!factCache) factCache = buildFacts();
  return factCache;
}

/* ---------- 2. Small helpers ---------- */

function attrValue(row: Row, attr: Attr): string {
  switch (attr) {
    case "Year":
      return String(row.year);
    case "Quarter":
      return row.quarter;
    case "Month":
      return MONTHS[row.month];
    case "Day":
      return String(row.day);
    case "Category":
      return row.category;
    case "Item":
      return row.item;
    case "Channel":
      return row.channel;
    case "Order type":
      return row.orderType;
    default:
      return row.payment;
  }
}

const isNatural = (attr: Attr) =>
  attr === "Year" || attr === "Quarter" || attr === "Month" || attr === "Day";
const naturalValue = (attr: Attr, key: string) =>
  attr === "Month" ? MONTHS.indexOf(key) : attr === "Quarter" ? Number(key.slice(1)) : Number(key);

function aggregate(rows: Row[], attr: Attr, measure: Measure) {
  const totals = new Map<string, number>();
  for (const row of rows) {
    const key = attrValue(row, attr);
    totals.set(key, (totals.get(key) ?? 0) + row[measure]);
  }
  const list = [...totals.entries()].map(([label, value]) => ({ label, value }));
  list.sort(
    isNatural(attr)
      ? (a, b) => naturalValue(attr, a.label) - naturalValue(attr, b.label)
      : (a, b) => b.value - a.value,
  );
  return list;
}

const fmt = (measure: Measure, value: number) =>
  measure === "sales"
    ? `₱${Math.round(value).toLocaleString()}`
    : Math.round(value).toLocaleString();

function compact(measure: Measure, value: number) {
  const prefix = measure === "sales" ? "₱" : "";
  if (value >= 1000000) return `${prefix}${(value / 1000000).toFixed(2)}M`;
  if (value >= 10000) return `${prefix}${Math.round(value / 1000)}K`;
  if (value >= 1000) return `${prefix}${(value / 1000).toFixed(1)}K`;
  return `${prefix}${Math.round(value)}`;
}

const fullDice = (): Record<DiceDim, string[]> => ({
  Year: [...MEMBERS.Year],
  Quarter: [...MEMBERS.Quarter],
  Category: [...MEMBERS.Category],
  Channel: [...MEMBERS.Channel],
  Payment: [...MEMBERS.Payment],
});
const emptyPaths = (): Record<Hierarchy, string[]> => ({ Time: [], Product: [], Channel: [] });

/* ---------- 3. Pivot table (used by Pivot, Slice and Dice) ---------- */

function buildPivot(rows: Row[], rowAttr: Attr, colAttr: Attr, measure: Measure) {
  const cells = new Map<string, number>();
  const rowTotals = new Map<string, number>();
  const colTotals = new Map<string, number>();
  let max = 0;
  let total = 0;
  for (const row of rows) {
    const r = attrValue(row, rowAttr);
    const c = attrValue(row, colAttr);
    const value = row[measure];
    const key = `${r}|${c}`;
    const next = (cells.get(key) ?? 0) + value;
    cells.set(key, next);
    if (next > max) max = next;
    rowTotals.set(r, (rowTotals.get(r) ?? 0) + value);
    colTotals.set(c, (colTotals.get(c) ?? 0) + value);
    total += value;
  }
  const order = (attr: Attr, totalsMap: Map<string, number>) =>
    [...totalsMap.keys()].sort(
      isNatural(attr)
        ? (a, b) => naturalValue(attr, a) - naturalValue(attr, b)
        : (a, b) => (totalsMap.get(b) ?? 0) - (totalsMap.get(a) ?? 0),
    );
  return {
    cells,
    rowTotals,
    colTotals,
    max,
    total,
    rowKeys: order(rowAttr, rowTotals),
    colKeys: order(colAttr, colTotals),
  };
}

function PivotTable({
  rows,
  rowAttr,
  colAttr,
  measure,
}: {
  rows: Row[];
  rowAttr: Attr;
  colAttr: Attr;
  measure: Measure;
}) {
  const pivot = useMemo(
    () => buildPivot(rows, rowAttr, colAttr, measure),
    [rows, rowAttr, colAttr, measure],
  );
  if (pivot.rowKeys.length === 0) return <p className="olap-empty">No sales match this selection.</p>;
  return (
    <div className="sp-table-scroll olap-table">
      <table className="sp-table olap-pivot">
        <thead>
          <tr>
            <th>
              {rowAttr} ╲ {colAttr}
            </th>
            {pivot.colKeys.map((col) => (
              <th key={col}>{col}</th>
            ))}
            <th>Total</th>
          </tr>
        </thead>
        <tbody>
          {pivot.rowKeys.map((row) => (
            <tr key={row}>
              <td>
                <b>{row}</b>
              </td>
              {pivot.colKeys.map((col) => {
                const value = pivot.cells.get(`${row}|${col}`) ?? 0;
                const strength = pivot.max ? value / pivot.max : 0;
                return (
                  <td
                    key={col}
                    style={{
                      background: value ? `rgba(224, 165, 38, ${0.08 + strength * 0.5})` : undefined,
                    }}
                  >
                    {value ? fmt(measure, value) : "–"}
                  </td>
                );
              })}
              <td>
                <b>{fmt(measure, pivot.rowTotals.get(row) ?? 0)}</b>
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td>
              <b>Total</b>
            </td>
            {pivot.colKeys.map((col) => (
              <td key={col}>
                <b>{fmt(measure, pivot.colTotals.get(col) ?? 0)}</b>
              </td>
            ))}
            <td>
              <b>{fmt(measure, pivot.total)}</b>
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

// One line that says what is being shown and how big it is compared with all sales.
function ResultLine({
  label,
  rows,
  measure,
  overall,
}: {
  label: string;
  rows: Row[];
  measure: Measure;
  overall: number;
}) {
  const value = rows.reduce((sum, row) => sum + row[measure], 0);
  const share = overall ? (value / overall) * 100 : 0;
  return (
    <p className="olap-result-line">
      <b>{label}</b>
      <span>
        {fmt(measure, value)} · {share.toFixed(1)}% of all sales
      </span>
    </p>
  );
}

/* ---------- 4. The five operations (only one is shown at a time) ---------- */

type ViewProps = { facts: Row[]; measure: Measure; overall: number };

// PIVOT: swap rows and columns.
function PivotView({ facts, measure }: ViewProps) {
  const [rowAttr, setRowAttr] = useState<Attr>("Category");
  const [colAttr, setColAttr] = useState<Attr>("Quarter");
  const changeRow = (next: Attr) => {
    if (next === colAttr) setColAttr(rowAttr);
    setRowAttr(next);
  };
  const changeCol = (next: Attr) => {
    if (next === rowAttr) setRowAttr(colAttr);
    setColAttr(next);
  };
  return (
    <>
      <div className="olap-controls">
        <label>
          <span>Rows</span>
          <select value={rowAttr} onChange={(e) => changeRow(e.target.value as Attr)}>
            {PIVOT_ATTRS.map((attr) => (
              <option key={attr}>{attr}</option>
            ))}
          </select>
        </label>
        <button
          className="sp-primary"
          title="Swap rows and columns"
          onClick={() => {
            setRowAttr(colAttr);
            setColAttr(rowAttr);
          }}
        >
          ⇄ Pivot
        </button>
        <label>
          <span>Columns</span>
          <select value={colAttr} onChange={(e) => changeCol(e.target.value as Attr)}>
            {PIVOT_ATTRS.map((attr) => (
              <option key={attr}>{attr}</option>
            ))}
          </select>
        </label>
      </div>
      <PivotTable rows={facts} rowAttr={rowAttr} colAttr={colAttr} measure={measure} />
    </>
  );
}

// SLICE: fix ONE dimension to ONE value.
function SliceView({ facts, measure, overall }: ViewProps) {
  const [dim, setDim] = useState<DiceDim>("Channel");
  const [value, setValue] = useState("Online");
  const rows = useMemo(() => facts.filter((row) => attrValue(row, dim) === value), [facts, dim, value]);
  const rowAttr: Attr = dim === "Category" ? "Channel" : "Category";
  const colAttr: Attr = dim === "Quarter" ? "Year" : "Quarter";
  return (
    <>
      <div className="olap-controls">
        <label>
          <span>Fix this dimension</span>
          <select
            value={dim}
            onChange={(e) => {
              const next = e.target.value as DiceDim;
              setDim(next);
              setValue(MEMBERS[next][0]);
            }}
          >
            {DICE_DIMS.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        <label>
          <span>To this value</span>
          <select value={value} onChange={(e) => setValue(e.target.value)}>
            {MEMBERS[dim].map((member) => (
              <option key={member}>{member}</option>
            ))}
          </select>
        </label>
      </div>
      <ResultLine label={`Slice: ${dim} = ${value}`} rows={rows} measure={measure} overall={overall} />
      <p className="olap-note">
        {dim} is fixed, so it is no longer a row or a column. The table shows {rowAttr} by {colAttr}{" "}
        for this slice only.
      </p>
      <PivotTable rows={rows} rowAttr={rowAttr} colAttr={colAttr} measure={measure} />
    </>
  );
}

// DICE: pick SEVERAL values on SEVERAL dimensions.
function DiceView({ facts, measure, overall }: ViewProps) {
  const [dice, setDice] = useState<Record<DiceDim, string[]>>(fullDice);
  const rows = useMemo(
    () => facts.filter((row) => DICE_DIMS.every((dim) => dice[dim].includes(attrValue(row, dim)))),
    [facts, dice],
  );
  const text = DICE_DIMS.filter((dim) => dice[dim].length < MEMBERS[dim].length)
    .map((dim) => `${dim} ∈ {${dice[dim].join(", ")}}`)
    .join(" AND ");
  const toggle = (dim: DiceDim, member: string) => {
    const selected = dice[dim];
    if (selected.includes(member)) {
      if (selected.length === 1) return; // keep at least one value
      setDice({ ...dice, [dim]: selected.filter((item) => item !== member) });
    } else {
      setDice({
        ...dice,
        [dim]: MEMBERS[dim].filter((item) => item === member || selected.includes(item)),
      });
    }
  };
  return (
    <>
      <div className="olap-dice">
        {DICE_DIMS.map((dim) => (
          <div key={dim}>
            <b>{dim}</b>
            <div>
              {MEMBERS[dim].map((member) => (
                <button
                  key={member}
                  aria-pressed={dice[dim].includes(member)}
                  className={dice[dim].includes(member) ? "on" : ""}
                  onClick={() => toggle(dim, member)}
                >
                  {member}
                </button>
              ))}
            </div>
          </div>
        ))}
        <div className="olap-dice-actions">
          <button
            className="olap-link"
            onClick={() =>
              setDice({
                ...fullDice(),
                Year: ["2026"],
                Quarter: ["Q3", "Q4"],
                Category: ["Burgers", "Drinks"],
              })
            }
          >
            Try an example
          </button>
          <button className="olap-link" onClick={() => setDice(fullDice())}>
            Select all again
          </button>
        </div>
      </div>
      <ResultLine
        label={text ? `Dice: ${text}` : "No dice yet: every value is selected"}
        rows={rows}
        measure={measure}
        overall={overall}
      />
      <p className="olap-note">Click values above to switch them on or off. The table shows Category by Quarter.</p>
      <PivotTable rows={rows} rowAttr="Category" colAttr="Quarter" measure={measure} />
    </>
  );
}

// DRILL-DOWN (start at the top, go to more detail) and
// ROLL-UP (start at the detail, go back up to a summary).
const ROLL_START: Record<Hierarchy, string[]> = {
  Time: ["2026", "Q4", "Nov"],
  Product: ["Drinks"],
  Channel: ["Online"],
};

function DrillRollView({
  facts,
  measure,
  mode,
}: {
  facts: Row[];
  measure: Measure;
  mode: "drill" | "roll";
}) {
  const startPaths = (): Record<Hierarchy, string[]> =>
    mode === "roll"
      ? { Time: [...ROLL_START.Time], Product: [...ROLL_START.Product], Channel: [...ROLL_START.Channel] }
      : emptyPaths();
  const [hierarchy, setHierarchy] = useState<Hierarchy>("Time");
  const [paths, setPaths] = useState<Record<Hierarchy, string[]>>(startPaths);
  const levels = HIERARCHIES[hierarchy];
  const path = paths[hierarchy];
  const level = levels[path.length];
  const canDrill = mode === "drill" && path.length < levels.length - 1;
  const bars = useMemo(() => {
    const inside = facts.filter((row) => path.every((p, i) => attrValue(row, levels[i]) === p));
    return aggregate(inside, level, measure);
  }, [facts, hierarchy, path, level, measure]);
  const barsTotal = bars.reduce((sum, bar) => sum + bar.value, 0);
  const barsMax = Math.max(...bars.map((bar) => bar.value), 1);
  const measureLabel = MEASURES.find((item) => item.id === measure)?.label ?? "";
  const setPath = (next: string[]) => setPaths({ ...paths, [hierarchy]: next });
  const drillDown = (label: string) => canDrill && setPath([...path, label]);
  const atStart = mode === "roll" ? path.join("|") === ROLL_START[hierarchy].join("|") : path.length === 0;

  return (
    <>
      <div className="olap-controls">
        <div className="olap-tabs" role="tablist" aria-label="What to explore">
          {(Object.keys(HIERARCHIES) as Hierarchy[]).map((name) => (
            <button
              key={name}
              role="tab"
              aria-selected={hierarchy === name}
              className={hierarchy === name ? "on" : ""}
              onClick={() => setHierarchy(name)}
            >
              {name}
            </button>
          ))}
        </div>
        {mode === "roll" && (
          <button className="sp-primary" disabled={path.length === 0} onClick={() => setPath(path.slice(0, -1))}>
            ▲ Roll up
          </button>
        )}
        <button
          className="sp-secondary"
          disabled={atStart}
          onClick={() => setPath(mode === "roll" ? [...ROLL_START[hierarchy]] : [])}
        >
          ↺ Start over
        </button>
      </div>

      <div className="olap-levels" aria-label="Levels">
        {levels.map((name, index) => (
          <span key={name} className={index === path.length ? "on" : ""}>
            {name}
          </span>
        ))}
      </div>
      <p className="olap-note">
        <b>All sales{path.map((part) => ` › ${part}`).join("")}</b> · {measureLabel} by {level}.{" "}
        {mode === "drill"
          ? canDrill
            ? "Click a bar, or “Drill down”, to see more detail."
            : "You reached the lowest level."
          : path.length > 0
            ? `Click “Roll up” to add the ${level.toLowerCase()} numbers into a ${levels[path.length - 1].toLowerCase()} summary.`
            : "You reached the highest level: everything is summarized."}
      </p>

      {bars.length === 0 ? (
        <p className="olap-empty">No sales found.</p>
      ) : (
        <>
          <div
            className="olap-bars"
            style={{ "--bar-min": bars.length > 12 ? "24px" : "58px" } as CSSProperties}
          >
            {bars.map((bar) => (
              <button
                key={bar.label}
                className="olap-bar"
                disabled={!canDrill}
                onClick={() => drillDown(bar.label)}
                title={`${bar.label}: ${fmt(measure, bar.value)}`}
              >
                <div className="olap-bar-track">
                  <em>{compact(measure, bar.value)}</em>
                  <i style={{ height: `${Math.max(2, (bar.value / barsMax) * 100)}%` }} />
                </div>
                <small>{bar.label}</small>
              </button>
            ))}
          </div>
          <div className="sp-table-scroll olap-table">
            <table className="sp-table">
              <thead>
                <tr>
                  <th>{level}</th>
                  <th>{measureLabel}</th>
                  <th>Share</th>
                  {mode === "drill" && <th />}
                </tr>
              </thead>
              <tbody>
                {bars.map((bar) => (
                  <tr key={bar.label}>
                    <td>
                      <b>{bar.label}</b>
                    </td>
                    <td>{fmt(measure, bar.value)}</td>
                    <td>{barsTotal ? ((bar.value / barsTotal) * 100).toFixed(1) : "0.0"}%</td>
                    {mode === "drill" && (
                      <td>
                        {canDrill ? (
                          <button className="sp-table-action" onClick={() => drillDown(bar.label)}>
                            Drill down ▼
                          </button>
                        ) : (
                          <small>Lowest level</small>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}

/* ---------- 5. The page ---------- */

type Operation = "Slice" | "Dice" | "Drill-Down" | "Roll-Up" | "Pivot";
const OPERATIONS: Operation[] = ["Slice", "Dice", "Drill-Down", "Roll-Up", "Pivot"];
const EXPLAIN: Record<Operation, string> = {
  Slice: "Fix ONE thing to ONE value, like Channel = Online, and look only at that slice of the sales.",
  Dice: "Pick SEVERAL values on SEVERAL things at once, like 2026 + Q3 + Burgers, to get a smaller block of sales.",
  "Drill-Down": "Start with a summary and go into more detail: Year → Quarter → Month → Day.",
  "Roll-Up": "Start with the detail and go back up to a summary: Day → Month → Quarter → Year.",
  Pivot: "Rotate the table: swap the rows and columns to see the same numbers from another angle.",
};

export default function SalesPage() {
  const facts = useMemo(getFacts, []);
  const [measure, setMeasure] = useState<Measure>("sales");
  const [operation, setOperation] = useState<Operation>("Pivot");

  // The cards at the top always show the overall totals of ALL sales.
  const totals = useMemo(() => {
    let sales = 0;
    let units = 0;
    let orders = 0;
    for (const row of facts) {
      sales += row.sales;
      units += row.units;
      orders += row.orders;
    }
    return { sales, units, orders };
  }, [facts]);

  return (
    <>
      <div className="sp-page-title">
        <div>
          <span>OLAP ANALYSIS</span>
          <h1>Sales</h1>
          <p>Explore sales as a data cube. Choose one OLAP operation at a time.</p>
        </div>
        <div className="olap-measure" role="radiogroup" aria-label="Measure">
          {MEASURES.map((item) => (
            <button
              key={item.id}
              role="radio"
              aria-checked={measure === item.id}
              className={measure === item.id ? "on" : ""}
              onClick={() => setMeasure(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="sp-stats">
        <article className="sp-stat sales">
          <div>
            <span>Total Sales</span>
            <b>{fmt("sales", totals.sales)}</b>
            <small>overall, all dates</small>
          </div>
          <i>₱</i>
        </article>
        <article className="sp-stat orders">
          <div>
            <span>Units Sold</span>
            <b>{fmt("units", totals.units)}</b>
            <small>items sold</small>
          </div>
          <i>↗</i>
        </article>
        <article className="sp-stat orders">
          <div>
            <span>Orders</span>
            <b>{fmt("orders", totals.orders)}</b>
            <small>customer orders</small>
          </div>
          <i>#</i>
        </article>
        <article className="sp-stat sales">
          <div>
            <span>Average Order</span>
            <b>{totals.orders ? `₱${(totals.sales / totals.orders).toFixed(2)}` : "₱0.00"}</b>
            <small>sales ÷ orders</small>
          </div>
          <i>Ø</i>
        </article>
      </div>

      <section className="sp-card olap-card">
        <div className="olap-toolbar">
          <label className="olap-select">
            <span>OLAP operation</span>
            <select value={operation} onChange={(e) => setOperation(e.target.value as Operation)}>
              {OPERATIONS.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
          <p className="olap-explain">
            <b>{operation}:</b> {EXPLAIN[operation]}
          </p>
        </div>

        <div className="olap-panel">
          {operation === "Slice" && (
            <SliceView key="slice" facts={facts} measure={measure} overall={totals[measure]} />
          )}
          {operation === "Dice" && (
            <DiceView key="dice" facts={facts} measure={measure} overall={totals[measure]} />
          )}
          {operation === "Drill-Down" && (
            <DrillRollView key="drill" facts={facts} measure={measure} mode="drill" />
          )}
          {operation === "Roll-Up" && (
            <DrillRollView key="roll" facts={facts} measure={measure} mode="roll" />
          )}
          {operation === "Pivot" && (
            <PivotView key="pivot" facts={facts} measure={measure} overall={totals[measure]} />
          )}
        </div>
      </section>

      <details className="sp-card olap-card olap-about">
        <summary>About this cube</summary>
        <dl>
          <div>
            <dt>Fact table</dt>
            <dd>
              Sales: {facts.length.toLocaleString()} rows (one row = one product, on one day, through
              one channel, order type, and payment method), Jan 2025 – Nov 22, 2026.
            </dd>
          </div>
          <div>
            <dt>Measures</dt>
            <dd>Sales (₱), Units sold, Orders. These are the numbers that get added up.</dd>
          </div>
          <div>
            <dt>Dimensions and hierarchies</dt>
            <dd>
              Time: Year › Quarter › Month › Day · Product: Category › Item · Channel: Channel ›
              Order type · Payment: Cash / GCash / Card.
            </dd>
          </div>
          <div>
            <dt>Note</dt>
            <dd>This is sample data for the prototype. Later it will come from real orders in the database.</dd>
          </div>
        </dl>
      </details>
    </>
  );
}

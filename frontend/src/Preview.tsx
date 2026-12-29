import { useEffect, useRef, useState } from "react";
import {
  AreaChart,
  Area,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";
import {
  ArrowDownRight,
  ArrowUpRight,
  CalendarDays,
  ChevronDown,
  ChartNoAxesCombined,
  LayoutGrid,
  Users,
  Sparkles,
  ShoppingBag,
  IndianRupee,
  ArrowUp,
  X,
} from "lucide-react";
import { animate, motion, useReducedMotion } from "framer-motion";

type Point = { label: string; value: number };
type Metric = {
  title: string;
  total: number;
  change: number | null;
  data: Point[];
};
type Demo = {
  metrics: Metric[];
  categories: Point[];
  start: string;
  end: string;
};
type Answer = {
  summary: string;
  rows: Record<string, number | string>[];
  sql: string;
  parameters: unknown[];
};
const colors = ["#b094ff", "#71c1ff", "#62dac2", "#f4b276"];
const glyphs = [IndianRupee, ShoppingBag, Users, ChartNoAxesCombined];
const format = (v: number, money: boolean) =>
  (money ? "₹" : "") + v.toLocaleString("en-IN", { maximumFractionDigits: 0 });
const date = (s: string) =>
  new Date(s + "T00:00:00").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

export function Counter({
  value,
  prefix = "",
  suffix = "",
  digits = 2,
}: {
  value: number;
  prefix?: string;
  suffix?: string;
  digits?: number;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const reduce = useReducedMotion();
  useEffect(() => {
    const node = ref.current;
    if (!node || reduce) return;
    const motion = animate(0, value, {
      duration: 0.72,
      ease: "easeOut",
      onUpdate(v) {
        node.textContent = v.toLocaleString("en-IN", {
          maximumFractionDigits: digits,
        });
      },
    });
    return () => motion.stop();
  }, [value, digits, reduce]);
  return (
    <>
      {prefix}
      <span ref={ref}>
        {value.toLocaleString("en-IN", { maximumFractionDigits: digits })}
      </span>
      {suffix}
    </>
  );
}

function Trend({
  metric,
  index,
  mini = false,
}: {
  metric: Metric;
  index: number;
  mini?: boolean;
}) {
  const color = colors[index];
  const gradient = (mini ? "spark" : "chart") + index;
  const reduce = useReducedMotion();
  const money = index === 0 || index === 3;
  return (
    <ResponsiveContainer width="100%" height={mini ? 48 : 230}>
      <AreaChart
        data={metric.data}
        margin={{ left: 0, right: mini ? 0 : 12, top: 6, bottom: 0 }}
      >
        <defs>
          <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={color} stopOpacity=".42" />
            <stop offset="1" stopColor={color} stopOpacity=".01" />
          </linearGradient>
        </defs>
        <YAxis
          hide={mini}
          domain={["dataMin", "dataMax"]}
          width={60}
          tickFormatter={(v) =>
            Intl.NumberFormat("en-IN", { notation: "compact" }).format(v)
          }
          tick={{ fill: "#a49eb7", fontSize: 11 }}
          axisLine={false}
          tickLine={false}
        />
        {!mini && (
          <CartesianGrid
            vertical={false}
            stroke="#302b40"
            strokeDasharray="3 5"
          />
        )}
        {!mini && (
          <XAxis
            dataKey="label"
            minTickGap={28}
            axisLine={false}
            tickLine={false}
            tick={{ fill: "#a49eb7", fontSize: 11 }}
            dy={7}
            tickFormatter={(s) => date(s).slice(0, -5)}
          />
        )}
        {!mini && (
          <Tooltip
            contentStyle={{
              borderRadius: 10,
              background: "#171429",
              border: "1px solid #3d3758",
            }}
            labelFormatter={(s) => "Starting " + date(s)}
            formatter={(v) => [format(Number(v), money), metric.title]}
          />
        )}
        <Area
          type="monotone"
          isAnimationActive={!reduce}
          animationDuration={850}
          strokeWidth={mini ? 1.8 : 2.4}
          stroke={color}
          dataKey="value"
          fill={"url(#" + gradient + ")"}
          baseValue="dataMin"
          activeDot={mini ? false : { r: 4 }}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

function DemoChat({ days, close }: { days: number; close: () => void }) {
  const [question, setQuestion] = useState(""),
    [answer, setAnswer] = useState<Answer>(),
    [error, setError] = useState(""),
    [pending, setPending] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  async function ask(q: string) {
    setError("");
    setQuestion(q);
    setPending(true);
    setAnswer(undefined);
    try {
      const response = await fetch("/api/demo/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ days, question: q }),
      });
      const data = await response.json();
      if (!response.ok) throw Error(data.detail || "Try a different question.");
      setAnswer(data);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPending(false);
    }
  }
  return (
    <dialog className="demoChat" ref={dialog} onClose={close}>
      <div className="row">
        <Sparkles size={20} />
        <h3>Ask the analyst</h3>
        <button
          className="bare"
          aria-label="Close"
          onClick={() => dialog.current?.close()}
        >
          <X size={20} />
        </button>
      </div>
      <p>Local SQL · Synthetic retail data · Last {days} days</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(question);
        }}
      >
        <input
          required
          autoFocus
          placeholder="Ask about the sample data"
          maxLength={240}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
        />
        <button className="cta" disabled={pending} aria-label="Send question">
          <ArrowUp size={18} />
        </button>
      </form>
      <div className="prompts">
        {[
          "Revenue by region",
          "Top 5 products by revenue",
          "Average profit in Mumbai",
        ].map((t) => (
          <button key={t} disabled={pending} onClick={() => ask(t)}>
            {t}
          </button>
        ))}
      </div>
      {pending && <p>Analyzing…</p>}
      {error && <p role="alert">{error}</p>}
      {answer && (
        <div className="answer">
          <p>{answer.summary}</p>
          {answer.rows.map((row, i) => (
            <div className="row" key={i}>
              <span>
                {Object.keys(row).length > 1 ? Object.values(row)[0] : "Result"}
              </span>
              <b>
                {Number(row.value).toLocaleString("en-IN", {
                  maximumFractionDigits: 2,
                })}
              </b>
            </div>
          ))}
          <details>
            <summary>View SQL and parameters</summary>
            <pre>
              {answer.sql} {JSON.stringify(answer.parameters)}
            </pre>
          </details>
        </div>
      )}
    </dialog>
  );
}

export default function Preview() {
  const [days, setDays] = useState(90),
    [demo, setDemo] = useState<Demo>(),
    [error, setError] = useState(false),
    [retry, setRetry] = useState(0);
  const [index, setIndex] = useState(0),
    [open, setOpen] = useState(false);
  useEffect(() => {
    const cancel = new AbortController();
    setError(false);
    fetch("/api/demo?days=" + days, { signal: cancel.signal })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then(setDemo)
      .catch(() => {
        if (!cancel.signal.aborted) setError(true);
      });
    return () => cancel.abort();
  }, [days, retry]);
  return (
    <motion.section
      id="demo"
      className="wrap demoFrame"
      initial={{ opacity: 0, y: 22 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.65, delay: 0.12 }}
    >
      <div className="demoBody">
        <div className="demoHead">
          <div className="demoTitle">
            <LayoutGrid size={20} />
            <h2>Analytics overview</h2>
            <span className="sample">Synthetic data</span>
          </div>
          <div className="demoActions">
            <label className="period">
              <CalendarDays size={15} />
              <select
                aria-label="Preview period"
                value={days}
                onChange={(e) => {
                  setDemo(undefined);
                  setDays(+e.target.value);
                }}
              >
                {[30, 90, 365].map((n) => (
                  <option key={n} value={n}>
                    Last {n} days
                  </option>
                ))}
              </select>
              <ChevronDown size={14} />
            </label>
            <button onClick={() => setOpen(true)}>
              <Sparkles size={15} />
              Ask AI
            </button>
          </div>
        </div>
        {error ? (
          <div className="demoError">
            Preview unavailable.{" "}
            <button onClick={() => setRetry(retry + 1)}>Retry</button>
          </div>
        ) : !demo ? (
          <div
            className="skeleton"
            role="status"
            aria-label="Loading live preview"
          />
        ) : (
          <>
            <div className="metrics">
              {demo.metrics.map((metric, i) => {
                const Icon = glyphs[i],
                  change = metric.change;
                return (
                  <button
                    key={metric.title}
                    className="metric"
                    aria-pressed={index === i}
                    onClick={() => setIndex(i)}
                  >
                    <span className="label">
                      <Icon size={16} color={colors[i]} />
                      {metric.title}
                    </span>
                    <strong>
                      <Counter
                        value={metric.total}
                        prefix={i === 0 || i === 3 ? "₹" : ""}
                        digits={0}
                      />
                    </strong>
                    {change !== null && (
                      <span
                        className={"delta " + (change < 0 ? "down" : "")}
                        title="Compared with the previous period"
                      >
                        {change < 0 ? (
                          <ArrowDownRight size={14} />
                        ) : (
                          <ArrowUpRight size={14} />
                        )}
                        {Math.abs(change)}%
                      </span>
                    )}
                    <div className="sparkline">
                      <Trend metric={metric} index={i} mini />
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="demoCharts">
              <div>
                <h3>{demo.metrics[index].title} over time</h3>
                <p>
                  {date(demo.start)} – {date(demo.end)} ·{" "}
                  {days === 30 ? "Daily" : days === 90 ? "3-day" : "12-day"}{" "}
                  intervals
                </p>
                <Trend key={index} metric={demo.metrics[index]} index={index} />
              </div>
              <div>
                <h3>Revenue by category</h3>
                <p>Indian retail · INR</p>
                {demo.categories.map(({ label, value }, i) => (
                  <div key={label} className="category">
                    <div className="row">
                      <span>{label}</span>
                      <b>{format(value, true)}</b>
                    </div>
                    <motion.div
                      className="bar"
                      initial={{ width: 0 }}
                      animate={{
                        width: (100 * value) / demo.categories[0].value + "%",
                      }}
                      transition={{ duration: 0.65, delay: 0.07 * i }}
                      style={{ background: [...colors, "#ef96bb"][i] }}
                    />
                  </div>
                ))}
              </div>
            </div>
            <small>
              Changes compare with the previous {days} days. Select a metric to
              view its trend.
            </small>
          </>
        )}
      </div>
      {open && <DemoChat days={days} close={() => setOpen(false)} />}
    </motion.section>
  );
}

import { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  AreaChart,
  Area,
  LineChart,
  Line,
  Legend,
  BarChart,
  Bar,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";
import {
  ArrowRight,
  Database,
  Sparkles,
  SlidersHorizontal,
  ArrowUp,
} from "lucide-react";
import { HashRouter, useLocation, useNavigate } from "react-router-dom";
import { MotionConfig, motion } from "framer-motion";
import Public, { Logo } from "./Public";

import Ingest, { uploadDataset, type Limits } from "./Ingest";
import { Header, Sidebar, Metrics, Downloads } from "./Workspace";
import { useNavigation } from "./navigation";
import { QueryClient } from "@tanstack/react-query";

import Explorer from "./Explorer";
import "./style.css";

type Row = Record<string, string | number | boolean | null>;
type Point = { label: string; value: number };
type Column = {
  name: string;
  kind: string;
  unique: number;
  missing: number;
  outliers: number;
};
type Profile = {
  synthetic: boolean;
  canUndo: boolean;
  scatterY: string | null;
  kpis: Record<string, number>;
  points: { x: number; y: number }[];
  hist: Point[];
  correlations: { x: string; y: string; value: number }[];
  geo: { x: number; y: number; label: string; value: number }[];
  rows: number;
  quality: number;
  missing: number;
  duplicates: number;
  columns: Column[];
  preview: Row[];
  metric: string;
  group: string;
  date: string;
  total: number | null;
  series: Point[];
  groups: Point[];
};
type Result = {
  history?: { period: string; actual: number }[];
  importance?: Record<string, Record<string, number>>;
  summary?: string;
  mode?: string;
  sql?: string;
  parameters?: unknown[];
  rows?: Row[];
  scores?: {
    model: string;
    MAE: number;
    RMSE: number;
    R2: number;
    MAPE: number | null;
    validation: number[];
  }[];
  predictions?: Row[];
  reason?: string;
  count?: number;
  best?: string;
  limitation?: string;
  before?: number;
  after?: number;
  changes?: Row[];
  question?: string;
};
const cache = new QueryClient({
  defaultOptions: { queries: { staleTime: 15000, retry: false } },
});
const colors = ["#9276ff", "#51bfcb", "#efad67", "#698cf1", "#d981bd"];
const fmt = (v: number) =>
  v.toLocaleString("en-IN", { maximumFractionDigits: 2 });
async function api(path: string, method = "GET", body?: unknown) {
  const r = await fetch("/api" + path, {
    method,
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!r.ok) {
    const e = await r
      .json()
      .catch(() => ({
        detail: "The server could not complete this operation. Please retry.",
      }));
    throw Error(
      typeof e.detail === "string" ? e.detail : "Check the values you entered.",
    );
  }
  return r.json();
}
function Chart({ points, bar = false }: { points: Point[]; bar?: boolean }) {
  if (!points.length) return <p>No matching observations.</p>;
  const common = (
    <>
      <CartesianGrid
        vertical={false}
        stroke="var(--grid)"
        strokeDasharray="3 5"
      />
      <XAxis
        dataKey="label"
        tick={{ fill: "var(--muted)", fontSize: 11 }}
        minTickGap={26}
      />
      <YAxis
        width={52}
        tick={{ fill: "var(--muted)", fontSize: 10 }}
        tickFormatter={(v) =>
          Intl.NumberFormat("en-IN", { notation: "compact" }).format(v)
        }
      />
      <Tooltip
        contentStyle={{
          background: "var(--panel)",
          border: "1px solid var(--grid)",
          borderRadius: 8,
        }}
      />
    </>
  );
  return (
    <ResponsiveContainer width="100%" height={240}>
      {bar ? (
        <BarChart data={points}>
          {common}
          <Bar dataKey="value" radius={[5, 5, 0, 0]}>
            {points.map((p, i) => (
              <Cell key={p.label} fill={colors[i % 5]} />
            ))}
          </Bar>
        </BarChart>
      ) : (
        <AreaChart data={points}>
          <defs>
            <linearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#9174ff" stopOpacity=".55" />
              <stop offset="1" stopColor="#9174ff" stopOpacity=".02" />
            </linearGradient>
          </defs>
          {common}
          <Area
            dataKey="value"
            type="monotone"
            stroke="#a18aff"
            strokeWidth={3}
            fill="url(#fill)"
          />
        </AreaChart>
      )}
    </ResponsiveContainer>
  );
}
function Table({ rows }: { rows: Row[] }) {
  if (!rows.length) return <p>No records.</p>;
  const keys = Object.keys(rows[0]);
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {keys.map((k) => (
              <th key={k}>{k}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {keys.map((k) => (
                <td key={k}>
                  {typeof r[k] === "boolean"
                    ? r[k]
                      ? "Yes"
                      : "No"
                    : (r[k] ?? "—")}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function Pick({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (s: string) => void;
}) {
  return (
    <label>
      {label}
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {["", ...options.filter(Boolean)].map((x) => (
          <option key={x} value={x}>
            {x || "Select…"}
          </option>
        ))}
      </select>
    </label>
  );
}
function Evidence({ r, onCopy }: { r: Result; onCopy?: () => void }) {
  const validation =
    r.scores?.find((s) => s.model === r.best)?.validation || [];
  const history = r.history || [];
  const periods = history.map(({ period, actual }, i) => ({
    month: period.slice(0, 7),
    actual,
    predicted: validation[i - history.length + validation.length],
    forecast: i === history.length - 1 ? actual : undefined,
  }));
  const forecast = (r.predictions || []).map((row) => ({
    month: String(row.month).slice(0, 7),
    forecast: Number(row.value),
  }));
  return (
    <article className="evidence">
      {r.question && <div className="bubble">{r.question}</div>}
      {r.mode && (
        <small>
          <Sparkles size={14} />
          {r.mode}
        </small>
      )}
      <h3>
        {r.summary ||
          r.best ||
          r.reason ||
          (r.before !== undefined
            ? "Quality changed from " + r.before + "% to " + r.after + "%"
            : "Analysis")}
      </h3>
      {r.changes && <Table rows={r.changes} />}
      {r.count !== undefined && (
        <>
          <p>{fmt(r.count)} flagged records</p>
          {r.rows?.length ? (
            <Chart
              bar
              points={r.rows.map((row, i) => ({
                label: "Rank " + (i + 1),
                value: Number(row.anomaly_score),
              }))}
            />
          ) : null}
        </>
      )}
      {r.limitation && <p>{r.limitation}</p>}
      {r.rows && r.rows.length > 1 && "value" in r.rows[0] && (
        <Chart
          bar
          points={r.rows.map((v) => ({
            label: String(Object.values(v)[0]),
            value: Number(v.value),
          }))}
        />
      )}{" "}
      {r.history && (
        <>
          <h3>Actuals and forecast</h3>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={[...periods, ...forecast]}>
              <CartesianGrid
                vertical={false}
                stroke="var(--grid)"
                strokeDasharray="3 5"
              />
              <XAxis
                dataKey="month"
                minTickGap={24}
                tick={{ fill: "var(--muted)", fontSize: 11 }}
              />
              <YAxis
                width={58}
                tickFormatter={(n) =>
                  Intl.NumberFormat("en-IN", { notation: "compact" }).format(n)
                }
                tick={{ fill: "var(--muted)", fontSize: 11 }}
              />
              <Tooltip formatter={(n) => fmt(Number(n))} />
              <Legend />
              <Line
                type="monotone"
                dataKey="actual"
                name="Actual"
                stroke="#9b80ef"
                strokeWidth={2.5}
                dot={false}
              />
              <Line
                dataKey="predicted"
                name="Validation"
                stroke="#efad67"
                strokeWidth={2}
              />
              <Line
                dataKey="forecast"
                name="Forecast"
                stroke="#32bfa5"
                strokeWidth={2.5}
                strokeDasharray="5 4"
              />
            </LineChart>
          </ResponsiveContainer>
        </>
      )}
      {r.importance && (
        <details>
          <summary>Feature importance</summary>
          {Object.entries(r.importance).map(([model, weights]) => (
            <div key={model}>
              <h3>{model}</h3>
              {Object.entries(weights)
                .sort((a, b) => b[1] - a[1])
                .map(([name, weight]) => (
                  <div className="weight" key={name}>
                    <span>{name}</span>
                    <progress value={weight} max={1} />
                    <span>{fmt(weight * 100)}%</span>
                  </div>
                ))}
            </div>
          ))}
        </details>
      )}
      {r.predictions && (
        <>
          <h3>Forecast by month</h3>
          <Table rows={r.predictions} />
        </>
      )}
      {r.scores && (
        <>
          <h3>Chronological validation</h3>
          <Table rows={r.scores.map(({ validation, ...s }) => s)} />
          <Table
            rows={periods
              .filter((p) => p.predicted !== undefined)
              .map(({ month, actual, predicted }) => ({
                month,
                actual,
                predicted,
              }))}
          />
        </>
      )}
      {r.rows && <Table rows={r.rows} />}{" "}
      {r.sql && (
        <details>
          <summary>View SQL and parameters</summary>
          <pre>
            {r.sql}
            {"\n"}
            {JSON.stringify(r.parameters)}
          </pre>
        </details>
      )}
      <button
        onClick={() =>
          navigator.clipboard.writeText(JSON.stringify(r, null, 2)).then(onCopy)
        }
      >
        Copy result
      </button>{" "}
      <button
        onClick={() => {
          const a = document.createElement("a");
          a.href = URL.createObjectURL(new Blob([JSON.stringify(r, null, 2)]));
          a.download = "analysis.json";
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        }}
      >
        Download result
      </button>
    </article>
  );
}
function App() {
  const [email, setEmail] = useState(""),
    [checking, setChecking] = useState(true);
  const [list, setList] = useState<{ id: number; name: string }[]>([]);
  const [id, setId] = useState(0),
    [p, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [toast, setToast] = useState("");
  const [theme, setTheme] = useState(localStorage.theme || "dark"),
    [collapsed, setCollapsed] = useState(false);
  const [result, setResult] = useState<Result | null>(null),
    [history, setHistory] = useState<Result[]>([]);
  const [q, setQuestion] = useState(""),
    [action, setAction] = useState("deduplicate"),
    [col, setColumn] = useState("");
  const [date, setDate] = useState(""),
    [group, setGroup] = useState(""),
    [value, setValue] = useState(""),
    [start, setStart] = useState(""),
    [end, setEnd] = useState("");
  const [horizon, setHorizon] = useState(3),
    [rev, refresh] = useState(0),
    [progress, setProgress] = useState(0);
  const [newName, setNewName] = useState(""),
    [activity, setActivity] = useState<Row[]>([]);
  const [scope, setScope] = useState("Records");
  const [entity, setEntity] = useState("");
  const [cleanColumn, setCleanColumn] = useState("");
  const [features, setFeatures] = useState<string[]>([]),
    [offset, setOffset] = useState(0);
  const [hosted, setHosted] = useState(false),
    [config, setConfig] = useState({ source: false, hosted: false });
  const [limits, setLimits] = useState<Limits>(),
    [filterOpen, setFilterOpen] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const { page, select } = useNavigation();
  const activeView = useRef(0);
  const route = useLocation();
  const navigate = useNavigate();
  const screen = ["/login", "/register"].includes(route.pathname)
    ? route.pathname.slice(1)
    : "landing";
  const base = "/data/" + id;
  const analysisPage = ["Overview", "Dashboards", "Reports"].includes(page);
  const params = new URLSearchParams({
    offset: String(page === "Datasets" ? offset : 0),
    metric: col,
    ...(analysisPage
      ? { group, category: group, value, date, start, end }
      : {}),
  }).toString();
  async function work(f: () => Promise<void>) {
    setError("");
    setBusy(true);
    try {
      await f();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function listing(preferred?: number) {
    const datasets = await api("/datasets");
    setList(datasets);
    const active =
      preferred ??
      (datasets.some((item: { id: number }) => item.id === id)
        ? id
        : datasets[0]?.id || 0);
    if (active !== id) selectId(active);
  }
  async function session() {
    const account = await api("/me");
    setEmail(account.email);
    setConfig(account);
  }
  useEffect(() => {
    session()
      .catch(() => {})
      .finally(() => setChecking(false));
    api("/limits")
      .then(setLimits)
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (email) work(() => listing());
  }, [email]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.theme = theme;
  }, [theme]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 3400);
    return () => clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    activeView.current++;
    setResult(null);
    setError("");
    setScope("Records");
    setEntity("");
    setCleanColumn("");
    setAction(page === "Anomaly Detection" ? "IQR" : "deduplicate");
    setCollapsed((v) => (matchMedia("(max-width:850px)").matches ? false : v));
    window.scrollTo(0, 0);
  }, [page]);
  useEffect(() => {
    if (!id || !email) return;
    let active = true;
    setProfileLoading(true);
    const timer = setTimeout(
      () =>
        cache
          .fetchQuery({
            queryKey: ["profile", email, id, params, rev],
            queryFn: () => api(base + "?" + params),
          })
          .then((data) => {
            if (active) setProfile(data);
          })
          .catch((e) => {
            if (active) {
              setError(e.message);
            }
          })
          .finally(() => {
            if (active) setProfileLoading(false);
          }),
      value ? 200 : 0,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [id, params, rev, email]);
  useEffect(() => {
    let active = true;
    setHistory([]);
    setActivity([]);
    if (id && ["History", "AI Analyst", "Overview"].includes(page)) {
      api(base + (page === "Overview" ? "/activity" : "/history"))
        .then((data) => {
          if (active) {
            if (page === "Overview") setActivity(data);
            else setHistory(data);
          }
        })
        .catch((e) => {
          if (active) setError(e.message);
        });
    }
    return () => {
      active = false;
    };
  }, [id, page, rev]);
  function resetFilters() {
    setGroup("");
    setValue("");
    setStart("");
    setEnd("");
    setDate("");
    setColumn("");
  }
  function selectId(next: number) {
    activeView.current++;
    setOffset(0);
    setFeatures([]);
    setProfile(null);
    setId(next);
    setEntity("");
    setScope("Records");
    setCleanColumn("");
    resetFilters();
    setResult(null);
    setQuestion("");
    setError("");
    setNewName("");
    setFilterOpen(false);
  }
  function go(name: string) {
    select(name);
    if (matchMedia("(max-width:850px)").matches) setCollapsed(false);
  }
  function tool(t: string, question = q) {
    if (busy) return;
    const currentView = activeView.current;
    work(async () => {
      const response = await api(base + "/" + t, "POST", {
        question,
        column: t === "clean" ? cleanColumn : col || p?.metric || "",
        scope,
        entity,
        date: date || p?.date || "",
        action,
        horizon,
        hosted,
        features,
        new_name: newName,
      });
      if (currentView !== activeView.current) {
        cache.clear();
        refresh((v) => v + 1);
        return;
      }
      if (t === "clean" || t === "undo") {
        setOffset(0);
        resetFilters();
        setFeatures([]);
        setNewName("");
        setCleanColumn("");
        cache.clear();
        refresh((v) => v + 1);
        setToast(
          t === "clean"
            ? "Cleaning applied. You can undo this change."
            : "Previous dataset restored.",
        );
      }
      if (t === "ask") {
        setQuestion("");
        setHistory((prev) => [response, ...prev].slice(0, 50));
      } else setResult(response);
    });
  }
  function upload(file?: File) {
    if (!file || busy) return;
    work(async () => {
      if (limits && file.size > limits.mb * 1e6)
        throw Error("Choose a file up to " + limits.mb + " MB.");
      setProgress(1);
      try {
        const imported = await uploadDataset(file, setProgress);
        await listing(imported);
        setToast("Imported " + file.name);
      } finally {
        setProgress(0);
      }
    });
  }
  function load(source: string) {
    work(async () => {
      const d = await api("/" + source, "POST");
      await listing(d.id);
      setToast("Loaded " + d.name);
      go("Overview");
    });
  }
  async function logout() {
    await api("/logout", "POST");
    cache.clear();
    setHosted(false);
    setEmail("");
    setList([]);
    selectId(0);
    setToast("");
    navigate("/login");
  }
  const alert = error && (
    <div role="alert" className="notice">
      {error}
      <button onClick={() => setError("")}>Dismiss</button>
    </div>
  );
  if (checking)
    return (
      <div className="boot">
        <Logo />
      </div>
    );
  if (!email)
    return (
      <Public
        screen={screen}
        navigate={(s) => {
          setError("");
          navigate(s === "landing" ? "/" : "/" + s);
        }}
        busy={busy}
        notice={alert}
        authenticate={(form) =>
          work(async () => {
            await api("/auth/" + screen, "POST", Object.fromEntries(form));
            await session();
            go("Overview");
          })
        }
      />
    );
  const nums =
    p?.columns.filter((c) => c.kind === "number").map((c) => c.name) || [];
  const cats =
    p?.columns.filter((c) => c.kind === "text").map((c) => c.name) || [];
  const dates =
    p?.columns.filter((c) => c.kind === "date").map((c) => c.name) || [];
  const target = (
    <Pick
      label="Measure"
      value={nums.includes(col) ? col : p?.metric || ""}
      options={nums}
      onChange={(s) => {
        setColumn(s);
        setFeatures(features.filter((f) => f !== s));
        setResult(null);
      }}
    />
  );
  const datesel = (
    <Pick
      label="Date column"
      value={date || p?.date || ""}
      options={dates}
      onChange={setDate}
    />
  );
  const report = <Downloads link={"/api" + base + "/export/{fmt}?" + params} />;
  const shell = {
    email,
    page,
    collapsed,
    toggle: () => setCollapsed(!collapsed),
    go,
    theme,
    toggleTheme: () => setTheme(theme === "dark" ? "light" : "dark"),
    hosted,
  };
  const hasFilters = Boolean(value || start || end || group || date || col);
  const storageKey = "dashboard:" + email + ":" + id;
  function saveView() {
    localStorage.setItem(
      storageKey,
      JSON.stringify({ group, col, date, value, start, end }),
    );
    setToast("Saved dashboard filters on this device.");
  }
  function restoreView() {
    const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
    if (!saved) {
      setToast("Save a dashboard first.");
      return;
    }
    setGroup(saved.group);
    setColumn(saved.col);
    setDate(saved.date);
    setValue(saved.value);
    setStart(saved.start);
    setEnd(saved.end);
    setFilterOpen(true);
  }
  return (
    <div className={"shell " + (collapsed ? "compact" : "")}>
      <Sidebar {...shell} />
      <main>
        <Header {...shell} />
        {alert}
        {toast && (
          <div className="toast" role="status">
            {toast}
          </div>
        )}
        <motion.section
          key={page}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22 }}
          className="content"
        >
          <div className="title">
            <div>
              {page === "Overview" && (
                <small>Welcome, {email.split("@")[0]}</small>
              )}
              <h1>{page === "Overview" ? "Workspace overview" : page}</h1>
            </div>
            {page !== "Settings" && list.length > 0 && (
              <div className="datasetSelect">
                <Database size={16} />
                <select
                  aria-label="Active dataset"
                  disabled={busy}
                  value={id}
                  onChange={(e) => selectId(+e.target.value)}
                >
                  {list.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
          {busy && !progress && (
            <div
              className="loadingLine"
              role="status"
              aria-label="Processing"
            />
          )}
          {page === "Settings" ? (
            <article className="settings">
              <h2>Profile</h2>
              <p>{email}</p>
              <button onClick={shell.toggleTheme}>
                Switch to {theme === "dark" ? "light" : "dark"} mode
              </button>{" "}
              <button onClick={() => work(logout)}>Sign out</button>
              <h3>Analysis mode</h3>
              <p>
                {config.hosted
                  ? "You can enable hosted planning in AI Analyst."
                  : "Local SQL and Python are active. The server has no hosted planner configured."}
              </p>
            </article>
          ) : (
            <>
              {(page === "Datasets" || !id) && (
                <Ingest
                  limits={limits}
                  progress={progress}
                  busy={busy}
                  file={upload}
                  source={config.source}
                  load={load}
                />
              )}
              {id > 0 && !p && profileLoading && (
                <article
                  className="skeleton"
                  aria-label="Loading dataset profile"
                  aria-busy="true"
                />
              )}
              {id > 0 && p && (
                <>
                  {analysisPage && (
                    <div className="filterBar">
                      <div className="filterActions">
                        <button
                          aria-expanded={filterOpen}
                          onClick={() => setFilterOpen(!filterOpen)}
                        >
                          <SlidersHorizontal size={15} /> Filters{" "}
                          {hasFilters ? "•" : ""}
                        </button>
                        {hasFilters && (
                          <button onClick={resetFilters}>Reset</button>
                        )}
                        {page === "Dashboards" && (
                          <>
                            <button onClick={saveView}>Save view</button>
                            <button onClick={restoreView}>Restore view</button>
                          </>
                        )}
                        {page === "Overview" && (
                          <button
                            className="primary"
                            onClick={() => go("AI Analyst")}
                          >
                            <Sparkles size={15} />
                            Ask analyst
                          </button>
                        )}
                      </div>
                      {filterOpen && (
                        <div className="controls">
                          {nums.length > 0 && target}
                          {cats.length > 0 && (
                            <>
                              <Pick
                                label="Category"
                                options={cats}
                                value={group || p.group || ""}
                                onChange={(s) => {
                                  setGroup(s);
                                  setValue("");
                                }}
                              />
                              <label>
                                Filter value
                                <input
                                  list="values"
                                  placeholder="Exact match"
                                  value={value}
                                  onChange={(e) => {
                                    setGroup(group || p.group);
                                    setValue(e.target.value);
                                  }}
                                />
                                <datalist id="values">
                                  {p.groups.map((r) => (
                                    <option key={r.label} value={r.label} />
                                  ))}
                                </datalist>
                              </label>
                            </>
                          )}
                          {dates.length > 0 && (
                            <>
                              {datesel}
                              <label>
                                From
                                <input
                                  type="date"
                                  value={start}
                                  max={end}
                                  onChange={(e) => {
                                    setDate(date || p.date);
                                    setStart(e.target.value);
                                  }}
                                />
                              </label>
                              <label>
                                Through
                                <input
                                  type="date"
                                  value={end}
                                  min={start}
                                  onChange={(e) => {
                                    setDate(date || p.date);
                                    setEnd(e.target.value);
                                  }}
                                />
                              </label>
                            </>
                          )}
                        </div>
                      )}
                      {profileLoading && (
                        <div
                          className="loadingLine"
                          role="status"
                          aria-label="Updating selection"
                        />
                      )}
                    </div>
                  )}
                  {["Overview", "Dashboards"].includes(page) && (
                    <>
                      <Metrics data={p} />
                      <div className="charts">
                        <article>
                          <small>
                            {p.date ? "Monthly totals" : "Distribution"}
                          </small>
                          <h2>
                            {p.metric
                              ? p.date
                                ? p.metric + " over time"
                                : p.metric + " histogram"
                              : "Missing values"}
                          </h2>
                          <Chart
                            bar={!p.date || !p.metric}
                            points={
                              p.date && p.metric
                                ? p.series
                                : p.metric
                                  ? p.hist
                                  : p.columns.map((c) => ({
                                      label: c.name,
                                      value: c.missing,
                                    }))
                            }
                          />
                        </article>
                        <article>
                          <small>Breakdown</small>
                          <h2>
                            {p.groups.length ? p.group : "Distinct values"}
                          </h2>
                          <Chart
                            bar
                            points={
                              p.groups.length
                                ? p.groups
                                : p.columns.slice(0, 10).map((c) => ({
                                    label: c.name,
                                    value: c.unique,
                                  }))
                            }
                          />
                        </article>
                      </div>
                      <article className="insights">
                        <Sparkles />
                        <h3>Dataset insights</h3>
                        <p>
                          {p.groups[0] &&
                            p.groups[0].label +
                              " leads " +
                              p.group +
                              " with " +
                              fmt(p.groups[0].value) +
                              (p.metric ? " in " + p.metric : " records") +
                              ". "}
                          {fmt(p.duplicates)} duplicate records and{" "}
                          {fmt(p.missing)} missing cells appear in this
                          selection.
                        </p>
                        <button onClick={() => go("AI Analyst")}>
                          Explore with analyst <ArrowRight size={15} />
                        </button>
                      </article>
                    </>
                  )}
                  {page === "Overview" && (
                    <div className="charts">
                      <article>
                        <h2>Recent activity</h2>
                        {activity.map((r, i) => (
                          <p key={i}>{r.activity}</p>
                        ))}
                      </article>
                      <article>
                        <h2>Anomaly alerts</h2>
                        {p.columns
                          .filter((c) => c.outliers > 0)
                          .slice(0, 3)
                          .map((c) => (
                            <p key={c.name}>
                              {c.name} · {fmt(c.outliers)} outside the IQR
                              fences
                            </p>
                          ))}
                        <button
                          onClick={() => {
                            go("Anomaly Detection");
                          }}
                        >
                          Investigate records
                        </button>
                      </article>
                    </div>
                  )}
                  {page === "Dashboards" && (
                    <Explorer
                      key={id}
                      {...p}
                      dataset={id}
                      onFilter={(s) => {
                        setGroup(group || p.group);
                        setFilterOpen(true);
                        setValue(s);
                      }}
                    />
                  )}
                  {page === "Datasets" && (
                    <article>
                      <h2>Dataset preview</h2>
                      <Table rows={p.preview} />
                      <div className="controls">
                        <button
                          disabled={offset === 0}
                          onClick={() => setOffset(Math.max(0, offset - 25))}
                        >
                          Previous rows
                        </button>
                        <span>
                          {Math.min(offset + 1, p.rows)}–
                          {Math.min(offset + 25, p.rows)} of {fmt(p.rows)}
                        </span>
                        <button
                          disabled={offset + 25 >= p.rows}
                          onClick={() => setOffset(offset + 25)}
                        >
                          Next rows
                        </button>
                      </div>
                      <button
                        onClick={() => {
                          if (
                            confirm(
                              "Delete this dataset and its analysis history?",
                            )
                          )
                            work(async () => {
                              await api(base, "DELETE");
                              cache.clear();
                              await listing();
                            });
                        }}
                      >
                        Delete dataset
                      </button>
                    </article>
                  )}
                  {page === "Data Cleaning" && (
                    <>
                      <article>
                        <h2>Prepare a cleaning operation</h2>
                        <p>
                          Quality = 100 × fraction of filled cells × fraction of
                          unique rows.
                        </p>
                        <div className="controls">
                          <Pick
                            label="Operation"
                            options={[
                              "deduplicate",
                              "mean",
                              "median",
                              "mode",
                              "standardize",
                              "number",
                              "date",
                              "cap",
                              "remove column",
                              "drop missing",
                              "rename",
                            ]}
                            value={action}
                            onChange={setAction}
                          />
                          <Pick
                            label="Column"
                            value={cleanColumn}
                            options={p.columns.map((c) => c.name)}
                            onChange={setCleanColumn}
                          />
                          {action === "rename" && (
                            <label>
                              New column name
                              <input
                                value={newName}
                                onChange={(e) => setNewName(e.target.value)}
                              />
                            </label>
                          )}
                          <button
                            className="primary"
                            disabled={
                              busy ||
                              !action ||
                              (action !== "deduplicate" && !cleanColumn)
                            }
                            onClick={() => tool("clean")}
                          >
                            Apply
                          </button>
                          <button
                            disabled={busy || !p.canUndo}
                            onClick={() => tool("undo")}
                          >
                            Undo last change
                          </button>
                        </div>
                        {report}
                      </article>
                      <article>
                        <Table rows={p.columns} />
                      </article>
                    </>
                  )}
                  {page === "AI Analyst" && (
                    <>
                      <article className="analyst">
                        <Sparkles size={23} />
                        <h2>Ask about {list.find((d) => d.id === id)?.name}</h2>
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            tool("ask");
                          }}
                        >
                          <input
                            required
                            maxLength={2000}
                            value={q}
                            onChange={(e) => setQuestion(e.target.value)}
                            placeholder="Ask a question about your dataset"
                          />
                          <button
                            className="primary"
                            aria-label="Ask analyst"
                            disabled={busy}
                          >
                            <ArrowUp size={17} />
                          </button>
                        </form>
                        <div className="controls">
                          {[
                            "How many records?",
                            ...(p.metric
                              ? [
                                  "Average " + p.metric,
                                  "Total " +
                                    p.metric +
                                    (p.group ? " by " + p.group : ""),
                                  "Find unusual " + p.metric,
                                ]
                              : []),
                            ...(history.length && p.date && p.metric
                              ? ["Compare it with the previous month"]
                              : []),
                          ].map((t) => (
                            <button
                              key={t}
                              disabled={busy}
                              onClick={() => tool("ask", t)}
                            >
                              {t}
                            </button>
                          ))}
                        </div>
                        {config.hosted && (
                          <label>
                            <span>
                              <input
                                type="checkbox"
                                checked={hosted}
                                onChange={(e) => setHosted(e.target.checked)}
                              />{" "}
                              Send my question and column names to OpenAI for
                              planning. Provider charges may apply.
                            </span>
                          </label>
                        )}
                      </article>
                      {history.map((r, i) => (
                        <Evidence
                          key={i}
                          r={r}
                          onCopy={() => setToast("Result copied")}
                        />
                      ))}
                    </>
                  )}
                  {page === "Predictive Analytics" && (
                    <article>
                      <h2>Monthly forecast</h2>
                      <p>
                        Compare models using at least 12 consecutive months.
                        Select a numeric target and date field. Optional
                        predictors use monthly averages.
                      </p>
                      <div className="controls">
                        {target}
                        {datesel}
                        <label>
                          Additional predictors
                          <select
                            multiple
                            value={features}
                            onChange={(e) =>
                              setFeatures(
                                [...e.target.selectedOptions].map(
                                  (o) => o.value,
                                ),
                              )
                            }
                          >
                            {nums
                              .filter((n) => n !== (col || p.metric))
                              .map((n) => (
                                <option key={n}>{n}</option>
                              ))}
                          </select>
                        </label>
                        <label>
                          Months ahead
                          <input
                            type="number"
                            min={1}
                            max={24}
                            value={horizon}
                            onChange={(e) => setHorizon(+e.target.value)}
                          />
                        </label>
                        <button
                          className="primary"
                          disabled={busy || !p.date || !p.metric}
                          onClick={() => tool("forecast")}
                        >
                          Compare models
                        </button>
                      </div>
                    </article>
                  )}
                  {page === "Anomaly Detection" && (
                    <article>
                      <h2>Investigate unusual observations</h2>
                      <div className="controls">
                        {target}
                        <Pick
                          label="Scope"
                          value={scope}
                          options={[
                            "Records",
                            ...(dates.length ? ["Monthly change"] : []),
                            ...(cats.length ? ["Group totals"] : []),
                          ]}
                          onChange={(v) => {
                            setScope(v || "Records");
                            setResult(null);
                          }}
                        />
                        {scope === "Monthly change" && datesel}
                        {scope === "Group totals" && (
                          <Pick
                            label="Group by"
                            value={entity}
                            options={cats}
                            onChange={setEntity}
                          />
                        )}
                        <Pick
                          label="Method"
                          options={["IQR", "Z-score", "Isolation Forest"]}
                          value={action}
                          onChange={setAction}
                        />
                        <button
                          className="primary"
                          disabled={
                            busy ||
                            !p.metric ||
                            !action ||
                            (scope === "Group totals" && !entity)
                          }
                          onClick={() => tool("anomalies")}
                        >
                          Find anomalies
                        </button>
                      </div>
                    </article>
                  )}
                  {page === "Reports" && (
                    <article>
                      <h2>Export current selection</h2>
                      <p>
                        {fmt(p.rows)} records · {p.columns.length} columns
                      </p>
                      {report}
                    </article>
                  )}
                  {page === "History" &&
                    (history.length ? (
                      history.map((r, i) => <Evidence key={i} r={r} />)
                    ) : (
                      <article>
                        No questions yet. Open AI Analyst to start a
                        conversation.
                      </article>
                    ))}
                  {result && (
                    <Evidence
                      r={result}
                      onCopy={() => setToast("Result copied")}
                    />
                  )}
                </>
              )}
            </>
          )}
        </motion.section>
      </main>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  <MotionConfig reducedMotion="user">
    <HashRouter>
      <App />
    </HashRouter>
  </MotionConfig>,
);

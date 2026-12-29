import {
  Activity,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Database,
  FileText,
  History,
  LayoutDashboard,
  Menu,
  MessagesSquare,
  Moon,
  Settings,
  ShieldCheck,
  Sun,
  TrendingUp,
  Upload,
  X,
  Download,
  Users,
  IndianRupee,
  ShoppingBag,
  Layers,
  ArrowDownRight,
} from "lucide-react";
import { motion } from "framer-motion";
import { Logo } from "./Public";
import { Counter } from "./Preview";
import { pages } from "./navigation";

type Shell = {
  email: string;
  page: string;
  collapsed: boolean;
  toggle: () => void;
  go: (p: string) => void;
  theme: string;
  toggleTheme: () => void;
  hosted: boolean;
};
const icons = [
  LayoutDashboard,
  MessagesSquare,
  Database,
  ShieldCheck,
  BarChart3,
  TrendingUp,
  Activity,
  FileText,
  History,
  Settings,
];
export function Sidebar({ email, page, toggle, go }: Shell) {
  return (
    <>
      <div className="scrim" onClick={toggle} />
      <aside>
        <div className="sideBrand">
          <Logo />
          <button
            aria-label="Close navigation"
            className="iconOnly"
            onClick={toggle}
          >
            <X />
          </button>
        </div>
        <nav aria-label="Workspace navigation">
          {pages.map((name, i) => {
            const Icon = icons[i];
            return (
              <div key={name}>
                {(i === 0 || i === 4 || i === 8) && (
                  <small>
                    {i === 0 ? "Workspace" : i === 4 ? "Analysis" : "Account"}
                  </small>
                )}
                <button
                  title={name}
                  aria-label={name}
                  aria-current={page === name ? "page" : undefined}
                  className={page === name ? "active" : ""}
                  onClick={() => go(name)}
                >
                  {page === name && (
                    <motion.span
                      className="navGlow"
                      layoutId="navGlow"
                      transition={{ duration: 0.22 }}
                    />
                  )}
                  <Icon size={18} />
                  <span>{name}</span>
                </button>
              </div>
            );
          })}
        </nav>
        <button className="account" onClick={() => go("Settings")}>
          <i>{email[0].toUpperCase()}</i>
          <span>{email}</span>
        </button>
      </aside>
    </>
  );
}
export function Header({
  page,
  toggle,
  theme,
  toggleTheme,
  hosted,
  go,
}: Shell) {
  return (
    <header>
      <button className="iconOnly" aria-label="Toggle sidebar" onClick={toggle}>
        <Menu size={19} />
      </button>
      <span className="crumb">
        Workspace <span>/</span>
      </span>
      {page}
      <small className="mode">
        <i />
        {hosted ? "Hosted planner" : "Local SQL"}
      </small>
      <button
        className="iconOnly"
        aria-label="Switch theme"
        onClick={toggleTheme}
      >
        {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
      </button>
      <button onClick={() => go("Datasets")} className="uploadShortcut">
        <Upload size={15} />
        <span>Import data</span>
      </button>
    </header>
  );
}

type MetricsProps = {
  total: number | null;
  metric: string;
  synthetic: boolean;
  kpis: Record<string, number>;
  quality: number;
  rows: number;
  columns: unknown[];
};
export function Metrics({ data }: { data: MetricsProps }) {
  const { total, metric, kpis, synthetic, quality, rows, columns } = data;
  const money = (name: string) =>
    synthetic &&
    ["Revenue", "Profit", "Cost", "Unit Price", "Average order value"].includes(
      name,
    )
      ? "₹"
      : "";
  const cards = [
    ...(total === null
      ? []
      : [
          {
            label: metric,
            value: total,
            icon: money(metric) ? IndianRupee : BarChart3,
            prefix: money(metric),
            suffix: "",
          },
        ]),
    { label: "Records", value: rows, icon: Layers, prefix: "", suffix: "" },
    {
      label: "Data quality",
      value: quality,
      icon: CheckCircle2,
      prefix: "",
      suffix: "%",
    },
    {
      label: "Columns",
      value: columns.length,
      icon: Database,
      prefix: "",
      suffix: "",
    },
    ...Object.entries(kpis)
      .filter(([name]) => name !== metric)
      .map(([label, value]) => ({
        label: label.replace(" (%)", ""),
        value,
        prefix: money(label),
        suffix: label.includes("(%)") ? "%" : "",
        icon: label.includes("(%)")
          ? value < 0
            ? ArrowDownRight
            : ArrowUpRight
          : label === "Customers"
            ? Users
            : label === "Orders"
              ? ShoppingBag
              : BarChart3,
      })),
  ];
  const ordered = [...cards].sort(
    (a, b) => priority(a.label) - priority(b.label),
  );
  function priority(name: string) {
    if (name === metric) return 0;
    if (["Profit", "Customers", "Orders"].includes(name)) return 1;
    return 2;
  }
  const details = ordered.slice(4);
  return (
    <>
      <div className="kpis">
        {ordered
          .slice(0, 4)
          .map(({ label, value, prefix, suffix, icon: Icon }, i) => (
            <article key={label + i}>
              <small>
                <Icon size={16} />
                {label}
              </small>
              <strong
                className={
                  label.includes("change") ? (value < 0 ? "loss" : "gain") : ""
                }
              >
                <Counter value={value} prefix={prefix} suffix={suffix} />
              </strong>
            </article>
          ))}
      </div>
      {details.length > 0 && (
        <div className="statStrip">
          {details.map(({ label, value, prefix, suffix }, index) => (
            <span key={index}>
              {label}{" "}
              <b
                className={
                  label.includes("change") ? (value < 0 ? "loss" : "gain") : ""
                }
              >
                {prefix}
                {value.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                {suffix}
              </b>
            </span>
          ))}
        </div>
      )}
    </>
  );
}
export function Downloads({ link }: { link: string }) {
  return (
    <div className="controls downloads">
      {["pdf", "xlsx", "csv"].map((f) => (
        <a className="button" key={f} href={link.replace("{fmt}", f)}>
          <Download size={15} />
          Download {f.toUpperCase()}
        </a>
      ))}
    </div>
  );
}

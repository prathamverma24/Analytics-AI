import { lazy, Suspense, useRef, useState } from "react";
import type { LocationPoint } from "./MapPlot";
const MapPlot = lazy(() => import("./MapPlot"));
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  AreaChart,
  Area,
  BarChart,
  Bar,
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
type Point = { label: string; value: number };
type Props = {
  groups: Point[];
  series: Point[];
  points: { x: number; y: number }[];
  hist: Point[];
  correlations: { x: string; y: string; value: number }[];
  geo: LocationPoint[];
  metric: string;
  scatterY: string | null;
  dataset: number;
  onFilter: (value: string) => void;
};
const palette = [
  "#9b84ff",
  "#5db9cb",
  "#dcaa75",
  "#6795e8",
  "#d581ba",
  "#7bbba2",
];
export default function Explorer(p: Props) {
  const key = "insightflow-chart-" + p.dataset;
  const [selected, set] = useState(localStorage.getItem(key) || "Bar"),
    [saved, S] = useState(false);
  const ref = useRef<HTMLElement>(null);
  const options = [
    ...(p.groups.length
      ? ["Bar", ...(p.groups.some((g) => g.value < 0) ? [] : ["Pie", "Donut"])]
      : []),
    ...(p.series.length ? ["Line", "Area"] : []),
    ...(p.points.length ? ["Scatter"] : []),
    ...(p.hist.length ? ["Histogram"] : []),
    ...(p.correlations.length ? ["Correlation"] : []),
    ...(p.geo.length ? ["Geography"] : []),
  ];
  if (!options.length)
    return (
      <article>
        Choose a measure or adjust your filters to build a chart.
      </article>
    );
  const kind = options.includes(selected) ? selected : options[0];
  const points =
    kind === "Histogram"
      ? p.hist
      : ["Line", "Area"].includes(kind)
        ? p.series
        : p.groups;
  function download() {
    const svg = ref.current?.querySelector("svg");
    if (!svg) return;
    const copy = svg.cloneNode(true) as SVGElement;
    copy.setAttribute("width", String(svg.getBoundingClientRect().width));
    copy.setAttribute("height", String(svg.getBoundingClientRect().height));
    copy.setAttribute("color", getComputedStyle(svg).color);
    copy.style.background = getComputedStyle(ref.current!).backgroundColor;
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([new XMLSerializer().serializeToString(copy)], {
        type: "image/svg+xml",
      }),
    );
    link.download = "insightflow-chart.svg";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  return (
    <article ref={ref}>
      <h2>Chart explorer</h2>
      <div className="controls">
        <label>
          Visualization
          <select
            value={kind}
            onChange={(e) => {
              set(e.target.value);
              S(false);
            }}
          >
            {options.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <button
          onClick={() => {
            localStorage.setItem(key, kind);
            S(true);
          }}
        >
          {saved ? "Configuration saved" : "Save chart"}
        </button>
        <button
          onClick={() =>
            document.fullscreenElement
              ? document.exitFullscreen()
              : ref.current?.requestFullscreen()
          }
        >
          Fullscreen
        </button>
        <button onClick={download}>Download SVG</button>
      </div>
      {kind === "Geography" ? (
        <Suspense fallback={<div className="skeleton" />}>
          <MapPlot points={p.geo} measure={p.metric || "Records"} />
        </Suspense>
      ) : kind === "Correlation" ? (
        <div className="scroll">
          <svg
            width={Math.max(
              450,
              new Set(p.correlations.map((c) => c.x)).size * 64 + 120,
            )}
            height={new Set(p.correlations.map((c) => c.x)).size * 40 + 100}
          >
            {p.correlations.map((r) => {
              const cols = [...new Set(p.correlations.map((c) => c.x))],
                x = cols.indexOf(r.x),
                y = cols.indexOf(r.y);
              return (
                <g key={r.x + r.y}>
                  <rect
                    x={110 + x * 64}
                    y={50 + y * 40}
                    width="63"
                    height="39"
                    fill={r.value >= 0 ? "#8475e4" : "#eea46d"}
                    opacity={0.2 + 0.8 * Math.abs(r.value)}
                  />
                  <text
                    x={123 + x * 64}
                    y={75 + y * 40}
                    fill="currentColor"
                    fontSize="12"
                  >
                    {r.value.toFixed(2)}
                  </text>
                  {x === 0 && (
                    <text
                      x="0"
                      y={75 + y * 40}
                      fill="currentColor"
                      fontSize="11"
                    >
                      {r.y}
                    </text>
                  )}
                  {y === 0 && (
                    <text
                      x={110 + x * 64}
                      y="32"
                      fill="currentColor"
                      fontSize="10"
                    >
                      {r.x}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={320}>
          {kind === "Pie" || kind === "Donut" ? (
            <PieChart>
              <Pie
                data={points}
                dataKey="value"
                nameKey="label"
                innerRadius={kind === "Donut" ? 65 : 0}
                onClick={(d) => p.onFilter(d.label)}
              >
                {points.map((v, i) => (
                  <Cell key={v.label} fill={palette[i % palette.length]} />
                ))}
              </Pie>
              <Tooltip />
            </PieChart>
          ) : kind === "Scatter" ? (
            <ScatterChart>
              <CartesianGrid strokeDasharray="3 5" />
              <XAxis type="number" dataKey="x" name={p.metric} />
              <YAxis type="number" dataKey="y" name={p.scatterY || "Y"} />
              <Tooltip cursor={{ strokeDasharray: "3 3" }} />
              <Scatter data={p.points} fill="#9b84ff" />
            </ScatterChart>
          ) : kind === "Area" ? (
            <AreaChart data={points}>
              <XAxis dataKey="label" minTickGap={20} />
              <YAxis width={78} />
              <Tooltip />
              <Area
                type="monotone"
                dataKey="value"
                stroke="#a17fff"
                fill="#9c73ff"
                fillOpacity={0.25}
                strokeWidth={2.5}
              />
            </AreaChart>
          ) : kind === "Line" ? (
            <LineChart data={points}>
              <XAxis dataKey="label" />
              <YAxis />
              <Tooltip />
              <Line dataKey="value" stroke="#9b84ff" />
            </LineChart>
          ) : (
            <BarChart data={points}>
              <XAxis dataKey="label" />
              <YAxis />
              <Tooltip />
              <Bar
                dataKey="value"
                fill="#9b84ff"
                onClick={(d) => {
                  if (kind === "Bar") p.onFilter(String(d.label));
                }}
              />
            </BarChart>
          )}
        </ResponsiveContainer>
      )}
    </article>
  );
}

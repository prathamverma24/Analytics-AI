import { useMemo, useState } from "react";
import { geoMercator, geoPath } from "d3-geo";
import atlas from "world-atlas/countries-110m.json";
import { feature } from "topojson-client";
import type { Topology, GeometryCollection } from "topojson-specification";

export type LocationPoint = {
  x: number;
  y: number;
  label: string;
  value: number;
};
const world = atlas as unknown as Topology<{ countries: GeometryCollection }>;
const countries = feature(world, world.objects.countries);
export default function MapPlot({
  points,
  measure,
}: {
  points: LocationPoint[];
  measure: string;
}) {
  const [selected, select] = useState<LocationPoint>();
  const [global, showWorld] = useState(false);
  const { projection, path } = useMemo(() => {
    const projection = geoMercator().clipExtent([
      [0, 0],
      [800, 390],
    ]);
    if (global || !points.length) projection.scale(124).translate([400, 232]);
    else {
      projection.fitExtent(
        [
          [75, 48],
          [725, 340],
        ],
        { type: "MultiPoint", coordinates: points.map((p) => [p.x, p.y]) },
      );
      if (!Number.isFinite(projection.scale()) || projection.scale() > 20000) {
        projection
          .scale(20000)
          .center([points[0].x, points[0].y])
          .translate([400, 195]);
      }
    }
    return { projection, path: geoPath(projection)(countries) || "" };
  }, [global, points]);
  const largest = Math.max(1, ...points.map((p) => Math.abs(p.value)));
  const active = points.includes(selected!) ? selected : points[0];
  return (
    <div className="mapPlot">
      <div className="row">
        <p>
          {active?.label} · {measure}{" "}
          <b>
            {active?.value.toLocaleString("en-IN", {
              maximumFractionDigits: 2,
            })}
          </b>
        </p>
        <button onClick={() => showWorld(!global)}>
          {global ? "Fit locations" : "World view"}
        </button>
      </div>
      <svg
        viewBox="0 0 800 390"
        role="img"
        aria-label={measure + " by location"}
        width="100%"
      >
        <rect width={800} height={390} rx={12} fill="#10101e" />
        <path d={path} fill="#302e4c" stroke="#555371" strokeWidth=".9" />
        {points.map((point, i) => {
          const pos = projection([point.x, point.y]);
          if (!pos) return null;
          const hint =
            point.label + " · " + point.value.toLocaleString("en-IN");
          return (
            <circle
              key={i}
              tabIndex={0}
              aria-label={hint}
              cx={pos[0]}
              cy={pos[1]}
              r={4 + 10 * Math.sqrt(Math.abs(point.value) / largest)}
              onMouseEnter={() => select(point)}
              onFocus={() => select(point)}
              onClick={() => select(point)}
              fill={active === point ? "#6be2d3" : "#ae8afa"}
              fillOpacity=".84"
              stroke="white"
            >
              <title>{hint}</title>
            </circle>
          );
        })}
      </svg>
      <small>Top 500 locations by total · Natural Earth</small>
    </div>
  );
}

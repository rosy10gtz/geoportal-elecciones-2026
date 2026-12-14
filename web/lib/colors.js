export const METRICS = [
  { key: "org", label: "Organización" },
  { key: "participacion", label: "Participación" },
  { key: "pct_pend", label: "Actas pendientes" },
  { key: "margen", label: "Margen" },
];

export const RAMP = {
  participacion: ["#eff6ff", "#bfdbfe", "#60a5fa", "#2563eb", "#1e3a8a"],
  pct_pend: ["#f0fdf4", "#bbf7d0", "#fde68a", "#fb923c", "#dc2626"],
  margen: ["#eff6ff", "#bfdbfe", "#60a5fa", "#2563eb", "#1e3a8a"],
};

const SIN_DATO = "#e2e8f0";

function hexToRgb(h) {
  const s = h.replace("#", "");
  const n = parseInt(
    s.length === 3
      ? s
          .split("")
          .map((c) => c + c)
          .join("")
      : s,
    16
  );
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex([r, g, b]) {
  return (
    "#" +
    [r, g, b]
      .map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0"))
      .join("")
  );
}

export function clamp01(t) {
  if (!Number.isFinite(t)) return 0;
  return Math.max(0, Math.min(1, t));
}

export function rampColor(metric, t) {
  const stops = RAMP[metric] || RAMP.participacion;
  const x = clamp01(t) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(x));
  const f = x - i;
  const a = hexToRgb(stops[i]);
  const b = hexToRgb(stops[i + 1]);
  return rgbToHex([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]);
}

export function metricValue(props, metric) {
  if (!props) return null;
  const v = props[metric];
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

export function normalize(value, min, max) {
  if (value == null) return null;
  if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) return 0.5;
  return clamp01((value - min) / (max - min));
}

export function formatMetric(metric, value) {
  if (value == null) return "Sin dato";
  if (metric === "margen") return `${value.toFixed(1)} pts`;
  if (metric === "participacion" || metric === "pct_pend") return `${value.toFixed(1)} %`;
  return String(value);
}

export function formatNumber(value) {
  if (value == null || !Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("es-EC").format(Math.round(value));
}

export function formatPct(value, digits = 2) {
  if (value == null || !Number.isFinite(value)) return "—";
  return `${value.toFixed(digits).replace(".", ",")} %`;
}

export function mutateProps(props) {
  return props?.sin_datos !== true;
}

export function numericDomain(features, metric) {
  let min = Infinity;
  let max = -Infinity;
  for (const f of features || []) {
    const v = metricValue(f.properties, metric);
    if (v == null) continue;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  if (!Number.isFinite(min)) return { min: 0, max: 1 };
  if (max === min) return { min, max: min + 1 };
  return { min, max };
}

export function buildLegend(features, metric) {
  if (metric === "org") {
    const groups = new Map();
    for (const f of features || []) {
      const p = f.properties || {};
      const label = p.cat || "Sin datos";
      const color = p.color || SIN_DATO;
      if (!groups.has(label)) groups.set(label, { label, color, count: 0 });
      groups.get(label).count += 1;
    }
    return {
      type: "org",
      items: [...groups.values()].sort((a, b) => b.count - a.count),
    };
  }
  const { min, max } = numericDomain(features, metric);
  const stops = RAMP[metric] || RAMP.participacion;
  return {
    type: "ramp",
    color: `linear-gradient(90deg, ${stops.join(", ")})`,
    min,
    max,
    low: formatMetric(metric, min),
    high: formatMetric(metric, max),
    label: METRICS.find((m) => m.key === metric)?.label || metric,
  };
}

export function mapColor(props, metric, domain, selectedId, orgFocus) {
  if (!props) {
    return { fillColor: SIN_DATO, fillOpacity: 0.4, color: "#ffffff", weight: 0.6 };
  }
  const isSelected = props.id === selectedId;

  if (metric === "org") {
    const dimmed = orgFocus && props.org !== orgFocus;
    const base = {
      fillColor: props.color || SIN_DATO,
      fillOpacity: dimmed ? 0.07 : 0.74,
      color: dimmed ? "#cbd5e1" : "#ffffff",
      weight: dimmed ? 0.4 : 0.8,
      opacity: dimmed ? 0.5 : 1,
    };
    if (isSelected) {
      return { ...base, fillOpacity: 0.92, color: "#0f172a", weight: 2.8, opacity: 1 };
    }
    return base;
  }

  const v = metricValue(props, metric);
  if (v == null) {
    const base = { fillColor: SIN_DATO, fillOpacity: 0.55, color: "#ffffff", weight: 0.6, opacity: 1 };
    return isSelected ? { ...base, color: "#0f172a", weight: 2.6 } : base;
  }
  const t = normalize(v, domain.min, domain.max);
  const base = {
    fillColor: rampColor(metric, t),
    fillOpacity: 0.86,
    color: "#ffffff",
    weight: 0.7,
    opacity: 1,
  };
  if (isSelected) {
    return { ...base, color: "#0f172a", weight: 2.8, fillOpacity: 0.95 };
  }
  if (orgFocus) {
    return { ...base, fillOpacity: 0.25, color: "#e2e8f0", weight: 0.4 };
  }
  return base;
}

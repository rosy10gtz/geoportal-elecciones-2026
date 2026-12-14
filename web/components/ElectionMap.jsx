"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { formatMetric, mapColor, metricValue, numericDomain } from "../lib/colors";

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}

function tooltipHtml(props, metric) {
  if (!props) return "";
  const nombre = esc(props.nombre || "Sin nombre");
  const lugar = props.provincia && props.provincia !== props.nombre ? `<span class="muted">${esc(props.provincia)}</span>` : "";

  if (metric === "org") {
    if (props.sin_datos) {
      return `<b>${nombre}</b><br/>${lugar}<br/><span class="muted">Sin datos</span>`;
    }
    return `<b>${nombre}</b><br/>${lugar}<br/>${esc(props.ganador || "Sin datos")}<br/><span class="muted">${esc(
      props.org_corto || props.org || ""
    )} · ${props.porc_1 != null ? Number(props.porc_1).toFixed(1) + " %" : "—"}</span>`;
  }

  const v = metricValue(props, metric);
  return `<b>${nombre}</b><br/>${lugar}<br/><span class="muted">${
    metric === "participacion" ? "Participación" : metric === "pct_pend" ? "Actas pendientes" : "Margen de victoria"
  }:</span> ${esc(formatMetric(metric, v))}`;
}

function boundsOf(data) {
  const box = { minLon: Infinity, minLat: Infinity, maxLon: -Infinity, maxLat: -Infinity };

  function walk(coords) {
    if (!Array.isArray(coords)) return;
    if (typeof coords[0] === "number" && typeof coords[1] === "number") {
      const [lon, lat] = coords;
      if (lon < box.minLon) box.minLon = lon;
      if (lon > box.maxLon) box.maxLon = lon;
      if (lat < box.minLat) box.minLat = lat;
      if (lat > box.maxLat) box.maxLat = lat;
      return;
    }
    for (const c of coords) walk(c);
  }

  for (const f of data?.features || []) {
    const p = f.properties || {};
    if ((p.provincia || p.nombre) === "GALAPAGOS") continue;
    walk(f.geometry?.coordinates);
  }

  if (!Number.isFinite(box.minLon)) return null;
  return [
    [box.minLat, box.minLon],
    [box.maxLat, box.maxLon],
  ];
}

export default function ElectionMap({ data, metric, selectedId, orgFocus, onSelect }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const LRef = useRef(null);
  const layerRef = useRef(null);
  const layersRef = useRef({});
  const fittedRef = useRef(null);
  const [ready, setReady] = useState(false);

  const onSelectRef = useRef(onSelect);
  const metricRef = useRef(metric);
  const styleRef = useRef(() => ({}));

  const domain = useMemo(() => numericDomain(data?.features, metric), [data, metric]);

  onSelectRef.current = onSelect;
  metricRef.current = metric;
  styleRef.current = (props) => mapColor(props, metric, domain, selectedId, orgFocus);

  useEffect(() => {
    let alive = true;
    let map = null;
    let observer = null;

    (async () => {
      const mod = await import("leaflet");
      const L = mod.default;
      if (!alive || !containerRef.current) return;

      LRef.current = L;
      map = L.map(containerRef.current, {
        zoomControl: true,
        minZoom: 5,
        maxZoom: 14,
        preferCanvas: true,
        worldCopyJump: false,
      });
      map.setView([-1.7, -78.4], 7);

      L.tileLayer("https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png", {
        subdomains: "abcd",
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
      }).addTo(map);

      map.attributionControl.setPrefix(false);
      map.on("click", () => {
        if (onSelectRef.current) onSelectRef.current(null);
      });

      mapRef.current = map;
      requestAnimationFrame(() => {
        if (mapRef.current) mapRef.current.invalidateSize();
      });

      if (typeof ResizeObserver !== "undefined") {
        observer = new ResizeObserver(() => {
          if (mapRef.current) mapRef.current.invalidateSize();
        });
        observer.observe(containerRef.current);
      }

      setReady(true);
    })();

    return () => {
      alive = false;
      if (observer) observer.disconnect();
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
      LRef.current = null;
      layerRef.current = null;
      layersRef.current = {};
      setReady(false);
    };
  }, []);

  useEffect(() => {
    if (!ready || !data || !LRef.current) return;
    const L = LRef.current;
    const map = mapRef.current;
    if (!map) return;

    if (layerRef.current) {
      map.removeLayer(layerRef.current);
      layerRef.current = null;
    }
    layersRef.current = {};

    const layer = L.geoJSON(data, {
      style: (feature) => styleRef.current(feature.properties),
      onEachFeature: (feature, l) => {
        const props = feature.properties || {};
        layersRef.current[props.id] = l;
        l.options.bubblingMouseEvents = false;

        l.on("click", (event) => {
          L.DomEvent.stopPropagation(event);
          if (onSelectRef.current) onSelectRef.current(props.id);
        });

        l.bindTooltip(tooltipHtml(props, metricRef.current), {
          sticky: true,
          className: "tt",
          direction: "top",
          opacity: 1,
        });

        l.on("mouseover", () => l.setStyle({ weight: 2.2, color: "#0f172a" }));
        l.on("mouseout", () => l.setStyle(styleRef.current(props)));
      },
    }).addTo(map);

    layerRef.current = layer;

    const key = data.metadata?.key || "capa";
    if (fittedRef.current !== key) {
      const bounds = boundsOf(data);
      if (bounds) map.fitBounds(bounds, { padding: [18, 18], maxZoom: 9 });
      fittedRef.current = key;
    }
  }, [ready, data]);

  useEffect(() => {
    if (!ready || !layerRef.current) return;
    for (const [id, l] of Object.entries(layersRef.current)) {
      const props = l.feature?.properties || {};
      l.setStyle(styleRef.current(props));
      l.setTooltipContent(tooltipHtml(props, metric));
      if (id === selectedId && l.bringToFront) l.bringToFront();
    }
  }, [ready, data, metric, selectedId, orgFocus, domain]);

  return <div className="map" ref={containerRef} aria-label="Mapa interactivo de resultados electorales" />;
}

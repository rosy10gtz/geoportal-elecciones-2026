"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ElectionMap from "./ElectionMap";
import MasVotados from "./MasVotados";
import {
  METRICS,
  buildLegend,
  formatMetric,
  formatNumber,
  formatPct,
} from "../lib/colors";

const BASE = (process.env.NEXT_PUBLIC_BASE_PATH || "").replace(/\/+$/, "");
const DEFAULT_KEY = "alcalde_canton";

async function getJson(file) {
  const res = await fetch(`${BASE}/data/${file}`);
  if (!res.ok) throw new Error(`No se pudo cargar ${file} (HTTP ${res.status})`);
  return res.json();
}

function formatPts(value) {
  if (value == null || !Number.isFinite(value)) return "—";
  const digits = Math.abs(value) < 1 ? 2 : 1;
  return `${value.toFixed(digits).replace(".", ",")} pts`;
}

function Kpi({ label, value, sub, small = false }) {
  return (
    <div className="kpi">
      <div className="kpi-label">{label}</div>
      <div className={`kpi-value${small ? " small" : ""}`} title={typeof value === "string" ? value : undefined}>
        {value}
      </div>
      <div className="kpi-sub" title={typeof sub === "string" ? sub : undefined}>
        {sub}
      </div>
    </div>
  );
}

function Legend({ features, metric }) {
  const legend = useMemo(() => buildLegend(features, metric), [features, metric]);

  if (legend.type === "org") {
    return (
      <div className="legend">
        <span className="legend-title">Ganador</span>
        {legend.items.map((item) => (
          <span className="legend-item" key={item.label} title={`${item.label}: ${item.count} territorios`}>
            <span className="legend-dot" style={{ background: item.color }} />
            {item.label}
            <span className="legend-count">{item.count}</span>
          </span>
        ))}
      </div>
    );
  }

  return (
    <div className="legend">
      <span className="legend-title">{legend.label}</span>
      <div className="legend-scale">
        <span className="legend-ends">{legend.low}</span>
        <span className="legend-ramp" style={{ background: legend.color }} />
        <span className="legend-ends">{legend.high}</span>
      </div>
    </div>
  );
}

function SortTh({ col, label, sort, onSort, num = false, className = "" }) {
  const active = sort.key === col;
  const arrow = active ? (sort.dir === "asc" ? " ↑" : " ↓") : "";
  return (
    <th
      scope="col"
      className={`sortable${num ? " num" : ""}${className ? " " + className : ""}`}
      onClick={() => onSort(col)}
      aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
      title={`Ordenar por ${label}`}
    >
      {label}
      {arrow}
    </th>
  );
}

export default function Dashboard() {
  const [catalogo, setCatalogo] = useState(null);
  const [cache, setCache] = useState({});
  const [key, setKey] = useState(DEFAULT_KEY);
  const [vista, setVista] = useState("resultados");
  const [metric, setMetric] = useState("org");
  const [selectedId, setSelectedId] = useState(null);
  const [orgFocus, setOrgFocus] = useState(null);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState({ key: "votos", dir: "desc" });
  const [orgSort, setOrgSort] = useState("territorios");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const cacheRef = useRef({});
  const pendientesRef = useRef({});
  const seleccionPendienteRef = useRef(null);

  const cargarDignidad = useCallback(async (dignidad) => {
    if (cacheRef.current[dignidad]) return cacheRef.current[dignidad];
    if (pendientesRef.current[dignidad]) return pendientesRef.current[dignidad];
    const promesa = (async () => {
      const [mapa, tops, detalle, orgs, resumen] = await Promise.all([
        getJson(`mapa_${dignidad}.geojson`),
        getJson(`tops_${dignidad}.json`),
        getJson(`detalle_${dignidad}.json`),
        getJson(`organizaciones_${dignidad}.json`),
        getJson(`resumen_${dignidad}.json`),
      ]);
      const paquete = { mapa, tops, detalle, orgs, resumen };
      cacheRef.current[dignidad] = paquete;
      setCache({ ...cacheRef.current });
      return paquete;
    })();
    pendientesRef.current[dignidad] = promesa;
    try {
      return await promesa;
    } finally {
      delete pendientesRef.current[dignidad];
    }
  }, []);

  useEffect(() => {
    let alive = true;
    getJson("catalogo.json")
      .then((c) => {
        if (alive) setCatalogo(c);
      })
      .catch((e) => {
        if (alive) {
          setError(e.message);
          setLoading(false);
        }
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    let alive = true;
    if (cacheRef.current[key]) {
      setLoading(false);
      setError(null);
      return;
    }
    setLoading(true);
    setError(null);
    cargarDignidad(key)
      .then(() => {
        if (alive) setLoading(false);
      })
      .catch((e) => {
        if (!alive) return;
        setError(e.message);
        setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [key, cargarDignidad]);

  // La pestaña "Más votados" compara alcaldes y prefectos: carga ambas dignidades.
  useEffect(() => {
    if (vista !== "mas_votados" || !catalogo) return;
    const claves = Object.keys(catalogo.dignidades || {});
    claves.forEach((dignidad) => {
      if (!cacheRef.current[dignidad]) cargarDignidad(dignidad).catch(() => {});
    });
  }, [vista, catalogo, cargarDignidad]);

  useEffect(() => {
    const pendiente = seleccionPendienteRef.current;
    seleccionPendienteRef.current = null;
    setSelectedId(pendiente ?? null);
    setOrgFocus(null);
    setSearch("");
    setSort({ key: "votos", dir: "desc" });
    setOrgSort("territorios");
    setMetric("org");
  }, [key]);

  const current = cache[key];
  const tops = current?.tops || [];
  const detalle = current?.detalle || {};
  const orgs = current?.orgs || [];
  const resumen = current?.resumen;
  const features = current?.mapa?.features || [];
  const selected = selectedId ? detalle[selectedId] || null : null;
  const isCanton = current?.mapa?.metadata?.nivel === "CANTON";
  const nivelLabel = isCanton ? "cantón" : "provincia";
  const seatsLabel = isCanton ? "Alcaldías" : "Provincias";

  const select = useCallback((id) => {
    setSelectedId(id);
    if (id && typeof window !== "undefined" && window.matchMedia("(max-width: 980px)").matches) {
      document.getElementById("mapa")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, []);

  const abrirEnMapa = useCallback(
    (dignidad, id) => {
      setVista("resultados");
      if (dignidad !== key) {
        seleccionPendienteRef.current = id;
        setKey(dignidad);
      } else {
        setSelectedId(id);
      }
      if (typeof window !== "undefined") {
        setTimeout(() => {
          document.getElementById("mapa")?.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 60);
      }
    },
    [key]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const rows = q
      ? tops.filter((t) =>
          [t.territorio, t.provincia, t.ganador, t.org, t.org_corto, t.segundo, t.org2]
            .some((v) => String(v ?? "").toLowerCase().includes(q))
        )
      : tops;

    const dir = sort.dir === "asc" ? 1 : -1;
    const textCols = new Set(["territorio", "provincia", "org_corto", "ganador"]);

    return [...rows].sort((a, b) => {
      const va = a[sort.key];
      const vb = b[sort.key];
      if (va == null && vb == null) return 0;
      if (va == null) return 1;
      if (vb == null) return -1;
      if (textCols.has(sort.key)) {
        return String(va).localeCompare(String(vb), "es") * dir;
      }
      return (Number(va) - Number(vb)) * dir;
    });
  }, [tops, search, sort]);

  const orgRows = useMemo(() => {
    const arr = [...orgs];
    if (orgSort === "votos") {
      arr.sort((a, b) => (b.votos || 0) - (a.votos || 0) || (b.territorios || 0) - (a.territorios || 0));
    } else {
      arr.sort((a, b) => (b.territorios || 0) - (a.territorios || 0) || (b.votos || 0) - (a.votos || 0));
    }
    return arr;
  }, [orgs, orgSort]);

  const closeRaces = useMemo(
    () => [...tops].filter((t) => t.margen != null).sort((a, b) => a.margen - b.margen).slice(0, 8),
    [tops]
  );

  const topVotes = useMemo(
    () => [...tops].sort((a, b) => (b.votos || 0) - (a.votos || 0)).slice(0, 5),
    [tops]
  );

  function toggleSort(col) {
    setSort((s) => {
      if (s.key === col) return { key: col, dir: s.dir === "asc" ? "desc" : "asc" };
      const numeric = ["votos", "porc", "margen", "participacion", "pct_pend"].includes(col);
      return { key: col, dir: numeric ? "desc" : "asc" };
    });
  }

  const tabKeys = catalogo ? Object.keys(catalogo.dignidades) : [];
  const datosPorDignidad = useMemo(() => {
    const salida = {};
    for (const [dignidad, paquete] of Object.entries(cache)) {
      salida[dignidad] = paquete?.tops || [];
    }
    return salida;
  }, [cache]);
  const cargandoMasVotados =
    !!catalogo && tabKeys.some((dignidad) => !cache[dignidad]);
  const leader = resumen?.org_top;
  const tabTitle = catalogo?.dignidades?.[key]?.titulo || "Resultados";
  const mapNote =
    key === "prefecto_provincia"
      ? "23 provincias · Galápagos no elige prefecto"
      : resumen && `${resumen.con_poligono} de ${resumen.territorios} cantones con polígono`;

  const maxCandPct = selected?.candidatos?.length
    ? Math.max(...selected.candidatos.map((c) => c.porcentaje || 0), 0.0001)
    : 1;

  return (
    <div>
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <div className="brand-mark">GE</div>
            <div>
              <h1>Geoportal electoral · Ecuador 2026</h1>
              <p>Alcaldes por cantón y prefectos por provincia</p>
            </div>
          </div>
          <div className="topbar-meta">
            <span className="pill live">
              <span className="dot" />
              Resultados preliminares
            </span>
            {catalogo?.almacenamiento === "postgis" && (
              <span className="pill db" title="Los datos se leen de la base PostGIS local">
                PostGIS local
              </span>
            )}
            {catalogo?.corte && <span className="pill">Corte CNE: {catalogo.corte}</span>}
            <a
              className="pill"
              href={catalogo?.fuente_url || "https://elecciones.cne.gob.ec/"}
              target="_blank"
              rel="noreferrer"
            >
              Fuente: CNE ↗
            </a>
          </div>
        </div>
      </header>

      <main className="wrap">
        <section className="hero">
          <div>
            <h2>{catalogo?.titulo || "Elecciones Seccionales 2026"}</h2>
            <p>
              {catalogo?.subtitulo || "Visualiza los ganadores y las organizaciones políticas."} Explora el mapa,
              consulta el detalle de cada territorio y compara los resultados por organización.
            </p>
          </div>
          {tabKeys.length > 0 && (
            <div className="tabs" role="tablist" aria-label="Vistas">
              {tabKeys.map((k) => {
                const activo = vista === "resultados" && key === k;
                return (
                  <button
                    key={k}
                    role="tab"
                    aria-selected={activo}
                    className={`tab${activo ? " active" : ""}`}
                    onClick={() => {
                      setVista("resultados");
                      setKey(k);
                    }}
                  >
                    {catalogo.dignidades[k].titulo}
                  </button>
                );
              })}
              <button
                role="tab"
                aria-selected={vista === "mas_votados"}
                className={`tab${vista === "mas_votados" ? " active" : ""}`}
                onClick={() => setVista("mas_votados")}
              >
                Más votados
              </button>
            </div>
          )}
        </section>

        {error ? (
          <div className="card">
            <div className="empty">
              <p>
                <strong>No se pudieron cargar los datos.</strong>
              </p>
              <p>{error}</p>
              <p>
                Revisa la conexión <code>DATABASE_URL</code> de PostGIS o los archivos en{" "}
                <code>web/public/data</code>, y abre el sitio con <code>npm run dev</code> (no uses{" "}
                <code>file://</code>).
              </p>
            </div>
          </div>
        ) : (
          <>
            <div hidden={vista !== "resultados"}>
              {!catalogo || !current || (loading && !current) ? (
                <div className="card">
                  <div className="loading" style={{ minHeight: 320 }}>
                    <div>
                      <div className="spinner" />
                      Cargando resultados…
                    </div>
                  </div>
                </div>
              ) : (
                <>
            <section className="kpis">
              <Kpi
                label="Territorios"
                value={formatNumber(resumen.territorios)}
                sub={`${resumen.con_poligono} con polígono`}
              />
              <Kpi
                label="Electores"
                value={formatNumber(resumen.electores)}
                sub={`${formatNumber(resumen.sufragantes)} sufragantes`}
              />
              <Kpi
                label="Participación"
                value={formatPct(resumen.participacion, 2)}
                sub="sufragantes / electores"
              />
              <Kpi
                label="Actas pendientes"
                value={formatPct(resumen.pct_actas_pendientes, 2)}
                sub={`${formatNumber(resumen.actas_pendientes)} actas`}
              />
              <Kpi
                label="Organización líder"
                value={leader?.org_corto || "—"}
                sub={
                  leader
                    ? `${leader.territorios} ${isCanton ? "alcaldías" : "provincias"} · ${formatPct(
                        leader.porcentaje,
                        1
                      )} de votos`
                    : "sin datos"
                }
                small
              />
            </section>

            <section className="layout-main">
              <div className="card map-card" id="mapa">
                <div className="map-head">
                  <div className="map-head-left">
                    <h3 className="card-title">{tabTitle}</h3>
                    <div className="map-subrow">
                      <p className="card-sub" style={{ margin: 0 }}>
                        Color por {METRICS.find((m) => m.key === metric)?.label.toLowerCase()} · haz clic en un{" "}
                        {nivelLabel}
                      </p>
                      {orgFocus && (
                        <span className="chip">
                          {orgFocus.split(",")[0].slice(0, 28)}
                          <button onClick={() => setOrgFocus(null)} aria-label="Quitar filtro">
                            ×
                          </button>
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="segmented" role="group" aria-label="Métrica del mapa">
                    {METRICS.map((m) => (
                      <button
                        key={m.key}
                        className={`seg${metric === m.key ? " active" : ""}`}
                        onClick={() => setMetric(m.key)}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="map-shell">
                  <ElectionMap
                    data={current.mapa}
                    metric={metric}
                    selectedId={selectedId}
                    orgFocus={orgFocus}
                    onSelect={select}
                  />
                  <div className="map-note">{mapNote}</div>
                  <div className="map-hint">
                    Galápagos queda fuera del encuadre inicial. Usa la rueda o los botones para acercar.
                  </div>
                </div>

                <Legend features={features} metric={metric} />
              </div>

              <aside className="card detail" aria-live="polite">
                {selected ? (
                  <>
                    <div className="detail-head">
                      <div>
                        <h3>{selected.territorio}</h3>
                        <div className="prov">{selected.provincia}</div>
                      </div>
                      <button className="icon-btn" onClick={() => setSelectedId(null)} aria-label="Cerrar detalle">
                        ×
                      </button>
                    </div>
                    <div className="detail-scroll">
                      {!selected.con_poligono && (
                        <div className="detail-note">
                          Este territorio no tiene polígono en la cartografía; el resultado se muestra solo en la
                          tabla.
                        </div>
                      )}

                      <div className="winner-box">
                        <span className="org-badge" title={selected.org || ""}>
                          <span className="swatch" style={{ background: selected.color }} />
                          {selected.org_corto || selected.org || "Sin organización"}
                        </span>
                        <div className="winner-name">{selected.ganador || "Sin datos"}</div>
                        <div className="winner-line">
                          <span className="winner-votes">{formatNumber(selected.votos_1)}</span>
                          <span className="winner-pct">{formatPct(selected.porc_1)}</span>
                          <span style={{ color: "var(--muted)", fontSize: 11.5 }}>votos válidos</span>
                        </div>
                      </div>

                      <div className="stat-grid">
                        <div className="stat">
                          <div className="k">Segundo lugar</div>
                          <div className="v" title={selected.segundo || ""}>
                            {selected.segundo || "—"}
                          </div>
                        </div>
                        <div className="stat">
                          <div className="k">Margen</div>
                          <div className="v">{formatPts(selected.margen)}</div>
                        </div>
                        <div className="stat">
                          <div className="k">Participación</div>
                          <div className="v">{formatPct(selected.participacion, 2)}</div>
                        </div>
                        <div className="stat">
                          <div className="k">Actas pendientes</div>
                          <div className="v">{formatPct(selected.pct_pend, 2)}</div>
                        </div>
                        <div className="stat">
                          <div className="k">Electores</div>
                          <div className="v">{formatNumber(selected.electores)}</div>
                        </div>
                        <div className="stat">
                          <div className="k">Sufragantes</div>
                          <div className="v">{formatNumber(selected.sufragantes)}</div>
                        </div>
                        <div className="stat">
                          <div className="k">Votos válidos</div>
                          <div className="v">{formatNumber(selected.votos_validos)}</div>
                        </div>
                        <div className="stat">
                          <div className="k">Nulos / blancos</div>
                          <div className="v">
                            {formatNumber(selected.nulos)} / {formatNumber(selected.blancos)}
                          </div>
                        </div>
                      </div>

                      <div className="cand-title">
                        <span>Candidatos</span>
                        <span>{selected.candidatos?.length || 0}</span>
                      </div>
                      <div className="cand-list">
                        {(selected.candidatos || []).map((c) => (
                          <div className="cand" key={`${c.puesto}-${c.candidato}`}>
                            <div className="cand-rank">{c.puesto}</div>
                            <div>
                              <div className="cand-top">
                                <span className="cand-name" title={c.candidato}>
                                  {c.candidato}
                                </span>
                                <span className="cand-pct">{formatPct(c.porcentaje)}</span>
                              </div>
                              <div className="cand-org" title={c.organizacion}>
                                {c.org_corto}
                                {c.listas && c.listas !== "0" ? ` · lista ${c.listas}` : ""}
                              </div>
                              <div className="cand-bar">
                                <span
                                  style={{
                                    width: `${Math.max(2, ((c.porcentaje || 0) / maxCandPct) * 100)}%`,
                                    background: c.color,
                                  }}
                                />
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="detail-note">
                        Resultados preliminares. Corte CNE: {selected.corte_cne || "sin fecha"}.
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="detail-empty">
                    <h3>Explora el mapa</h3>
                    <p>
                      Haz clic en un {nivelLabel} para ver al ganador, el margen y todos los candidatos. También puedes
                      seleccionar una fila de la tabla.
                    </p>
                    <div className="cand-title">
                      <span>Más votos</span>
                      <span>{isCanton ? "cantones" : "provincias"}</span>
                    </div>
                    <div className="mini-list">
                      {topVotes.map((t, i) => (
                        <button className="mini-row" key={t.id} onClick={() => select(t.id)}>
                          <span className="mini-rank">{i + 1}</span>
                          <span className="mini-body">
                            <span className="mini-name">{t.territorio}</span>
                            <span className="mini-sub">
                              {t.ganador} · {formatPct(t.porc)} · {t.org_corto}
                            </span>
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </aside>
            </section>

            <section className="layout-lower">
              <div className="card">
                <div className="card-head">
                  <div>
                    <h3 className="card-title">Organizaciones políticas</h3>
                    <p className="card-sub">
                      {seatsLabel} ganadas y porcentaje de votos válidos · clic para resaltar en el mapa
                    </p>
                  </div>
                  <div className="segmented" role="group" aria-label="Orden de organizaciones">
                    <button
                      className={`seg${orgSort === "territorios" ? " active" : ""}`}
                      onClick={() => setOrgSort("territorios")}
                    >
                      {seatsLabel}
                    </button>
                    <button
                      className={`seg${orgSort === "votos" ? " active" : ""}`}
                      onClick={() => setOrgSort("votos")}
                    >
                      Votos
                    </button>
                  </div>
                </div>
                <div className="list">
                  {orgRows.slice(0, 30).map((o) => {
                    const active = orgFocus === o.org;
                    return (
                      <button
                        key={o.org}
                        className={`org-row${active ? " active" : ""}`}
                        onClick={() => setOrgFocus(active ? null : o.org)}
                        disabled={!o.territorios}
                        title={o.org}
                      >
                        <span className="org-swatch" style={{ background: o.color }} />
                        <span className="org-main">
                          <span className="org-name">{o.org_corto}</span>
                          <span className="org-full">{o.org}</span>
                        </span>
                        <span className="org-seats">{o.territorios}</span>
                        <span className="org-votes">{formatPct(o.porcentaje, 1)}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="list-foot">
                  {orgs.length} organizaciones en total · mostrando el top 30
                </div>
              </div>

              <div className="card">
                <div className="card-head">
                  <div>
                    <h3 className="card-title">Carreras más reñidas</h3>
                    <p className="card-sub">
                      Menor diferencia entre el primero y el segundo · haz clic para ver el detalle
                    </p>
                  </div>
                </div>
                <div className="list">
                  {closeRaces.map((t) => (
                    <button className="race" key={t.id} onClick={() => select(t.id)}>
                      <span>
                        <span className="race-name">{t.territorio}</span>
                        <span className="race-sub">
                          {t.ganador} ({formatPct(t.porc, 1)}) · 2.º {t.segundo} ({formatPct(t.porc2, 1)})
                        </span>
                      </span>
                      <span className="race-margin">
                        <b>{formatPts(t.margen)}</b>
                        <span>diferencia</span>
                      </span>
                    </button>
                  ))}
                </div>
                <div className="list-foot">
                  {resumen.renidas_2} territorios con margen menor a 2 puntos · {resumen.renidas_5} con menos de 5
                </div>
              </div>
            </section>

            <section className="card table-card">
              <div className="card-head">
                <div>
                  <h3 className="card-title">Todos los territorios</h3>
                  <p className="card-sub">
                    Ganador, organización, margen y participación · ordena haciendo clic en los encabezados
                  </p>
                </div>
                <div className="table-tools">
                  <div className="search">
                    <span className="ico">⌕</span>
                    <input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder={`Buscar ${nivelLabel}, ganador u organización…`}
                      aria-label="Buscar territorio"
                    />
                  </div>
                  <span className="count">
                    {filtered.length} de {tops.length}
                  </span>
                </div>
              </div>

              <div className="table-wrap">
                <table className="data">
                  <thead>
                    <tr>
                      <SortTh col="territorio" label={isCanton ? "Cantón" : "Provincia"} sort={sort} onSort={toggleSort} />
                      <th scope="col">Ganador</th>
                      <th scope="col">Organización</th>
                      <SortTh col="votos" label="Votos" sort={sort} onSort={toggleSort} num />
                      <SortTh col="porc" label="%" sort={sort} onSort={toggleSort} num />
                      <SortTh col="margen" label="Margen" sort={sort} onSort={toggleSort} num />
                      <SortTh
                        col="participacion"
                        label="Participación"
                        sort={sort}
                        onSort={toggleSort}
                        num
                        className="hide-sm"
                      />
                      <SortTh
                        col="pct_pend"
                        label="Actas pend."
                        sort={sort}
                        onSort={toggleSort}
                        num
                        className="hide-sm"
                      />
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((t) => {
                      const pend = t.pct_pend;
                      const pendClass = pend == null ? "neutral" : pend === 0 ? "ok" : pend < 5 ? "neutral" : pend < 20 ? "warn" : "bad";
                      return (
                        <tr
                          key={t.id}
                          className={selectedId === t.id ? "selected" : ""}
                          onClick={() => select(t.id)}
                        >
                          <td>
                            <div className="t-name" title={t.territorio}>
                              {t.territorio}
                              {!t.con_poligono && <span className="no-poly">sin polígono</span>}
                            </div>
                            <div className="t-prov">{t.provincia}</div>
                          </td>
                          <td>
                            <div className="cell-winner" title={t.ganador || ""}>
                              {t.ganador || "—"}
                            </div>
                          </td>
                          <td>
                            <div className="cell-org" title={t.org || ""}>
                              <span className="dot" style={{ background: t.color }} />
                              <span>{t.org_corto || t.org || "—"}</span>
                            </div>
                          </td>
                          <td className="num">{formatNumber(t.votos)}</td>
                          <td className="num">
                            <span className="pct-strong">{formatPct(t.porc)}</span>
                          </td>
                          <td className="num">{formatPts(t.margen)}</td>
                          <td className="num hide-sm">{formatPct(t.participacion, 1)}</td>
                          <td className="num hide-sm">
                            <span className={`tag ${pendClass}`}>{formatPct(pend, 1)}</span>
                          </td>
                        </tr>
                      );
                    })}
                    {filtered.length === 0 && (
                      <tr>
                        <td colSpan={8}>
                          <div className="empty">No hay territorios que coincidan con la búsqueda.</div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <div className="list-foot">
                Fuente: {catalogo.fuente}. Datos preliminares del {catalogo.corte}. No incluye todas las dignidades.
              </div>
            </section>
                </>
              )}
            </div>
            {vista === "mas_votados" && catalogo && (
              <MasVotados
                catalogo={catalogo}
                datos={datosPorDignidad}
                cargando={cargandoMasVotados}
                error={null}
                onAbrir={abrirEnMapa}
              />
            )}
          </>
        )}

        <footer className="footer">
          <p>
            <strong>Notas de datos:</strong> resultados preliminares del CNE. 221 de 222 cantones tienen polígono
            (falta Sevilla Don Bosco). Galápagos no elige prefecto. Los porcentajes pueden variar con el escrutinio
            final. Las alianzas se muestran con el nombre registrado por el CNE.
          </p>
          <p>
            <a href="https://elecciones.cne.gob.ec/" target="_blank" rel="noreferrer">
              CNE
            </a>{" "}
            · Geoportal local con Next.js y Leaflet
          </p>
        </footer>
      </main>
    </div>
  );
}

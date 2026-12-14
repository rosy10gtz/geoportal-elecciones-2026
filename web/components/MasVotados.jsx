"use client";

import { useMemo, useState } from "react";
import { formatNumber, formatPct } from "../lib/colors";

function formatPts(value) {
  if (value == null || !Number.isFinite(value)) return "—";
  return `${value.toFixed(1).replace(".", ",")} pts`;
}

function etiquetaDignidad(dignidad) {
  return dignidad?.nivel === "CANTON" ? "Alcaldes" : "Prefectos";
}

function Lider({ fila, etiqueta, cargando }) {
  if (!fila) {
    return (
      <article className="podium-card podium-empty">
        <div className="podium-kicker">{etiqueta}</div>
        <p>{cargando ? "Cargando…" : "Sin datos disponibles."}</p>
      </article>
    );
  }

  return (
    <article className="podium-card" style={{ "--org": fila.color || "#0d9488" }}>
      <div className="podium-rank" aria-hidden="true">
        1
      </div>
      <div className="podium-kicker">{etiqueta}</div>
      <h3 className="podium-name">{fila.ganador}</h3>
      <p className="podium-place">
        {fila.territorio}
        {fila.provincia && fila.provincia !== fila.territorio ? ` · ${fila.provincia}` : ""}
      </p>
      <span className="org-badge" title={fila.org || ""}>
        <span className="swatch" style={{ background: fila.color }} />
        {fila.org_corto || fila.org || "Sin organización"}
      </span>
      <div className="podium-votes">
        <strong>{formatNumber(fila.votos)}</strong>
        <span>votos</span>
        <em>{formatPct(fila.porc)}</em>
      </div>
      <div className="podium-meta">
        <span>
          <b>Margen</b>
          {formatPts(fila.margen)}
        </span>
        <span>
          <b>Participación</b>
          {formatPct(fila.participacion, 1)}
        </span>
        <span>
          <b>Electores</b>
          {formatNumber(fila.electores)}
        </span>
      </div>
    </article>
  );
}

export default function MasVotados({ catalogo, datos, cargando, error, onAbrir }) {
  const dignidades = catalogo?.dignidades || {};
  const claves = Object.keys(dignidades);
  const claveAlcalde = claves.find((k) => dignidades[k].nivel === "CANTON") || claves[0];
  const clavePrefecto = claves.find((k) => dignidades[k].nivel === "PROVINCIA") || claves[1];

  const [rankingKey, setRankingKey] = useState(claveAlcalde || "");
  const activo = dignidades[rankingKey] ? rankingKey : claveAlcalde || claves[0];

  function primero(key) {
    const filas = datos?.[key] || [];
    return (
      [...filas]
        .filter((f) => f.ganador && f.votos != null)
        .sort((a, b) => (b.votos || 0) - (a.votos || 0))[0] || null
    );
  }

  const alcalde = primero(claveAlcalde);
  const prefecto = primero(clavePrefecto);

  const filas = useMemo(
    () =>
      [...(datos?.[activo] || [])]
        .filter((f) => f.ganador && f.votos != null)
        .sort((a, b) => (b.votos || 0) - (a.votos || 0)),
    [datos, activo]
  );

  const nivel = dignidades[activo]?.nivel === "CANTON" ? "cantón" : "provincia";
  const sinDatos = !cargando && !filas.length;

  return (
    <section className="mas-votados" aria-label="Ganadores con más votos">
      <div className="podium">
        <Lider fila={alcalde} etiqueta="Alcalde más votado" cargando={cargando} />
        <Lider fila={prefecto} etiqueta="Prefecto más votado" cargando={cargando} />
      </div>

      {error ? (
        <div className="card">
          <div className="empty">{error}</div>
        </div>
      ) : (
        <div className="card ranking-card">
          <div className="card-head">
            <div>
              <h3 className="card-title">Ranking por votos absolutos</h3>
              <p className="card-sub">
                Ganadores ordenados por cantidad de votos · haz clic en una fila para abrir el detalle en el mapa
              </p>
            </div>
            <div className="segmented" role="group" aria-label="Dignidad del ranking">
              {claves.map((k) => (
                <button
                  key={k}
                  className={`seg${activo === k ? " active" : ""}`}
                  onClick={() => setRankingKey(k)}
                >
                  {etiquetaDignidad(dignidades[k])}
                </button>
              ))}
            </div>
          </div>

          {cargando ? (
            <div className="loading" style={{ minHeight: 260 }}>
              <div>
                <div className="spinner" />
                Cargando ranking…
              </div>
            </div>
          ) : sinDatos ? (
            <div className="empty">No hay datos para esta dignidad.</div>
          ) : (
            <div className="table-wrap ranking-wrap">
              <table className="data ranking-table">
                <thead>
                  <tr>
                    <th scope="col" className="rank-cell">
                      #
                    </th>
                    <th scope="col">Ganador</th>
                    <th scope="col">{nivel === "cantón" ? "Cantón" : "Provincia"}</th>
                    <th scope="col">Organización</th>
                    <th scope="col" className="num">
                      Votos
                    </th>
                    <th scope="col" className="num">
                      % válidos
                    </th>
                    <th scope="col" className="num">
                      Margen
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filas.slice(0, 25).map((f, i) => (
                    <tr key={f.id} onClick={() => onAbrir?.(activo, f.id)} title="Ver en el mapa">
                      <td className="rank-cell">
                        <span className={`rank-badge r${i + 1}`}>{i + 1}</span>
                      </td>
                      <td>
                        <div className="t-name" title={f.ganador}>
                          {f.ganador}
                        </div>
                      </td>
                      <td>
                        <div className="t-name" title={f.territorio}>
                          {f.territorio}
                        </div>
                        {f.provincia && f.provincia !== f.territorio && (
                          <div className="t-prov">{f.provincia}</div>
                        )}
                      </td>
                      <td>
                        <div className="cell-org" title={f.org || ""}>
                          <span className="dot" style={{ background: f.color }} />
                          <span>{f.org_corto || f.org || "—"}</span>
                        </div>
                      </td>
                      <td className="num ranking-votos">{formatNumber(f.votos)}</td>
                      <td className="num">
                        <span className="pct-strong">{formatPct(f.porc)}</span>
                      </td>
                      <td className="num">{formatPts(f.margen)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="list-foot">
            Mostrando {Math.min(25, filas.length)} de {filas.length} {nivel === "cantón" ? "cantones" : "provincias"}.
            Los votos absolutos dependen del tamaño del padrón electoral de cada territorio.
          </div>
        </div>
      )}
    </section>
  );
}

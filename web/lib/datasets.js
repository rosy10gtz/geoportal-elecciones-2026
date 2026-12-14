import { consultar } from "./db";
import { orgColor, shortOrg } from "./orgs";

/**
 * Construye en el servidor los mismos conjuntos que genera
 * scripts/generar_datos_web.py, pero leyendo desde PostGIS.
 * Así el dashboard puede usar la base local y, si no está disponible,
 * caer a los archivos estáticos de web/public/data.
 */

const DIGNIDADES = {
  alcalde_canton: {
    cod: 18,
    nivel: "CANTON",
    dignidad: "Alcalde",
    titulo: "Alcaldes por cantón",
    capa: "cantones",
    nota: "221 de 222 cantones tienen polígono: Sevilla Don Bosco no está en la cartografía.",
  },
  prefecto_provincia: {
    cod: 17,
    nivel: "PROVINCIA",
    dignidad: "Prefecto",
    titulo: "Prefectos por provincia",
    capa: "provincias",
    nota: "23 provincias con elección de prefecto. Galápagos no elige prefecto.",
  },
};

const CATALOGO = {
  titulo: "Elecciones Seccionales 2026",
  subtitulo: "Alcaldes y prefectos · resultados preliminares",
  fuente: "Consejo Nacional Electoral (CNE)",
  fuente_url: "https://elecciones.cne.gob.ec/",
  corte: "1 de diciembre de 2026, 08:55",
  nota: "Resultados preliminares. No incluye todas las dignidades.",
  almacenamiento: "postgis",
};

export const ARCHIVOS = [
  "catalogo.json",
  "mapa_alcalde_canton.geojson",
  "mapa_prefecto_provincia.geojson",
  "tops_alcalde_canton.json",
  "tops_prefecto_provincia.json",
  "detalle_alcalde_canton.json",
  "detalle_prefecto_provincia.json",
  "organizaciones_alcalde_canton.json",
  "organizaciones_prefecto_provincia.json",
  "resumen_alcalde_canton.json",
  "resumen_prefecto_provincia.json",
];

function redondear(valor) {
  return Math.round(valor * 100) / 100;
}

function aNumero(valor) {
  if (valor == null || valor === "") return null;
  const numero = Number(valor);
  if (!Number.isFinite(numero)) return null;
  return redondear(numero);
}

function aEntero(valor) {
  const numero = aNumero(valor);
  return numero == null ? null : Math.round(numero);
}

function pctPendientes(t) {
  const pendientes = aNumero(t.actas_pendientes) || 0;
  const total = (aNumero(t.actas_validas) || 0) + (aNumero(t.actas_novedad) || 0) + pendientes;
  return total ? redondear((pendientes / total) * 100) : null;
}

function propsTerritorio(t) {
  const porc1 = aNumero(t.porc_1);
  const porc2 = aNumero(t.porc_2);
  return {
    sin_datos: false,
    participacion: aNumero(t.participacion),
    pct_pend: pctPendientes(t),
    actas_pendientes: aEntero(t.actas_pendientes),
    electores: aEntero(t.electores),
    sufragantes: aEntero(t.sufragantes),
    votos_validos: aEntero(t.votos_validos),
    nulos: aEntero(t.nulos),
    blancos: aEntero(t.blancos),
    n_opciones: aEntero(t.n_opciones),
    ganador: t.candidato_1,
    org: t.organizacion_1,
    org_corto: shortOrg(t.organizacion_1),
    votos_1: aEntero(t.votos_1),
    porc_1: porc1,
    segundo: t.candidato_2,
    org2: t.organizacion_2,
    org2_corto: t.organizacion_2 ? shortOrg(t.organizacion_2) : null,
    votos_2: aEntero(t.votos_2),
    porc_2: porc2,
    margen: porc1 != null && porc2 != null ? redondear(porc1 - porc2) : null,
    corte_cne: t.corte_cne,
    color: orgColor(t.organizacion_1),
  };
}

function propsSinDatos() {
  return {
    sin_datos: true,
    participacion: null,
    pct_pend: null,
    ganador: null,
    org: null,
    org_corto: null,
    color: "#e2e8f0",
    cat: "Sin datos",
  };
}

function cargarTerritorios(cfg) {
  return consultar(
    "SELECT * FROM territorios WHERE cod_dignidad = $1 AND nivel = $2 ORDER BY territorio",
    [cfg.cod, cfg.nivel]
  );
}

function cargarResultados(cfg) {
  return consultar(
    "SELECT * FROM resultados WHERE cod_dignidad = $1 AND nivel = $2 ORDER BY id, puesto",
    [cfg.cod, cfg.nivel]
  );
}

function cargarCapa(cfg) {
  const columnas = cfg.nivel === "CANTON" ? "id, canton AS nombre, provincia" : "id, provincia AS nombre, provincia";
  const tolerancia = cfg.nivel === "CANTON" ? 0.0012 : 0.0006;
  return consultar(
    `SELECT ${columnas}, ST_AsGeoJSON(ST_SimplifyPreserveTopology(geom, $1), 5) AS geom
     FROM ${cfg.capa}
     ORDER BY id`,
    [tolerancia]
  );
}

function cargarIdsCapa(cfg) {
  return consultar(`SELECT id FROM ${cfg.capa}`).then((filas) => new Set(filas.map((f) => f.id)));
}

function catalogoDeTerritorios(cfg) {
  return consultar(
    `SELECT
       (SELECT count(*) FROM territorios WHERE cod_dignidad = $1 AND nivel = $2)::int AS territorios,
       (SELECT count(*) FROM territorios t
          JOIN ${cfg.capa} c ON c.id = t.id
         WHERE t.cod_dignidad = $1 AND t.nivel = $2)::int AS con_poligono`,
    [cfg.cod, cfg.nivel]
  );
}

async function construirCatalogo() {
  const dignidades = {};
  for (const [key, cfg] of Object.entries(DIGNIDADES)) {
    const [fila] = await catalogoDeTerritorios(cfg);
    dignidades[key] = {
      titulo: cfg.titulo,
      dignidad: cfg.dignidad,
      nivel: cfg.nivel,
      territorios: fila?.territorios ?? 0,
      con_poligono: fila?.con_poligono ?? 0,
      nota: cfg.nota,
    };
  }
  return { ...CATALOGO, generado: new Date().toISOString(), dignidades };
}

async function construirMapa(key, cfg) {
  const [territorios, capa] = await Promise.all([cargarTerritorios(cfg), cargarCapa(cfg)]);
  const porId = new Map(territorios.map((t) => [t.id, t]));

  const ganadas = new Map();
  for (const t of territorios) {
    if (!t.candidato_1 || !t.organizacion_1) continue;
    ganadas.set(t.organizacion_1, (ganadas.get(t.organizacion_1) || 0) + 1);
  }
  const topOrgs = new Set(
    [...ganadas.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([org]) => org)
  );

  const features = capa.map((fila) => {
    const t = porId.get(fila.id);
    let props;
    if (!t) {
      props = { ...propsSinDatos(), id: fila.id };
    } else if (!t.organizacion_1) {
      props = { ...propsTerritorio(t), cat: "Sin datos", color: "#e2e8f0", id: fila.id };
    } else if (topOrgs.has(t.organizacion_1)) {
      props = { ...propsTerritorio(t), cat: shortOrg(t.organizacion_1), color: orgColor(t.organizacion_1), id: fila.id };
    } else {
      props = { ...propsTerritorio(t), cat: "Otros", color: "#94a3b8", id: fila.id };
    }
    props.nombre = fila.nombre;
    props.provincia = fila.provincia;
    return { type: "Feature", properties: props, geometry: JSON.parse(fila.geom) };
  });

  return {
    type: "FeatureCollection",
    metadata: {
      key,
      titulo: cfg.titulo,
      dignidad: cfg.dignidad,
      nivel: cfg.nivel,
      nota: cfg.nota,
      features: features.length,
      almacenamiento: "postgis",
    },
    features,
  };
}

async function construirTops(key, cfg) {
  const [territorios, idsCapa] = await Promise.all([cargarTerritorios(cfg), cargarIdsCapa(cfg)]);
  const esCanton = cfg.nivel === "CANTON";
  return territorios.map((t) => {
    const p = propsTerritorio(t);
    return {
      id: t.id,
      territorio: t.territorio,
      provincia: esCanton ? t.provincia : t.territorio,
      canton: esCanton ? t.territorio : null,
      con_poligono: idsCapa.has(t.id),
      ganador: p.ganador,
      org: p.org,
      org_corto: p.org_corto,
      color: p.color,
      votos: p.votos_1,
      porc: p.porc_1,
      segundo: p.segundo,
      org2: p.org2,
      org2_corto: p.org2_corto,
      votos2: p.votos_2,
      porc2: p.porc_2,
      margen: p.margen,
      participacion: p.participacion,
      pct_pend: p.pct_pend,
      n_opciones: p.n_opciones,
      electores: p.electores,
      sufragantes: p.sufragantes,
      votos_validos: p.votos_validos,
      corte_cne: p.corte_cne,
    };
  });
}

async function construirDetalle(key, cfg) {
  const [territorios, resultados, idsCapa] = await Promise.all([
    cargarTerritorios(cfg),
    cargarResultados(cfg),
    cargarIdsCapa(cfg),
  ]);
  const esCanton = cfg.nivel === "CANTON";
  const porTerritorio = new Map();
  for (const c of resultados) {
    if (!porTerritorio.has(c.id)) porTerritorio.set(c.id, []);
    porTerritorio.get(c.id).push({
      puesto: c.puesto,
      candidato: c.candidato,
      organizacion: c.organizacion,
      org_corto: shortOrg(c.organizacion),
      listas: c.listas == null ? null : String(c.listas),
      votos: aEntero(c.votos),
      porcentaje: aNumero(c.porcentaje),
      color: orgColor(c.organizacion),
    });
  }

  const detalle = {};
  for (const t of territorios) {
    detalle[t.id] = {
      id: t.id,
      territorio: t.territorio,
      provincia: esCanton ? t.provincia : t.territorio,
      canton: esCanton ? t.territorio : null,
      con_poligono: idsCapa.has(t.id),
      ...propsTerritorio(t),
      candidatos: porTerritorio.get(t.id) || [],
    };
  }
  return detalle;
}

async function construirOrganizaciones(key, cfg) {
  const [totales, porOrg, ganadas] = await Promise.all([
    consultar(
      "SELECT COALESCE(sum(votos_validos), 0)::float8 AS total FROM territorios WHERE cod_dignidad = $1 AND nivel = $2",
      [cfg.cod, cfg.nivel]
    ),
    consultar(
      `SELECT organizacion, sum(votos)::float8 AS votos
         FROM resultados
        WHERE cod_dignidad = $1 AND nivel = $2
        GROUP BY organizacion`,
      [cfg.cod, cfg.nivel]
    ),
    consultar(
      `SELECT organizacion_1 AS org, count(*)::int AS territorios
         FROM territorios
        WHERE cod_dignidad = $1 AND nivel = $2
          AND candidato_1 IS NOT NULL AND organizacion_1 IS NOT NULL
        GROUP BY organizacion_1`,
      [cfg.cod, cfg.nivel]
    ),
  ]);

  const totalValidos = totales[0]?.total || 0;
  const ganadasPorOrg = new Map(ganadas.map((fila) => [fila.org, fila.territorios]));

  return porOrg
    .map((fila) => ({
      org: fila.organizacion,
      org_corto: shortOrg(fila.organizacion),
      color: orgColor(fila.organizacion),
      territorios: ganadasPorOrg.get(fila.organizacion) || 0,
      votos: Math.round(fila.votos || 0),
      porcentaje: totalValidos ? redondear(((fila.votos || 0) / totalValidos) * 100) : 0,
    }))
    .sort(
      (a, b) =>
        b.territorios - a.territorios || b.votos - a.votos || a.org.localeCompare(b.org, "es")
    );
}

async function construirResumen(key, cfg) {
  const [agregado, capa, sinPoligono, orgs] = await Promise.all([
    consultar(
      `SELECT
         count(*)::int AS territorios,
         COALESCE(sum(electores), 0)::float8 AS electores,
         COALESCE(sum(sufragantes), 0)::float8 AS sufragantes,
         COALESCE(sum(votos_validos), 0)::float8 AS votos_validos,
         COALESCE(sum(actas_pendientes), 0)::float8 AS pendientes,
         COALESCE(sum(actas_validas), 0)::float8 AS validas,
         COALESCE(sum(actas_novedad), 0)::float8 AS novedad,
         count(*) FILTER (
           WHERE porc_1 IS NOT NULL AND porc_2 IS NOT NULL AND (porc_1 - porc_2) < 2
         )::int AS renidas_2,
         count(*) FILTER (
           WHERE porc_1 IS NOT NULL AND porc_2 IS NOT NULL AND (porc_1 - porc_2) < 5
         )::int AS renidas_5
       FROM territorios
       WHERE cod_dignidad = $1 AND nivel = $2`,
      [cfg.cod, cfg.nivel]
    ),
    consultar(
      `SELECT count(*)::int AS con_poligono
         FROM territorios t
         JOIN ${cfg.capa} c ON c.id = t.id
        WHERE t.cod_dignidad = $1 AND t.nivel = $2`,
      [cfg.cod, cfg.nivel]
    ),
    consultar(
      `SELECT t.id, t.territorio
         FROM territorios t
        WHERE t.cod_dignidad = $1 AND t.nivel = $2
          AND NOT EXISTS (SELECT 1 FROM ${cfg.capa} c WHERE c.id = t.id)
        ORDER BY t.territorio`,
      [cfg.cod, cfg.nivel]
    ),
    construirOrganizaciones(key, cfg),
  ]);

  const fila = agregado[0];
  const totalActas = fila.pendientes + fila.validas + fila.novedad;

  return {
    key,
    titulo: cfg.titulo,
    dignidad: cfg.dignidad,
    nivel: cfg.nivel,
    territorios: fila.territorios,
    con_poligono: capa[0]?.con_poligono ?? 0,
    sin_poligono: sinPoligono,
    electores: Math.round(fila.electores),
    sufragantes: Math.round(fila.sufragantes),
    participacion: fila.electores ? redondear((fila.sufragantes / fila.electores) * 100) : null,
    votos_validos: Math.round(fila.votos_validos),
    actas_pendientes: Math.round(fila.pendientes),
    pct_actas_pendientes: totalActas ? redondear((fila.pendientes / totalActas) * 100) : null,
    org_top: orgs[0] || null,
    renidas_2: fila.renidas_2,
    renidas_5: fila.renidas_5,
    nota: cfg.nota,
  };
}

async function construirConjunto(archivo) {
  if (archivo === "catalogo.json") return construirCatalogo();

  const coincidencia = /^(mapa|tops|detalle|organizaciones|resumen)_(alcalde_canton|prefecto_provincia)\.(json|geojson)$/.exec(
    archivo
  );
  if (!coincidencia) throw new Error(`Conjunto de datos desconocido: ${archivo}`);

  const [, tipo, key, extension] = coincidencia;
  const cfg = DIGNIDADES[key];
  if (!cfg) throw new Error(`Dignidad desconocida: ${key}`);
  if ((tipo === "mapa") !== (extension === "geojson")) {
    throw new Error(`Extensión incorrecta para ${archivo}`);
  }

  switch (tipo) {
    case "mapa":
      return construirMapa(key, cfg);
    case "tops":
      return construirTops(key, cfg);
    case "detalle":
      return construirDetalle(key, cfg);
    case "organizaciones":
      return construirOrganizaciones(key, cfg);
    case "resumen":
      return construirResumen(key, cfg);
    default:
      throw new Error(`Tipo de conjunto desconocido: ${tipo}`);
  }
}

const cacheGlobal = globalThis;
const cache = cacheGlobal.__geoportalConjuntos || (cacheGlobal.__geoportalConjuntos = new Map());

export function obtenerConjunto(archivo) {
  if (!cache.has(archivo)) {
    const promesa = construirConjunto(archivo).catch((error) => {
      cache.delete(archivo);
      throw error;
    });
    cache.set(archivo, promesa);
  }
  return cache.get(archivo);
}

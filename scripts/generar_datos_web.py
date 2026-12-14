#!/usr/bin/env python3
"""Genera los datos locales del dashboard desde el GeoPackage.

Salida: web/public/data/*.json y *.geojson
No toca el original ni la base de datos.
"""
from __future__ import annotations

import hashlib
import json
import math
import re
import unicodedata
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path

import shapely
from shapely.geometry import mapping

from gpkg import read_layer, read_table

BASE = Path(__file__).resolve().parent.parent
GPKG = BASE / "capas" / "elecciones_2026.gpkg"
OUT = BASE / "web" / "public" / "data"

DIGNIDADES = {
    "alcalde_canton": {
        "cod": 18,
        "nivel": "CANTON",
        "dignidad": "Alcalde",
        "titulo": "Alcaldes por cantón",
        "capa": "cantones",
        "nota": "221 de 222 cantones tienen polígono: Sevilla Don Bosco no está en la cartografía.",
    },
    "prefecto_provincia": {
        "cod": 17,
        "nivel": "PROVINCIA",
        "dignidad": "Prefecto",
        "titulo": "Prefectos por provincia",
        "capa": "provincias",
        "nota": "23 provincias con elección de prefecto. Galápagos no elige prefecto.",
    },
}

PALETA = [
    "#2563eb", "#16a34a", "#eab308", "#7c3aed", "#ea580c", "#dc2626",
    "#0891b2", "#db2777", "#92400e", "#65a30d", "#475569", "#0d9488",
    "#78350f", "#0284c7", "#a21caf", "#4d7c0f", "#b45309", "#1e40af",
    "#0f766e", "#c2410c",
]

COLORES_CONOCIDOS = {
    "ADN": "#2563eb",
    "Pachakutik": "#16a34a",
    "PSC": "#eab308",
    "Centro Dem.": "#7c3aed",
    "Avanza": "#ea580c",
    "PSE": "#dc2626",
    "21 Enero": "#0891b2",
    "Unidad Popular": "#db2777",
    "CREO": "#92400e",
    "Crecer": "#65a30d",
    "Alianza Ciudadana": "#475569",
    "Minga": "#0d9488",
    "Fuerza Ciudadana": "#78350f",
    "Futuro": "#0284c7",
    "Conservador Carchi": "#1e293b",
    "La Provincia Marcha": "#0369a1",
    "Somos Semilla": "#15803d",
    "Frente Peninsular": "#0f766e",
    "MOA": "#c2410c",
    "Juntos Transformación": "#a21caf",
    "Unidos Somos Más": "#1e40af",
}


def norm(s: str) -> str:
    s = unicodedata.normalize("NFKD", str(s or ""))
    return "".join(c for c in s if not unicodedata.combining(c)).upper()


REGLAS = [
    ("ACCION DEMOCRATICA", "ADN"),
    ("PACHAKUTIK", "Pachakutik"),
    ("SOCIAL CRISTIANO", "PSC"),
    ("CENTRO DEMOCRATICO", "Centro Dem."),
    ("AVANZA", "Avanza"),
    ("SOCIALISTA ECUATORIANO", "PSE"),
    ("21 DE ENERO", "21 Enero"),
    ("UNIDAD POPULAR", "Unidad Popular"),
    ("CREO", "CREO"),
    ("CRECER", "Crecer"),
    ("ALIANZA CIUDADANA", "Alianza Ciudadana"),
    ("MINGA", "Minga"),
    ("FUERZA CIUDADANA", "Fuerza Ciudadana"),
    ("SOCIAL CONSERVADOR DEL CARCHI", "Conservador Carchi"),
    ("MOVIMIENTO FUTURO", "Futuro"),
    ("JUNTOS POR LA TRANSFORMACION", "Juntos Transformación"),
    ("UNIDOS SOMOS MAS", "Unidos Somos Más"),
    ("FRENTE DE LUCHA PENINSULAR", "Frente Peninsular"),
    ("SOMOS SEMILLA", "Somos Semilla"),
    ("ORELLANENSE", "MOA"),
    ("LA PROVINCIA EN MARCHA", "La Provincia Marcha"),
    ("UNIDOS PARA PROGRESAR", "Unidos Progresar"),
]


def short_org(org: str) -> str:
    n = norm(org)
    for key, label in REGLAS:
        if key in n:
            return label
    s = re.sub(r"^(MOVIMIENTO|PARTIDO|ALIANZA|FRENTE)\s+", "", str(org or ""), flags=re.I)
    s = s.split(",")[0]
    s = re.sub(r"\s+", " ", s).strip()
    s = s.title()
    if len(s) > 26:
        s = s[:25].rstrip() + "…"
    return s or "Sin organización"


def org_color(org: str) -> str:
    label = short_org(org)
    if label in COLORES_CONOCIDOS:
        return COLORES_CONOCIDOS[label]
    if label == "Otros":
        return "#94a3b8"
    h = int(hashlib.md5(str(org).encode("utf-8")).hexdigest()[:8], 16) % 360
    return f"hsl({h}, 62%, 42%)"


def numero(v, entero=False):
    if v is None:
        return None
    if entero:
        return int(round(float(v)))
    return round(float(v), 2)


def pct_pendientes(t) -> float | None:
    validas = t["ACTAS_VALIDAS"] or 0
    novedad = t["ACTAS_NOVEDAD"] or 0
    pend = t["ACTAS_PENDIENTES"] or 0
    total = validas + novedad + pend
    return round(pend / total * 100, 2) if total else None


def recortar_coords(c, nd=5):
    if isinstance(c, (int, float)):
        return round(float(c), nd)
    return [recortar_coords(x, nd) for x in c]


def geom_json(g, tolerancia):
    simple = g.simplify(tolerancia, preserve_topology=True)
    if simple.is_empty or not simple.is_valid:
        simple = g
    gj = json.loads(shapely.to_geojson(simple))
    gj["coordinates"] = recortar_coords(gj["coordinates"])
    return gj


def cargar_datos():
    territorios = read_table(GPKG, "territorios")
    resultados = read_table(GPKG, "resultados")
    terr = {(r["COD_DIGNIDAD"], r["ID"]): r for r in territorios}
    res = defaultdict(list)
    for r in resultados:
        res[(r["COD_DIGNIDAD"], r["ID"])].append(r)
    for k in res:
        res[k].sort(key=lambda x: x["PUESTO"])
    capas = {
        "cantones": read_layer(GPKG, "cantones"),
        "provincias": read_layer(GPKG, "provincias"),
    }
    return terr, res, capas


def props_territorio(t, nivel, extra=None) -> dict:
    if not t:
        return {
            "sin_datos": True,
            "participacion": None,
            "pct_pend": None,
            "ganador": None,
            "org": None,
            "org_corto": None,
            "color": "#e2e8f0",
            "cat": "Sin datos",
        }
    p = {
        "sin_datos": False,
        "participacion": numero(t["PARTICIPACION"]),
        "pct_pend": pct_pendientes(t),
        "actas_pendientes": numero(t["ACTAS_PENDIENTES"], True),
        "electores": numero(t["ELECTORES"], True),
        "sufragantes": numero(t["SUFRAGANTES"], True),
        "votos_validos": numero(t["VOTOS_VALIDOS"], True),
        "nulos": numero(t["NULOS"], True),
        "blancos": numero(t["BLANCOS"], True),
        "n_opciones": numero(t["N_OPCIONES"], True),
        "ganador": t["CANDIDATO_1"],
        "org": t["ORGANIZACION_1"],
        "org_corto": short_org(t["ORGANIZACION_1"]),
        "votos_1": numero(t["VOTOS_1"], True),
        "porc_1": numero(t["PORC_1"]),
        "segundo": t["CANDIDATO_2"],
        "org2": t["ORGANIZACION_2"],
        "org2_corto": short_org(t["ORGANIZACION_2"]) if t["ORGANIZACION_2"] else None,
        "votos_2": numero(t["VOTOS_2"], True),
        "porc_2": numero(t["PORC_2"]),
        "margen": round(float(t["PORC_1"]) - float(t["PORC_2"]), 2)
        if t["PORC_2"] is not None and t["PORC_1"] is not None
        else None,
        "corte_cne": t["CORTE_CNE"],
        "color": org_color(t["ORGANIZACION_1"]),
    }
    if extra:
        p.update(extra)
    return p


def construir(key: str, cfg: dict, terr, res, capas):
    cod, nivel = cfg["cod"], cfg["nivel"]
    capa = capas[cfg["capa"]]
    territorios_nivel = [t for t in terr.values() if t["COD_DIGNIDAD"] == cod and t["NIVEL"] == nivel]
    ids_capa = {r["ID"] for r in capa}

    # categorías: las 8 organizaciones con más territorios ganados + Otros
    ganadas = Counter(t["ORGANIZACION_1"] for t in territorios_nivel if t["CANDIDATO_1"])
    top_orgs = [o for o, _ in ganadas.most_common(8)]

    def categoria(t):
        if not t or not t["ORGANIZACION_1"]:
            return "Sin datos", "#e2e8f0"
        org = t["ORGANIZACION_1"]
        if org in top_orgs:
            return short_org(org), org_color(org)
        return "Otros", "#94a3b8"

    features = []
    for r in capa:
        t = terr.get((cod, r["ID"]))
        cat, color = categoria(t)
        props = props_territorio(t, nivel, {"cat": cat, "color": color, "id": r["ID"]})
        if nivel == "CANTON":
            props.update({"nombre": r["CANTON"], "provincia": r["PROVINCIA"]})
        else:
            props.update({"nombre": r["PROVINCIA"], "provincia": r["PROVINCIA"]})
        features.append({
            "type": "Feature",
            "properties": props,
            "geometry": geom_json(r["geometry"], 0.0012 if nivel == "CANTON" else 0.0006),
        })

    geojson = {
        "type": "FeatureCollection",
        "metadata": {
            "key": key,
            "titulo": cfg["titulo"],
            "dignidad": cfg["dignidad"],
            "nivel": nivel,
            "nota": cfg["nota"],
            "features": len(features),
        },
        "features": features,
    }

    tops = []
    for t in sorted(territorios_nivel, key=lambda x: x["TERRITORIO"]):
        p = props_territorio(t, nivel)
        tops.append({
            "id": t["ID"],
            "territorio": t["TERRITORIO"],
            "provincia": t["PROVINCIA"] if nivel == "CANTON" else t["TERRITORIO"],
            "canton": t["TERRITORIO"] if nivel == "CANTON" else None,
            "con_poligono": t["ID"] in ids_capa,
            "ganador": p["ganador"],
            "org": p["org"],
            "org_corto": p["org_corto"],
            "color": p["color"],
            "votos": p["votos_1"],
            "porc": p["porc_1"],
            "segundo": p["segundo"],
            "org2": p["org2"],
            "org2_corto": p["org2_corto"],
            "votos2": p["votos_2"],
            "porc2": p["porc_2"],
            "margen": p["margen"],
            "participacion": p["participacion"],
            "pct_pend": p["pct_pend"],
            "n_opciones": p["n_opciones"],
            "electores": p["electores"],
            "sufragantes": p["sufragantes"],
            "votos_validos": p["votos_validos"],
            "corte_cne": p["corte_cne"],
        })

    # detalle con todos los candidatos
    detalle = {}
    for t in territorios_nivel:
        p = props_territorio(t, nivel)
        candidatos = []
        for c in res.get((cod, t["ID"]), []):
            candidatos.append({
                "puesto": c["PUESTO"],
                "candidato": c["CANDIDATO"],
                "organizacion": c["ORGANIZACION"],
                "org_corto": short_org(c["ORGANIZACION"]),
                "listas": str(c["LISTAS"]),
                "votos": numero(c["VOTOS"], True),
                "porcentaje": numero(c["PORCENTAJE"]),
                "color": org_color(c["ORGANIZACION"]),
            })
        detalle[t["ID"]] = {
            "id": t["ID"],
            "territorio": t["TERRITORIO"],
            "provincia": t["PROVINCIA"] if nivel == "CANTON" else t["TERRITORIO"],
            "canton": t["TERRITORIO"] if nivel == "CANTON" else None,
            "con_poligono": t["ID"] in ids_capa,
            **p,
            "candidatos": candidatos,
        }

    # organizaciones
    total_validos = sum((t["VOTOS_VALIDOS"] or 0) for t in territorios_nivel)
    votos_org = defaultdict(int)
    for t in territorios_nivel:
        for c in res.get((cod, t["ID"]), []):
            votos_org[c["ORGANIZACION"]] += c["VOTOS"] or 0
    orgs = []
    for org, votos in votos_org.items():
        orgs.append({
            "org": org,
            "org_corto": short_org(org),
            "color": org_color(org),
            "territorios": ganadas.get(org, 0),
            "votos": votos,
            "porcentaje": round(votos / total_validos * 100, 2) if total_validos else 0,
        })
    orgs.sort(key=lambda x: (-x["territorios"], -x["votos"], x["org"]))

    electores = sum((t["ELECTORES"] or 0) for t in territorios_nivel)
    sufragantes = sum((t["SUFRAGANTES"] or 0) for t in territorios_nivel)
    pend = sum((t["ACTAS_PENDIENTES"] or 0) for t in territorios_nivel)
    validas = sum((t["ACTAS_VALIDAS"] or 0) for t in territorios_nivel)
    novedad = sum((t["ACTAS_NOVEDAD"] or 0) for t in territorios_nivel)
    total_actas = pend + validas + novedad
    margenes = [x["margen"] for x in tops if x["margen"] is not None]
    resumen = {
        "key": key,
        "titulo": cfg["titulo"],
        "dignidad": cfg["dignidad"],
        "nivel": nivel,
        "territorios": len(tops),
        "con_poligono": sum(1 for x in tops if x["con_poligono"]),
        "sin_poligono": [{"id": x["id"], "territorio": x["territorio"]} for x in tops if not x["con_poligono"]],
        "electores": electores,
        "sufragantes": sufragantes,
        "participacion": round(sufragantes / electores * 100, 2) if electores else None,
        "votos_validos": total_validos,
        "actas_pendientes": pend,
        "pct_actas_pendientes": round(pend / total_actas * 100, 2) if total_actas else None,
        "org_top": orgs[0] if orgs else None,
        "renidas_2": sum(1 for m in margenes if m < 2),
        "renidas_5": sum(1 for m in margenes if m < 5),
        "nota": cfg["nota"],
    }

    return geojson, tops, detalle, orgs, resumen


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    terr, res, capas = cargar_datos()
    catalogo = {
        "titulo": "Elecciones Seccionales 2026",
        "subtitulo": "Alcaldes y prefectos · resultados preliminares",
        "fuente": "Consejo Nacional Electoral (CNE)",
        "fuente_url": "https://elecciones.cne.gob.ec/",
        "corte": "1 de diciembre de 2026, 08:55",
        "generado": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "nota": "Resultados preliminares. No incluye todas las dignidades.",
        "dignidades": {},
    }
    totales = []
    for key, cfg in DIGNIDADES.items():
        gj, tops, detalle, orgs, resumen = construir(key, cfg, terr, res, capas)
        archivos = {
            f"mapa_{key}.geojson": gj,
            f"tops_{key}.json": tops,
            f"detalle_{key}.json": detalle,
            f"organizaciones_{key}.json": orgs,
            f"resumen_{key}.json": resumen,
        }
        for nombre, contenido in archivos.items():
            ruta = OUT / nombre
            with open(ruta, "w", encoding="utf-8") as f:
                json.dump(contenido, f, ensure_ascii=False, separators=(",", ":"))
            totales.append((nombre, ruta.stat().st_size))
        catalogo["dignidades"][key] = {
            "titulo": cfg["titulo"],
            "dignidad": cfg["dignidad"],
            "nivel": cfg["nivel"],
            "territorios": resumen["territorios"],
            "con_poligono": resumen["con_poligono"],
            "nota": cfg["nota"],
        }
        print(f"[{key}] {resumen['territorios']} territorios, {len(gj['features'])} polígonos, "
              f"{len(tops)} filas top, {len(orgs)} organizaciones")

    with open(OUT / "catalogo.json", "w", encoding="utf-8") as f:
        json.dump(catalogo, f, ensure_ascii=False, indent=2)

    print("\nArchivos:")
    for nombre, size in sorted(totales):
        print(f"  {nombre:42s} {size/1024:8.1f} KB")
    print(f"  {'catalogo.json':42s} {(OUT/'catalogo.json').stat().st_size/1024:8.1f} KB")
    print(f"  {'TOTAL':42s} {sum(s for _, s in totales)/1024/1024:8.2f} MB")


if __name__ == "__main__":
    main()

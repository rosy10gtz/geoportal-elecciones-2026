#!/usr/bin/env python3
"""Carga el GeoPackage electoral en PostgreSQL + PostGIS.

Uso:
    .venv/bin/python scripts/cargar_postgis.py

Lee DATABASE_URL desde el entorno, desde web/.env.local o usa:
    postgresql://<usuario>@localhost:5432/geoportal_elecciones

El script crea la base si no existe, aplica db/migrations/*.sql y recarga
las tablas del geoportal. No toca otras bases ni otras tablas.
"""
from __future__ import annotations

import getpass
import os
import sys
from pathlib import Path

import psycopg
from psycopg import sql
from psycopg.conninfo import conninfo_to_dict, make_conninfo
from shapely import to_wkb

from gpkg import read_layer, read_table

BASE = Path(__file__).resolve().parent.parent
GPKG = BASE / "capas" / "elecciones_2026.gpkg"
MIGRACIONES = BASE / "db" / "migrations"
ENV_CANDIDATOS = [BASE / "web" / ".env.local", BASE / ".env.local"]


def leer_env() -> dict[str, str]:
    valores: dict[str, str] = {}
    for ruta in ENV_CANDIDATOS:
        if not ruta.exists():
            continue
        for linea in ruta.read_text(encoding="utf-8").splitlines():
            linea = linea.strip()
            if not linea or linea.startswith("#") or "=" not in linea:
                continue
            clave, valor = linea.split("=", 1)
            valores[clave.strip()] = valor.strip().strip('"').strip("'")
    return valores


def url_por_defecto() -> str:
    usuario = getpass.getuser()
    return f"postgresql://{usuario}@localhost:5432/geoportal_elecciones"


def url_mantenimiento(url: str) -> str:
    datos = conninfo_to_dict(url)
    datos["dbname"] = "postgres"
    return make_conninfo(**datos)


def asegurar_base(url: str) -> None:
    datos = conninfo_to_dict(url)
    destino = datos.get("dbname")
    if not destino:
        raise SystemExit("DATABASE_URL no incluye el nombre de la base.")

    try:
        with psycopg.connect(url, connect_timeout=10) as conn:
            with conn.cursor() as cur:
                cur.execute("select 1")
        return
    except psycopg.OperationalError as exc:
        if "does not exist" not in str(exc):
            raise

    print(f"La base {destino!r} no existe. Creándola…")
    with psycopg.connect(url_mantenimiento(url), connect_timeout=10, autocommit=True) as conn:
        with conn.cursor() as cur:
            cur.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(destino)))
    print(f"Base {destino!r} creada.")


def aplicar_migraciones(cur: psycopg.Cursor) -> None:
    archivos = sorted(MIGRACIONES.glob("*.sql"))
    if not archivos:
        raise SystemExit(f"No hay migraciones en {MIGRACIONES}")
    for archivo in archivos:
        print(f"  migración {archivo.name}")
        for sentencia in archivo.read_text(encoding="utf-8").split(";"):
            sentencia = sentencia.strip()
            if sentencia:
                cur.execute(sentencia)


def fila_provincia(r: dict) -> tuple:
    return (
        r["ID"],
        r["CODPRO"],
        r["PROVINCIA"],
        to_wkb(r["geometry"]),
    )


def fila_canton(r: dict) -> tuple:
    return (
        r["ID"],
        r["CODPRO"],
        r["PROVINCIA"],
        r["CODCAN"],
        r["CANTON"],
        to_wkb(r["geometry"]),
    )


def fila_parroquia(r: dict) -> tuple:
    return (
        r["ID"],
        r["CODPRO"],
        r["PROVINCIA"],
        r["CODCAN"],
        r["CANTON"],
        r["CODPAR"],
        r["PARROQUIA"],
        r["TIPO"],
        to_wkb(r["geometry"]),
    )


def cargar(conn: psycopg.Connection) -> None:
    print("Leyendo GeoPackage…")
    provincias = read_layer(GPKG, "provincias")
    cantones = read_layer(GPKG, "cantones")
    parroquias = read_layer(GPKG, "parroquias")
    territorios = read_table(GPKG, "territorios")
    resultados = read_table(GPKG, "resultados")

    with conn.cursor() as cur:
        print("Aplicando esquema y vistas…")
        aplicar_migraciones(cur)

        print("Vaciando tablas del geoportal…")
        cur.execute("TRUNCATE TABLE resultados, territorios, parroquias, cantones, provincias")

        print(f"Cargando {len(provincias)} provincias…")
        cur.executemany(
            """
            INSERT INTO provincias (id, codpro, provincia, geom)
            VALUES (%s, %s, %s, ST_Multi(ST_GeomFromWKB(%s, 4326)))
            """,
            [fila_provincia(r) for r in provincias],
        )

        print(f"Cargando {len(cantones)} cantones…")
        cur.executemany(
            """
            INSERT INTO cantones (id, codpro, provincia, codcan, canton, geom)
            VALUES (%s, %s, %s, %s, %s, ST_Multi(ST_GeomFromWKB(%s, 4326)))
            """,
            [fila_canton(r) for r in cantones],
        )

        print(f"Cargando {len(parroquias)} parroquias…")
        cur.executemany(
            """
            INSERT INTO parroquias
              (id, codpro, provincia, codcan, canton, codpar, parroquia, tipo, geom)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, ST_Multi(ST_GeomFromWKB(%s, 4326)))
            """,
            [fila_parroquia(r) for r in parroquias],
        )

        print(f"Cargando {len(territorios)} territorios…")
        cur.executemany(
            """
            INSERT INTO territorios (
              cod_dignidad, dignidad, nivel, id, territorio, provincia, canton,
              candidato_1, organizacion_1, votos_1, porc_1,
              candidato_2, organizacion_2, votos_2, porc_2,
              n_opciones, votos_validos, nulos, blancos, sufragantes, electores,
              participacion, actas_validas, actas_novedad, actas_pendientes, corte_cne
            ) VALUES (
              %s, %s, %s, %s, %s, %s, %s,
              %s, %s, %s, %s,
              %s, %s, %s, %s,
              %s, %s, %s, %s, %s, %s,
              %s, %s, %s, %s, %s
            )
            """,
            [
                (
                    r["COD_DIGNIDAD"],
                    r["DIGNIDAD"],
                    r["NIVEL"],
                    r["ID"],
                    r["TERRITORIO"],
                    r["PROVINCIA"],
                    r["CANTON"],
                    r["CANDIDATO_1"],
                    r["ORGANIZACION_1"],
                    r["VOTOS_1"],
                    r["PORC_1"],
                    r["CANDIDATO_2"],
                    r["ORGANIZACION_2"],
                    r["VOTOS_2"],
                    r["PORC_2"],
                    r["N_OPCIONES"],
                    r["VOTOS_VALIDOS"],
                    r["NULOS"],
                    r["BLANCOS"],
                    r["SUFRAGANTES"],
                    r["ELECTORES"],
                    r["PARTICIPACION"],
                    r["ACTAS_VALIDAS"],
                    r["ACTAS_NOVEDAD"],
                    r["ACTAS_PENDIENTES"],
                    r["CORTE_CNE"],
                )
                for r in territorios
            ],
        )

        print(f"Cargando {len(resultados)} resultados…")
        cur.executemany(
            """
            INSERT INTO resultados (
              cod_dignidad, dignidad, nivel, id, territorio, puesto,
              candidato, organizacion, listas, votos, porcentaje
            ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            """,
            [
                (
                    r["COD_DIGNIDAD"],
                    r["DIGNIDAD"],
                    r["NIVEL"],
                    r["ID"],
                    r["TERRITORIO"],
                    r["PUESTO"],
                    r["CANDIDATO"],
                    r["ORGANIZACION"],
                    None if r["LISTAS"] is None else str(r["LISTAS"]),
                    r["VOTOS"],
                    r["PORCENTAJE"],
                )
                for r in resultados
            ],
        )

        conn.commit()

        print("Analizando tablas…")
        for tabla in ("provincias", "cantones", "parroquias", "territorios", "resultados"):
            cur.execute(f"ANALYZE {tabla}")
        conn.commit()


def resumen(conn: psycopg.Connection) -> None:
    consultas = [
        ("provincias", "SELECT count(*), ROUND((sum(ST_Area(geom::geography)) / 1e6)::numeric, 2) FROM provincias"),
        ("cantones", "SELECT count(*), ROUND((sum(ST_Area(geom::geography)) / 1e6)::numeric, 2) FROM cantones"),
        ("parroquias", "SELECT count(*), ROUND((sum(ST_Area(geom::geography)) / 1e6)::numeric, 2) FROM parroquias"),
        ("territorios", "SELECT count(*), NULL FROM territorios"),
        ("resultados", "SELECT count(*), NULL FROM resultados"),
    ]
    print("\nResumen de la carga:")
    with conn.cursor() as cur:
        for nombre, consulta in consultas:
            cur.execute(consulta)
            filas, area = cur.fetchone()
            extra = f" · {area:,.2f} km²" if area is not None else ""
            print(f"  {nombre:14s} {filas:>7,}{extra}")

        cur.execute("SELECT DISTINCT ST_SRID(geom) FROM provincias UNION SELECT DISTINCT ST_SRID(geom) FROM cantones")
        srids = [r[0] for r in cur.fetchall()]
        cur.execute(
            """
            SELECT
              (SELECT count(*) FROM provincias WHERE NOT ST_IsValid(geom)) +
              (SELECT count(*) FROM cantones WHERE NOT ST_IsValid(geom)) +
              (SELECT count(*) FROM parroquias WHERE NOT ST_IsValid(geom))
            """
        )
        invalidas = cur.fetchone()[0]
        cur.execute("SELECT postgis_version()")
        postgis = cur.fetchone()[0]
        print(f"  SRID           {srids}")
        print(f"  inválidas      {invalidas}")
        print(f"  PostGIS        {postgis}")

    print("\nListo. La base quedó cargada.")


def main() -> None:
    if not GPKG.exists():
        raise SystemExit(
            f"No se encontró {GPKG}.\n"
            "Coloca el GeoPackage en capas/elecciones_2026.gpkg antes de cargar."
        )

    env = leer_env()
    url = os.environ.get("DATABASE_URL") or env.get("DATABASE_URL") or url_por_defecto()
    datos = conninfo_to_dict(url)
    print(f"Destino: {datos.get('host', 'localhost')}:{datos.get('port', '5432')}/{datos.get('dbname')} (usuario {datos.get('user')})")

    asegurar_base(url)

    with psycopg.connect(url, connect_timeout=15, prepare_threshold=None) as conn:
        with conn.cursor() as cur:
            cur.execute("CREATE EXTENSION IF NOT EXISTS postgis")
        conn.commit()
        cargar(conn)
        resumen(conn)


if __name__ == "__main__":
    try:
        main()
    except psycopg.Error as exc:
        print(f"\nError de PostgreSQL: {exc}", file=sys.stderr)
        raise SystemExit(1) from exc

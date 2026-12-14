"""Lectura mínima de un GeoPackage sin GDAL.

Un GeoPackage es SQLite: las geometrías son blobs binarios con cabecera
propia y WKB. Se convierten a Shapely.
"""
import sqlite3
import struct

from shapely import from_wkb


def gpkg_geom_to_shapely(blob):
    if blob is None:
        return None
    if blob[0:2] != b"GP":
        raise ValueError("No es un blob GeoPackage")
    flags = blob[3]
    envelope = (flags >> 1) & 0x07
    offset = 8 + {0: 0, 1: 32, 2: 48, 3: 48, 4: 64}[envelope]
    return from_wkb(blob[offset:])


def read_layer(db_path, table):
    con = sqlite3.connect(db_path)
    con.row_factory = sqlite3.Row
    cols = [r[1] for r in con.execute(f"PRAGMA table_info({table})")]
    attrs = [c for c in cols if c not in ("geom", "fid")]
    rows = []
    for row in con.execute(f"SELECT fid, geom, {', '.join(attrs)} FROM {table}"):
        rec = {k: row[k] for k in attrs}
        rec["fid"] = row["fid"]
        rec["geometry"] = gpkg_geom_to_shapely(row["geom"])
        rows.append(rec)
    con.close()
    return rows


def read_table(db_path, table):
    con = sqlite3.connect(db_path)
    con.row_factory = sqlite3.Row
    rows = [dict(r) for r in con.execute(f"SELECT * FROM {table}")]
    con.close()
    return rows

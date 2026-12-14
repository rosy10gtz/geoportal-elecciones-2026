import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { ARCHIVOS, obtenerConjunto } from "../../../../lib/datasets";
import { hayBaseDatos } from "../../../../lib/db";

export const dynamic = "force-static";
export const dynamicParams = false;
export const runtime = "nodejs";

export function generateStaticParams() {
  return ARCHIVOS.map((archivo) => ({ archivo }));
}

async function leerEstatico(archivo) {
  const ruta = path.join(process.cwd(), "public", "data", archivo);
  return JSON.parse(await readFile(ruta, "utf8"));
}

export async function GET(_request, { params }) {
  const { archivo } = await params;
  if (!ARCHIVOS.includes(archivo)) {
    return NextResponse.json({ error: "Conjunto de datos no válido" }, { status: 404 });
  }

  if (hayBaseDatos()) {
    try {
      const datos = await obtenerConjunto(archivo);
      return NextResponse.json(datos, {
        headers: { "X-Fuente-Datos": "postgis", "Cache-Control": "no-store" },
      });
    } catch (error) {
      console.error(`[datos] PostGIS no respondió para ${archivo}: ${error.message}`);
    }
  }

  try {
    const datos = await leerEstatico(archivo);
    return NextResponse.json(datos, {
      headers: { "X-Fuente-Datos": "estatico", "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json({ error: "No se encontró el conjunto de datos" }, { status: 404 });
  }
}

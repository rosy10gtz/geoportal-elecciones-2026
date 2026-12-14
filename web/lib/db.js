import "server-only";
import { Pool } from "pg";

const globalConPool = globalThis;

function urlBaseDatos() {
  return process.env.DATABASE_URL || "";
}

export function hayBaseDatos() {
  return Boolean(urlBaseDatos());
}

export function obtenerPool() {
  if (!hayBaseDatos()) return null;
  if (globalConPool.__geoportalPool) return globalConPool.__geoportalPool;

  const necesitaSsl = /supabase|pooler|amazonaws|neon\.tech|render\.com/i.test(urlBaseDatos());
  const pool = new Pool({
    connectionString: urlBaseDatos(),
    ssl: necesitaSsl ? { rejectUnauthorized: false } : undefined,
    max: 4,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 8_000,
  });

  pool.on("error", (error) => {
    console.error("[postgis] error en el pool:", error.message);
  });

  globalConPool.__geoportalPool = pool;
  return pool;
}

export async function consultar(texto, parametros = []) {
  const pool = obtenerPool();
  if (!pool) throw new Error("DATABASE_URL no está configurada");
  const { rows } = await pool.query(texto, parametros);
  return rows;
}

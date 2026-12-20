# Memoria del proyecto · Geoportal electoral Ecuador 2026

**Última actualización:** 20 de diciembre de 2026
**Estado:** dashboard publicado en GitHub Pages, repositorio sincronizado con GitHub y servidor de desarrollo reiniciado en `http://localhost:3000`. Datos cargados en PostGIS local; despliegue futuro en Vercel pendiente de credenciales.

Este documento guarda el avance, las decisiones técnicas, los resultados de las validaciones y los pendientes. No contiene credenciales.

---

## 1. Objetivo

Construir un geoportal/dashboard interactivo con los resultados de las **elecciones seccionales 2026 de Ecuador**:

- Alcaldes por cantón.
- Prefectos por provincia.
- Resultados por organización política.
- Mapa, detalle por territorio, carreras reñidas y tabla completa.

Restricciones acordadas:

- Guardar y procesar todo **localmente primero**. No escribir en Supabase todavía.
- Dejar el repositorio **preparado para GitHub** (README, `.gitignore`, flujo de publicación).
- Responder y documentar en español.

---

## 2. Estado actual

| Componente | Estado |
|---|---|
| Análisis exploratorio del GeoPackage | Completado |
| Generación de JSON/GeoJSON estáticos | Completado |
| Dashboard Next.js + Leaflet | Completado y probado en navegador |
| Base local Postgres.app + PostGIS | Creada y cargada |
| API `/api/datos/*` desde PostGIS | Completada, con respaldo estático |
| Exportación estática para GitHub Pages | Completada |
| README, licencia y flujo de GitHub Actions | Completados |
| Commit inicial y publicación | Completado: repositorio público y GitHub Pages activo |

El dashboard funciona de dos maneras equivalentes:

1. **Desarrollo/servidor:** Next reescribe `/data/*` hacia `/api/datos/*`; la API consulta PostGIS y, si falla, lee `web/public/data`.
2. **Estático:** `npm run build` exporta el sitio y sirve directamente los JSON de `web/public/data`.

---

## 3. Decisiones de arquitectura

- **Local primero:** ninguna escritura en Supabase; solo se probó conectividad de lectura en una etapa anterior.
- **Next.js 15.5.29 + React 19.3.1 + Leaflet 1.9.4** (sin `react-leaflet`), con import dinámico del mapa.
- **Dos fuentes de datos equivalentes:** PostGIS para desarrollo/servidor y JSON estáticos para GitHub Pages.
- **Unión por `ID`** (`PRO-*`, `CAN-*`, `PAR-*`), nunca por nombre: hay cantones y parroquias homónimas.
- **Sin base de datos obligatoria para el sitio publicado:** GitHub Pages no ejecuta Node ni PostgreSQL.
- **Exportación estática condicional:** `STATIC_EXPORT=1` activa `output: "export"`; en ese modo no se aplican rewrites y no se necesita `DATABASE_URL`.
- **Ruta API estática-compatible:** `/api/datos/[archivo]` usa `force-static` + `generateStaticParams`, de modo que también compila en la exportación. Si hay base al compilar, los JSON de la API salen de PostGIS; si no, de los archivos locales.
- **Galápagos fuera del encuadre inicial** para no perder detalle del continente; se puede navegar hasta ella. No elige prefecto.
- **Solo alcaldes y prefectos.** Concejalías, juntas parroquiales y CPCCS quedan fuera de esta versión.
- **Sin credenciales en el código.** La conexión local vive en `web/.env.local`, ignorado por Git.

---

## 4. Hitos completados

### 4.1 Análisis de datos

- Lectura del GeoPackage `capas/elecciones_2026.gpkg` sin GDAL, con `scripts/gpkg.py`.
- Hallazgos documentados en `analisis/informe_datos.md` (carpeta ignorada por Git) y cinco mapas PNG en `analisis/`.
- Identificación de las dignidades:

| Clave | `COD_DIGNIDAD` | `NIVEL` |
|---|---:|---|
| `alcalde_canton` | 18 | `CANTON` |
| `prefecto_provincia` | 17 | `PROVINCIA` |

### 4.2 Generación de datos web

`scripts/generar_datos_web.py` produce `web/public/data/`:

| Archivo | Contenido |
|---|---|
| `catalogo.json` | título, corte, fuente y dignidades |
| `mapa_<dignidad>.geojson` | polígonos con ganador y métricas |
| `tops_<dignidad>.json` | una fila por territorio |
| `detalle_<dignidad>.json` | todos los candidatos por territorio |
| `organizaciones_<dignidad>.json` | votos y territorios ganados por organización |
| `resumen_<dignidad>.json` | totales y KPIs |

Tamaño aproximado: **2,17 MB**.

### 4.3 Dashboard

- `web/components/Dashboard.jsx`: KPIs, pestañas por dignidad, tabla ordenable y buscable, panel de detalle, organizaciones y carreras reñidas.
- `web/components/MasVotados.jsx`: pestaña con el alcalde y el prefecto más votados y ranking por votos absolutos.
- `web/components/ElectionMap.jsx`: mapa Leaflet con Canvas, coropletas por organización, participación, actas pendientes y margen.
- `web/lib/colors.js`: escalas, leyendas y formato.
- `web/app/globals.css`: diseño responsive.
- Insignia **PostGIS local** cuando el catálogo viene de la base.

### 4.4 Pruebas en navegador (modo desarrollo y modo estático)

- Sin errores de consola.
- Mapa renderizado en canvas (1390×1344 px), 9 elementos de leyenda.
- 222 filas para alcaldes y 23 para prefectos.
- Cambio de pestaña, cambio de métrica, búsqueda y filtro por organización funcionando.
- Clic en el mapa y en filas de la tabla abre el detalle correcto.
- Pestaña **Más votados** probada: muestra Pabel Muñoz (Quito, 567.245) y Andrés Guschmer (Guayas, 755.973); el ranking por prefectos abre el detalle de Guayas en el mapa sin errores de consola.
- Sin desbordamiento horizontal en ancho reducido (~846 px).

### 4.5 PostGIS local

- Postgres.app **19.0** con **PostGIS 3.7.0** ya instalado.
- Base dedicada: `geoportal_elecciones`, usuario local `rosy`.
- Cargador: `scripts/cargar_postgis.py`.
- Migraciones: `db/migrations/0001_esquema.sql` y `0002_vistas.sql`.
- Todas las geometrías en **EPSG:4326**, sin geometrías inválidas.

Carga verificada:

| Tabla | Filas |
|---|---:|
| `provincias` | 24 |
| `cantones` | 221 |
| `parroquias` | 1.235 |
| `territorios` | 2.609 |
| `resultados` | 27.690 |

Vistas creadas: `vw_territorios`, `vw_mapa_alcalde`, `vw_mapa_prefecto`.

### 4.6 API y paridad de datos

- `web/lib/db.js`: pool de PostgreSQL en servidor.
- `web/lib/datasets.js`: arma los mismos conjuntos que el generador de Python.
- `web/lib/orgs.js`: nombres cortos y colores de organizaciones, equivalentes a los del generador.
- `web/app/api/datos/[archivo]/route.js`: sirve los 11 conjuntos y responde `X-Fuente-Datos: postgis` o `estatico`.
- Comparación automática API vs. JSON estáticos: **0 diferencias** en tops, detalles, organizaciones, resúmenes y mapas (tolerancia de redondeo 0,011).

### 4.7 Exportación y publicación

- `npm run build` genera `web/out` sin necesitar base de datos (probado con `DATABASE_URL=` vacío).
- `npm run build:server` + `npm start` sirve la versión con API; probado en el puerto 3100 con cabecera `X-Fuente-Datos: postgis`.
- `.github/workflows/pages.yml` calcula la ruta base y publica `web/out` en GitHub Pages.
- `.nojekyll` incluido en `web/public`.
- Sitio publicado: **https://rosy10gtz.github.io/geoportal-elecciones-2026/**. Verificado en vivo: HTML `200`, chunks JS `200`, `/data/tops_alcalde_canton.json` y `/data/mapa_alcalde_canton.geojson` `200`.
- GitHub Pages activado por API con `build_type: workflow`, rama `main`; dos ejecuciones del flujo terminaron en `success`.
- Metadatos del repositorio: homepage apuntando al sitio y topics `elecciones`, `ecuador`, `geoportal`, `nextjs`, `postgis`, `leaflet`.

---

## 5. Estructura relevante

```text
.
├── capas/                        # originales, ignorados por Git
├── scripts/
│   ├── gpkg.py
│   ├── generar_datos_web.py
│   └── cargar_postgis.py
├── db/migrations/
│   ├── 0001_esquema.sql
│   └── 0002_vistas.sql
├── web/
│   ├── app/api/datos/[archivo]/route.js
│   ├── components/Dashboard.jsx
│   ├── components/ElectionMap.jsx
│   ├── components/MasVotados.jsx
│   ├── lib/colors.js
│   ├── lib/db.js
│   ├── lib/datasets.js
│   ├── lib/orgs.js
│   ├── public/data/
│   ├── .env.example
│   └── next.config.mjs
├── requirements.txt
├── README.md
├── LICENSE
└── MEMORIA_PROYECTO.md
```

---

## 6. Comandos del proyecto

```bash
# Dependencias web
cd web && npm install

# Entorno Python
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt

# Cargar/recargar PostGIS (idempotente)
.venv/bin/python scripts/cargar_postgis.py

# Desarrollo con PostGIS (fallback automático a JSON)
cd web && npm run dev            # http://localhost:3000

# Regenerar JSON estáticos desde el GeoPackage
.venv/bin/python scripts/generar_datos_web.py

# Exportación estática para GitHub Pages
cd web && npm run build          # salida en web/out

# Versión servidor con API
cd web && npm run build:server && npm start

# Previsualizar el estático
cd web && npx serve out

# Detener los servidores locales
pkill -f "next dev"        # puerto 3000
pkill -f "http.server"     # puertos 4173/4174
```

Configuración local (ignorada por Git):

```bash
cp web/.env.example web/.env.local
# DATABASE_URL=postgresql://rosy@localhost:5432/geoportal_elecciones
```

---

## 7. Cifras de control

| Indicador | Alcaldes | Prefectos |
|---|---:|---:|
| Territorios con resultados | 222 | 23 |
| Territorios con polígono | 221 | 23 |
| Electores | 13.338.752 | 13.315.845 |
| Participación | 79,92 % | 78,54 % |
| Actas pendientes | 1,27 % | 1,08 % |
| Organización líder | ADN | ADN |

---

## 8. Limitaciones y calidad de datos

- **221 de 222 cantones** tienen polígono: falta **Sevilla Don Bosco** (`CAN-927`). Sus resultados sí aparecen en la tabla.
- **Galápagos no elige prefecto**: son 23 provincias con elección, aunque la capa provincial tenga 24 polígonos.
- Tres parroquias están asignadas a un cantón homónimo equivocado:
  - `PAR-240 MEMBRILLO` y `PAR-3110 QUIROGA` deberían estar en `CAN-485 BOLIVAR/MANABI`, no en `CAN-25 BOLIVAR/CARCHI`.
  - `PAR-1130 EL CARMEN DE PIJILI` debería estar en `CAN-285 SANTA ISABEL`, no en `CAN-556 CAMILO PONCE ENRIQUEZ`.
  - No afecta a alcaldes ni prefectos, pero debe corregirse antes de publicar mapas parroquiales.
- En las filas de **CPCCS**, `válidos + nulos + blancos` no cuadra con los sufragantes. No se usan; para participación se emplean las filas de prefecto.
- Los resultados son **preliminares**. La participación baja en algunos cantones amazónicos se explica en parte por actas pendientes.
- `LISTAS` es un entero con números concatenados en alianzas; se trata como texto.
- Las alianzas se muestran con el nombre registrado por el CNE.

---

## 9. Estado de Git

- Repositorio local en la rama `main`, sin cambios pendientes y rastreando `origin/main`.
- Remoto: **https://github.com/rosy10gtz/geoportal-elecciones-2026** (público).
- Último commit publicado: `18c5b74` — «Evitar cadenas con contraseña en el ejemplo de entorno».
- Historial: `d215062` (memoria), `7e1038b` (pestaña Más votados), `fd1c95b` (Vercel y auditoría), `18c5b74` (ejemplo de entorno).
- **43 archivos** versionados, incluidos el código, las migraciones y `web/public/data`.
- Identidad local configurada: `rosy10gtz <rosy10.gtz@gmail.com>`.
- GitHub Pages habilitado con **Source: GitHub Actions**: https://rosy10gtz.github.io/geoportal-elecciones-2026/.
- Autenticación hecha con GitHub CLI temporal v2.107.0 (device flow, sin token pegado en el chat); se ampliaron los scopes a `gist`, `read:org`, `repo`, `workflow`.
- Token guardado en el llavero de macOS (`osxkeychain`); se retiraron de `~/.gitconfig` los helpers que apuntaban al CLI temporal. `git fetch`/`push` funcionan sin ese binario.
- `web/.env.local`, `.env.supabase`, `capas/`, `analisis/`, `respaldos/`, `node_modules/`, `.next/` y `out/` quedan fuera de Git.

---

## 10. Pendientes y próximos pasos

1. **Rotar credenciales expuestas**: clave secreta de Supabase y token de GitHub compartidos por chat.
2. **Vercel:** importar el repositorio con Root Directory `web`; definir `DATABASE_URL` (pooler de Supabase, puerto 6543) solo en Environment Variables. La API con `force-static` genera los JSON en el build, así que hay que redesplegar cuando cambien los datos.
3. Decidir si se corrige la asignación de las tres parroquias en la cartografía.
4. Opcional: añadir pruebas automatizadas de paridad API vs. JSON y de la interfaz.
5. Opcional: incluir mapas parroquiales y otras dignidades (concejalías, juntas parroquiales).

---

## 11. Seguridad

- **Auditoría previa y posterior al push:** se revisaron los archivos versionados y todo el historial de Git con patrones de tokens de GitHub, claves de Supabase, JWT, claves privadas, AWS, OpenAI, Stripe, Slack y URLs con contraseña. No hay secretos reales.
- **Verificación en GitHub:** se clonó el repositorio público y se reescaneó: `LIMPIO`. Solo hay dos `.env.example` con marcadores genéricos (`USUARIO`, `HOST`) y sin contraseñas. El marcador `<usuario>:<token>` de la guía es documentación, no una credencial.
- **No hay credenciales en archivos versionados.** `.env`, `.env.*` y `web/.env.local` están ignorados; solo se versionan los `.env.example`.
- `.env.supabase` contiene credenciales de Supabase y **no debe subirse**.
- Las credenciales compartidas por chat deben considerarse **expuestas** hasta que se roten.
- La API usa `import "server-only"` y el pool solo corre en el servidor.
- **Vercel:** `DATABASE_URL` se define únicamente en Environment Variables; nunca con prefijo `NEXT_PUBLIC_`. Para Supabase se usa el pooler de transacciones (`6543`) y un rol de solo lectura.
- `DATABASE_SSL` permite forzar o desactivar SSL cuando el host no se detecta automáticamente.
- Para una publicación con base remota: RLS para lectura y funciones `SECURITY DEFINER` para escrituras, según `GUIA_GEOPORTAL_A_SENCILLO.md`.
- **Secret scanning y Push protection activados** en GitHub (verificado vía API). GitHub no ejecuta `.env.local` ni `.env.supabase` porque están fuera del repositorio.
- El token de GitHub vive solo en el llavero de macOS; no quedan helpers en `~/.gitconfig` que dependan de rutas temporales.

---

## 12. Registro de avance

| Fecha | Avance |
|---|---|
| 13 dic 2026 | Análisis del GeoPackage, informe y mapas exploratorios |
| 13 dic 2026 | Generación de JSON/GeoJSON estáticos |
| 13 dic 2026 | Dashboard Next.js + Leaflet y pruebas de interfaz |
| 13 dic 2026 | README, licencia, `.gitignore` y flujo de GitHub Pages |
| 13 dic 2026 | Verificación de Postgres.app 19 + PostGIS 3.7 |
| 13 dic 2026 | Creación de `geoportal_elecciones` y carga completa (24/221/1.235/2.609/27.690) |
| 13 dic 2026 | API PostGIS con respaldo estático y paridad total con los JSON |
| 13 dic 2026 | Exportación estática y modo servidor validados |
| 13 dic 2026 | Memoria del proyecto y documentación actualizada |
| 13 dic 2026 | Commit inicial `56f7fab` en la rama `main` |
| 13 dic 2026 | Pestaña **Más votados** (alcalde y prefecto con más votos) y ranking por dignidad |
| 13 dic 2026 | Auditoría de secretos en el árbol y el historial; documentación de Vercel y `DATABASE_SSL` |
| 13 dic 2026 | Repositorio publicado en GitHub y GitHub Pages habilitado con Actions |
| 13 dic 2026 | Push de `18c5b74`, clon de verificación limpio, Pages y dos flujos en `success` |
| 20 dic 2026 | Los servidores locales se detuvieron al reiniciar la sesión; se reinicia `npm run dev` en `localhost:3000` (`200`) |
| 20 dic 2026 | Memoria actualizada con estado publicado, seguridad, Git y solución de problemas |

---

## 13. Solución de problemas

| Síntoma | Causa probable | Solución |
|---|---|---|
| El dashboard queda en “Cargando resultados” | Se abrió `out/index.html` con `file://` | Servir con `npx serve out` o `python3 -m http.server` |
| No aparece la insignia “PostGIS local” | `DATABASE_URL` ausente o base caída | Revisar `web/.env.local` y reiniciar `npm run dev` |
| `psql: command not found` | Postgres.app no está en `PATH` | Usar `/Applications/Postgres.app/Contents/Versions/19/bin/psql` |
| `password authentication failed` | Usuario o URL incorrectos | Ajustar `DATABASE_URL`; la base local no usa contraseña |
| La API devuelve datos viejos | Caché del proceso o de los JSON | Reiniciar `npm run dev`; regenerar `web/public/data` |
| GitHub Pages muestra 404 en assets | Falta la ruta base | Compilar con `NEXT_PUBLIC_BASE_PATH=/nombre-repositorio` |
| `localhost:3000` no carga / «Se conectó pero no responde» | El proceso `next dev` fue detenido al reiniciar la sesión; no hay nadie escuchando en el puerto | Comprobar con `lsof -nP -iTCP:3000 -sTCP:LISTEN`; si está vacío, `cd web && npm run dev` y esperar «Ready in…» |
| Servidor estático caído en `4173`/`4174` | Igual: el proceso de `http.server` fue cancelado | `cd web && python3 -m http.server 4174 --directory out` |

# Geoportal electoral · Ecuador 2026

Dashboard interactivo de resultados de las **elecciones seccionales 2026**: alcaldes por cantón y prefectos por provincia, con mapa, ranking de organizaciones políticas, carreras más reñidas y tabla completa de territorios.

> Resultados **preliminares** del Consejo Nacional Electoral (CNE), corte del 1 de diciembre de 2026. No incluye todas las dignidades.

La bitácora de decisiones, validaciones y pendientes está en [`MEMORIA_PROYECTO.md`](MEMORIA_PROYECTO.md).

## Qué muestra

- **Mapa coroplético interactivo** de cantones (alcaldes) y provincias (prefectos).
- Cuatro lecturas del mapa: **organización ganadora**, **participación**, **actas pendientes** y **margen de victoria**.
- **Detalle por territorio**: ganador, segundo lugar, margen, participación, actas, electores, votos válidos, nulos/blancos y todos los candidatos.
- **Ranking de organizaciones** por alcaldías/provincias ganadas o por votos. Al hacer clic se resalta en el mapa.
- **Más votados**: el alcalde y el prefecto con más votos absolutos, con un ranking por dignidad y acceso directo al detalle.
- **Carreras más reñidas** y tabla completa con búsqueda y ordenamiento.
- Diseño responsive. Funciona como sitio 100 % estático y, en local, puede leer los datos directamente desde **PostGIS**.

## Demo local

Requisitos: Node.js 18 o superior. Para la base local, PostgreSQL con PostGIS (probado con Postgres.app 19 y PostGIS 3.7) y Python 3.10 o superior.

### 1. Instalar dependencias

```bash
cd web
npm install
cd ..
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
```

### 2. Cargar PostGIS (opcional)

Si tienes Postgres.app, crea una base dedicada y carga las capas y los resultados:

```bash
cp web/.env.example web/.env.local      # ajusta el usuario de DATABASE_URL
.venv/bin/python scripts/cargar_postgis.py
```

El cargador crea la base `geoportal_elecciones` si no existe, aplica `db/migrations/*.sql` y carga provincias, cantones, parroquias, territorios y resultados. No toca otras bases ni el GeoPackage original.

### 3. Ejecutar el dashboard

```bash
cd web
npm run dev
```

Abre <http://localhost:3000>. En desarrollo, el dashboard pide los datos a `/data/*` y Next los reescribe a `/api/datos/*`, que consulta PostGIS. La insignia **PostGIS local** confirma que la base respondió. Si `DATABASE_URL` no está definida o la base falla, la API cae automáticamente a los JSON de `web/public/data/`.

### 4. Generar el sitio estático

```bash
cd web
npm run build
```

El sitio queda en `web/out/`. Puedes servirlo con cualquier servidor estático:

```bash
npx serve out
```

Para una versión de servidor con la API PostGIS en producción:

```bash
cd web
npm run build:server
npm start
```

> No abras `out/index.html` con `file://`: el navegador bloquea la carga de los JSON por seguridad y el dashboard se queda cargando.

## Estructura

```text
.
├── capas/                        # datos originales (ignorados por Git)
│   ├── elecciones_2026.gpkg
│   ├── resultados.csv
│   └── LEEME.txt
├── scripts/
│   ├── gpkg.py                   # lector mínimo de GeoPackage sin GDAL
│   ├── generar_datos_web.py      # genera los JSON/GeoJSON estáticos
│   └── cargar_postgis.py         # carga el GeoPackage en PostgreSQL + PostGIS
├── db/migrations/
│   ├── 0001_esquema.sql          # tablas, claves e índices
│   └── 0002_vistas.sql           # vistas para el dashboard y QGIS
├── web/
│   ├── app/
│   │   ├── api/datos/[archivo]/  # API que sirve los datos desde PostGIS
│   │   └── …                     # páginas del App Router
│   ├── components/
│   │   ├── Dashboard.jsx         # estado, KPIs, tablas y paneles
│   │   ├── ElectionMap.jsx       # mapa Leaflet
│   │   └── MasVotados.jsx        # pestaña de alcalde y prefecto más votados
│   ├── lib/
│   │   ├── colors.js             # escalas de color y leyendas
│   │   ├── db.js                 # pool de PostgreSQL
│   │   ├── datasets.js           # consultas que arman los JSON
│   │   └── orgs.js               # nombres cortos y colores de organizaciones
│   ├── public/data/              # datos estáticos (sí se versionan)
│   ├── .env.example              # plantilla de DATABASE_URL
│   └── next.config.mjs
├── requirements.txt              # shapely + psycopg
├── MEMORIA_PROYECTO.md           # bitácora de avance y decisiones
├── analisis/                     # informe y mapas del análisis exploratorio (ignorado)
└── .github/workflows/pages.yml   # publicación en GitHub Pages
```

## Datos

Hay dos fuentes equivalentes, con los mismos nombres y la misma estructura:

- **PostGIS local** (`geoportal_elecciones`): la usa `npm run dev` y `npm run build:server` mediante `/api/datos/*`.
- **JSON estáticos** (`web/public/data/`): los usa la exportación estática para GitHub Pages.

| Archivo | Contenido |
|---|---|
| `catalogo.json` | título, corte, fuente y dignidades disponibles |
| `mapa_<dignidad>.geojson` | polígonos con atributos del ganador y métricas |
| `tops_<dignidad>.json` | una fila por territorio (ganador, segundo, margen, participación) |
| `detalle_<dignidad>.json` | detalle por territorio con todos los candidatos |
| `organizaciones_<dignidad>.json` | votos y territorios ganados por organización |
| `resumen_<dignidad>.json` | totales y KPIs de la dignidad |

Para regenerar los JSON estáticos desde el GeoPackage:

```bash
.venv/bin/python scripts/generar_datos_web.py
```

El GeoPackage original debe estar en `capas/elecciones_2026.gpkg`. El generador no modifica el original.

### Base de datos local

`scripts/cargar_postgis.py` lee el mismo GeoPackage y carga:

| Tabla | Filas | Contenido |
|---|---:|---|
| `provincias` | 24 | polígonos provinciales |
| `cantones` | 221 | polígonos cantonales |
| `parroquias` | 1.235 | polígonos parroquiales |
| `territorios` | 2.609 | una fila por dignidad y territorio, con ganador, segundo y participación |
| `resultados` | 27.690 | todos los candidatos y sus votos |

Las migraciones crean índices GiST y las vistas `vw_mapa_alcalde`, `vw_mapa_prefecto` y `vw_territorios`, útiles para QGIS. Todo queda en EPSG:4326 y el cargador verifica que no haya geometrías inválidas.

La conexión se configura en `web/.env.local`:

```bash
cp web/.env.example web/.env.local
# DATABASE_URL=postgresql://rosy@localhost:5432/geoportal_elecciones
```

La API (`/api/datos/<archivo>`) arma los mismos JSON que el generador de Python y responde con la cabecera `X-Fuente-Datos: postgis`. Si la base no responde, devuelve los archivos estáticos con `X-Fuente-Datos: estatico`.

### Claves y nombres

- Une siempre por **`ID`** (`PRO-11`, `CAN-305`, `PAR-285`), nunca por nombre.
- Hay **2 cantones llamados BOLIVAR**, **2 OLMEDO** y **51 nombres de parroquia repetidos**.
- `LISTAS` es un entero con números concatenados en alianzas (`1002003004012020` = listas 100, 200, 300, 401 y 2020). Trátalo como texto.

### Cobertura y limitaciones

- **221 de 222 cantones** tienen polígono: falta **Sevilla Don Bosco** (`CAN-927`). Sus resultados sí aparecen en la tabla.
- **Galápagos no elige prefecto**: hay 23 provincias con elección de prefecto, no 24.
- El mapa inicial excluye Galápagos del encuadre para no perder detalle del continente; puedes navegar hasta ella.
- Solo se incluyen **alcaldes y prefectos**. Concejalías, juntas parroquiales y CPCCS quedan fuera de esta versión.
- Los porcentajes pueden variar con el escrutinio final. Hay **1,08 % de actas pendientes** y **5,09 % con novedad** a nivel provincial.

### Calidad de datos

El análisis exploratorio dejó estos hallazgos relevantes (detalle en `analisis/informe_datos.md`):

- Tres parroquias están asignadas a un cantón homónimo equivocado: `PAR-240` MEMBRILLO y `PAR-3110` QUIROGA (BOLÍVAR/Carchi → BOLÍVAR/Manabí) y `PAR-1130` EL CARMEN DE PIJILI (CAMILO PONCE ENRÍQUEZ → SANTA ISABEL). No afecta a alcaldes ni prefectos, pero debe corregirse antes de publicar mapas parroquiales.
- En las filas de **CPCCS**, `válidos + nulos + blancos` no cuadra con los sufragantes. No se usan en este dashboard. Para participación se usan las filas de prefecto.
- Los datos son preliminares: la participación baja en algunos cantones amazónicos se explica en parte por actas pendientes, no solo por ausentismo.

## Publicar

### GitHub Pages

El repositorio incluye el flujo `.github/workflows/pages.yml`, que compila el sitio y lo publica en cada push a `main`. Solo hay que activarlo una vez:

1. Sube el repositorio a GitHub.
2. Ve a **Settings → Pages → Build and deployment → Source** y elige **GitHub Actions**.
3. Haz push a `main` o ejecuta el flujo manualmente desde **Actions**.

El flujo calcula solo la ruta base (`/<repositorio>` o vacía para `<usuario>.github.io`) y publica `web/out`. `npm run build` activa `STATIC_EXPORT=1`, así que no necesita base de datos: si no hay `DATABASE_URL`, la API de build usa los JSON de `web/public/data/`.

También puedes compilar y publicar a mano:

```bash
cd web
NEXT_PUBLIC_BASE_PATH=/nombre-del-repositorio npm run build
```

El proyecto usa `output: "export"` y `trailingSlash`, y `web/public/.nojekyll` evita el procesamiento de Jekyll. Si el repositorio se publica en la raíz de un dominio, omite `NEXT_PUBLIC_BASE_PATH`.

### Vercel / Netlify

El proyecto Next.js está en `web/`, así que configura **Root Directory: `web`**.

**Opción A · estático, sin base de datos**

- **Build command:** `npm run build`
- **Output directory:** `out`
- No requiere variables de entorno. Usa los JSON versionados en `web/public/data/`.

**Opción B · con PostGIS en Supabase u otra base remota**

- **Build command:** `npm run build:server`
- **Environment Variables:** `DATABASE_URL` (obligatoria) y, si hace falta, `DATABASE_SSL`.
- No definas `NEXT_PUBLIC_DATABASE_URL` ni ninguna clave con prefijo `NEXT_PUBLIC_`: todo lo público termina en el navegador.
- Usa la cadena del **pooler de transacciones** de Supabase (puerto `6543`) para funciones serverless. La conexión directa por `5432` agota conexiones con facilidad.
- La API `/api/datos/*` usa `force-static`: con `DATABASE_URL` disponible, los JSON se generan **durante el build**. Si cambian los resultados en la base, vuelve a desplegar para refrescarlos.
- Si `DATABASE_URL` falta o la base no responde al compilar, el build cae automáticamente a `web/public/data/`.

Checklist de Vercel:

1. Importa el repositorio y elige **Root Directory** `web`.
2. En **Settings → Environment Variables**, agrega `DATABASE_URL` para Production, Preview y Development.
3. Si usas Supabase, copia la cadena del pooler y no la clave `service_role`; este proyecto no la necesita.
4. Despliega y verifica la insignia **PostGIS local** o la cabecera `X-Fuente-Datos: postgis` en `/api/datos/catalogo.json`.
5. Rota cualquier credencial que se haya compartido por chat antes de conectar la base real.

## Seguridad

- **Auditoría antes de publicar:** se revisaron todos los archivos versionados y todo el historial de Git. No hay tokens, claves privadas ni cadenas de conexión con contraseña; solo aparecen marcadores de ejemplo como `<usuario>:<token>` en la guía.
- **No hay claves ni tokens en el repositorio.** `.env`, `.env.*` y `web/.env.local` están ignorados por Git; solo se versionan los `.env.example` sin valores.
- La conexión local vive en `web/.env.local` (`DATABASE_URL`). No la subas.
- El archivo `.env.supabase` contiene credenciales de Supabase y **no debe subirse**.
- Las credenciales compartidas por chat deben considerarse expuestas: **rota la `secret key` de Supabase y el token de GitHub** antes de publicar.
- En GitHub, activa **Settings → Code security → Secret scanning** y **Push protection** para bloquear futuros commits con secretos.
- La API usa `import "server-only"` y el pool de PostgreSQL solo se ejecuta en el servidor. En una versión publicada, limita la lectura con RLS y usa funciones `SECURITY DEFINER` para escrituras, como indica `GUIA_GEOPORTAL_A_SENCILLO.md`.
- Una conexión SQL directa no aplica RLS: si publicas la API, usa un rol de base de datos de **solo lectura** para el dashboard.

## Créditos

- Datos: [Consejo Nacional Electoral del Ecuador](https://elecciones.cne.gob.ec/).
- Cartografía base: [OpenStreetMap](https://www.openstreetmap.org/copyright) y [CARTO](https://carto.com/attributions).
- Librerías: [Next.js](https://nextjs.org/), [React](https://react.dev/), [Leaflet](https://leafletjs.com/).

## Licencia

Código bajo licencia MIT. Los datos electorales pertenecen al CNE y se usan con fines informativos.

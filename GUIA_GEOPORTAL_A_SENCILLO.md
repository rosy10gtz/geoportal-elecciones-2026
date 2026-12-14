# Geoportal sencillo: guía A

De una carpeta con datos espaciales a un geoportal publicado: una base PostgreSQL + PostGIS, QGIS para editar y un sitio web que muestra los cambios al momento. Sirve con **cualquier temática**: turismo, catastro, ambiente, riesgos, salud, infraestructura, patrimonio. Cambian las tablas y los nombres; el flujo, las decisiones y los errores son los mismos.

Al terminar, el geoportal **funciona en el equipo** (`http://localhost:3000`), su código está en **GitHub** y queda **listo para publicarse**. Publicarlo en Vercel, con sus tokens y despliegues, es la [guía B](GUIA_GEOPORTAL_B_GESTION.md); ahí está también el geoportal con cuentas, permisos, archivos subidos e historial.

Los nombres entre `<…>` se reemplazan por los propios. Los ejemplos usan nombres neutros: `zona` (polígonos), `lugar` (puntos), `recorrido` (líneas) y `aporte` (puntos que agrega el público).

**Esta guía no lleva valores de claves:** dice qué son y dónde se guardan. Los datos concretos de cada proyecto (direcciones, nombres de capas, comandos) van en un archivo aparte, `FICHA_PROYECTO.md`.

## 0. Para el asistente de IA que lea esta guía

Si eres un asistente y un usuario te comparte este archivo para hacer su geoportal, trabaja así:

1. **Confirma primero que este es el caso.** Con las preguntas de la sección 1 decide si alcanza el geoportal sencillo de esta guía o hace falta el de gestión (guía B). Casi todo lo demás se deriva de eso.
2. **Pregunta poco.** Tres preguntas que cambien cómo funciona el sistema valen más que diez. No preguntes lo que se puede ver en los datos (proyección, tipo de geometría, columnas): ábrelos y revísalos.
3. **Adapta los nombres a la temática del usuario.** Los de esta guía son de relleno. No copies tablas ni campos que el usuario no necesite.
4. **Sigue el orden de la sección 4.** Cada paso se verifica antes del siguiente; no se construye el sitio sin haber probado la conexión y cargado una capa.
5. **Comprueba, no supongas.** Abre la URL, mira una captura de la interfaz, ejecuta las pruebas, revisa que no haya claves en lo que descarga el navegador. Una interfaz no está lista hasta haberla visto.
6. **Nunca pidas ni escribas claves en el chat.** Indica en qué archivo van. Una clave que pasó por un chat se considera expuesta.
7. **Lo que toca datos reales se confirma antes:** cargas, borrados y migraciones en producción. Y antes de un cambio grande, respaldo (receta 7.3).
8. **Empieza por lo mínimo que funcione** y agrega recetas de la sección 7 solo cuando el usuario las necesite.
9. **Los marcos cambian rápido.** Antes de escribir código de Next.js u otro marco, lee la documentación de la versión instalada (`node_modules/next/dist/docs/`), no la que recuerdes.

## 1. ¿Sencillo o con gestión?

Tres preguntas deciden el camino:

1. ¿Quién edita los datos: una o dos personas que saben usar QGIS, o varias personas desde el navegador?
2. ¿Hay información que no todos deben ver, o basta con «publicado / no publicado»?
3. ¿Hay que guardar archivos (PDF, fotos propias) o llevar registro de quién cambió qué?

| | **Camino A: sencillo** | **Camino B: con gestión** |
|---|---|---|
| Quién edita | Pocas personas, en QGIS | Varias cuentas, desde el navegador (y QGIS para lo técnico) |
| Quién ve | Todo el público | Solo quien inicia sesión, o público con partes reservadas |
| Piezas | Base + sitio | Base + API propia + sitio |
| Cuentas y permisos | No hay | Cuentas creadas por un administrador, permisos por cuenta |
| Fotos y documentos | Por enlace | Subidos y guardados |
| Historial y revisión | No | Bitácora de todo; cambios que esperan aprobación |
| Tiempo de construcción | Días | Semanas |
| Conviene cuando | Se quiere mostrar información y mantenerla viva con poco esfuerzo | Se lleva un padrón o inventario con datos reservados, documentos y responsabilidad sobre los cambios |

```
Camino A   QGIS ──edita──► PostgreSQL + PostGIS ◄──lee── Sitio web ◄── Navegador

Camino B   Navegador ──► Sitio web ──► API propia ──► PostgreSQL + PostGIS ◄── QGIS
                         (puente,      (permisos,
                          cookie)       reglas)
```

**Regla práctica:** si la respuesta a las preguntas 2 y 3 es «no», el camino es A. Se puede empezar en A y pasar a B después, pero no se parchea: A no tiene dónde poner permisos. Si desde el inicio se sabe que habrá cuentas, se empieza en B.

Lo común a los dos caminos: PostgreSQL + PostGIS como única fuente de datos, un sitio en Next.js con Leaflet, el código en GitHub, y la regla de que **el navegador nunca recibe claves**.

Esta guía cubre el camino A completo. El camino B está en la [guía B](GUIA_GEOPORTAL_B_GESTION.md).

## 2. Qué usar y qué no usar

| Decisión | Usar | No usar | Por qué |
|---|---|---|---|
| Base de datos | PostgreSQL + PostGIS | Archivos GeoJSON sueltos en el repositorio; bases sin funciones espaciales | Los cálculos (áreas, distancias, solapes, recortes) se hacen bien y rápido en la base |
| Dónde alojar la base | Supabase, usado **solo como base de datos** | Depender de su librería cliente, su autenticación o su almacenamiento, si algún día se va a mover | Con SQL estándar y una `DATABASE_URL`, pasar a un servidor propio no toca el código |
| Proyección para guardar | Camino A: 4326. Camino B con mediciones: la UTM de la zona | Mezclar proyecciones entre tablas | Áreas y longitudes solo son correctas en una proyección métrica; la API entrega siempre 4326 |
| Fotos y documentos | A: enlaces. B: subidos, en una tabla de la base (hasta que el volumen pida otra cosa) | Guardar archivos en el disco del servidor de un servicio sin estado | En plataformas como Vercel el disco no persiste; en la base, el respaldo lo incluye todo |
| Lectura de KML, shapefile, GeoJSON del usuario | En el navegador (`shpjs`, `@tmcw/togeojson`) | Subirlos al servidor solo para verlos | No gastan servidor ni base, y no chocan con el límite de tamaño por petición |
| Mapa base | Teselas de Esri u OpenStreetMap, sin clave y con atribución | Proveedores que exigen clave | Una clave menos que cuidar, y no se rompe cuando el proveedor cambia sus condiciones |
| Entrega de capas | GeoJSON completo por capa | Teselas vectoriales desde el primer día | Con miles de entidades GeoJSON funciona; `ST_AsMVT` se agrega cuando una capa de verdad crece |
| Publicación | GitHub Actions con la CLI de Vercel | Suponer que un `git push` lo publica todo | Un push publica código; **no** aplica migraciones ni carga datos |
| Validación | En la base (`CHECK`, `NOT NULL`) **y** en la API | Solo en el formulario | QGIS escribe directo a la base y se salta todo lo que valide el sitio |

## 3. Lo que hay que tener antes de empezar

Cada clave la crea **el usuario en su propia cuenta** y la guarda él mismo en el archivo indicado. El asistente dice cuál hace falta, dónde se obtiene y dónde se guarda; nunca la pide, la muestra ni la escribe en el chat, en el código o en esta guía.

### Cuentas

| Servicio | Crear cuenta | Para qué |
|---|---|---|
| GitHub | <https://github.com/signup> | Guardar el código y publicar con Actions |
| Supabase | <https://supabase.com/dashboard/sign-up> | La base de datos. Proyecto nuevo: <https://supabase.com/dashboard/new> |

### Claves y dónde se obtienen

| Qué | Dónde se obtiene | Dónde se guarda |
|---|---|---|
| Token clásico de GitHub, permisos `repo` y `workflow` | <https://github.com/settings/tokens> → Generate new token → **Generate new token (classic)**. Se muestra una sola vez | `C:\Users\<tú>\.git-credentials-<usuario>`, fuera del proyecto |
| Id numérico de la cuenta de GitHub (no es secreto) | <https://api.github.com/users/usuario>, campo `id` (cambiando `usuario` por el propio) | En el correo `noreply` de `git config` |
| Ref y URL del proyecto de Supabase | <https://supabase.com/dashboard/projects> → abrir el proyecto: el ref es la parte de la dirección después de `/project/`; la URL es `https://<ref>.supabase.co` | `.env.supabase` |
| Contraseña de la base | La que se puso al crear el proyecto. Si se perdió, se restablece en el proyecto → Database → Settings → **Reset database password** | `.env.supabase` |
| Cadena de conexión | En el proyecto, botón **Connect** (arriba) → pestaña de cadena de conexión → **Session pooler** y **Transaction pooler**. Trae `[YOUR-PASSWORD]` para reemplazar | `.env.supabase` |
| Clave publicable (`sb_publishable_…`) | En el proyecto → Project Settings → **API Keys** | `.env.supabase` y variable del servidor en Vercel |

### Dónde se cargan

| Destino | Enlace | Qué va ahí |
|---|---|---|
| Archivos locales | `.env.supabase` y `.env.local` en la carpeta del proyecto | Todo lo anterior, para trabajar en el equipo. Ignorados por Git |

Los menús de estos servicios cambian de lugar con frecuencia: si un enlace o un nombre de menú no coincide, buscar el mismo concepto (token de acceso, cadena de conexión, claves de API) en la configuración de la cuenta o del proyecto.

No hacen falta: la clave secreta (`sb_secret_`), la `service_role`, ni los "Signing Keys" de Vercel.

Si una clave se expone (chat, correo, captura de pantalla, commit), se revoca en la misma página donde se creó y se genera otra.

### Programas para trabajar y probar en el equipo

Todo se prueba primero en el navegador del propio equipo (`http://localhost:<puerto>`), antes de publicar.

| Programa | Para qué | Dónde se descarga | Comprobar |
|---|---|---|---|
| Node.js (versión LTS actual; trae `npm`) | Ejecutar el sitio y la API | <https://nodejs.org> | `node -v` |
| Git | Versiones y subir a GitHub | <https://git-scm.com/downloads> | `git --version` |
| GitHub CLI (`gh`) | Crear el repositorio e iniciar sesión desde la terminal | <https://cli.github.com> | `gh --version` |
| Python 3 | Scripts que cargan las capas | <https://www.python.org/downloads/> | `python --version` |
| QGIS | Revisar y editar los datos | <https://qgis.org/download/> | Abre |
| Un navegador y un editor de código | Ver el resultado y editar | Cualquiera | |

Las librerías no se instalan a mano una por una: `npm install` en cada carpeta con `package.json` trae las de JavaScript, y `pip install -r scripts/requirements.txt` (dentro de un entorno `python -m venv`) trae `geopandas`, `pyogrio` y `psycopg`. No hace falta Docker ni un servidor web aparte.

| Pieza | Para qué | Costo |
|---|---|---|
| GitHub | Guardar el código y publicar | Gratis |
| Supabase | Base de datos espacial | Gratis hasta 500 MB; se pausa tras 7 días sin uso |
| QGIS | Editar y revisar datos | Gratis |
| Mapa base (Esri, OpenStreetMap) | Fondo del mapa, sin clave | Gratis con atribución |

## 4. Paso a paso

### Paso 1. Carpeta y Git

```bash
git init -b main
git config --local user.name "<usuario>"
git config --local user.email "<id>+<usuario>@users.noreply.github.com"
git config --local --replace-all credential.helper ""
git config --local --add credential.helper "store --file=C:/Users/<tú>/.git-credentials-<usuario>"
git config --local credential.interactive false
```

El `<id>` sale de `https://api.github.com/users/<usuario>`. El archivo de credenciales lleva una línea: `https://<usuario>:<token>@github.com`. Configurar la identidad **en el repositorio** (`--local`) evita que un proyecto salga con la cuenta de otro cuando en el equipo hay varias.

`.gitignore` **antes** del primer commit:

```gitignore
node_modules/
.next/
dist/
.env
.env.*
!.env.example
.vercel/
/capas/
/respaldos/
GUIA_GEOPORTAL*.md
FICHA_PROYECTO.md
CREDENCIALES*.md
```

Las carpetas se anclan con `/` al inicio: `capas/` sin la barra también deja fuera una carpeta `src/.../capas/` de código, y el sitio falla al publicarse desde GitHub aunque funcione en el equipo.

Estructura que ha funcionado:

```
<proyecto>/
├── capas/           Datos originales. No se modifican y no van a GitHub
├── db/migrations/   SQL numerado: 001_…, 002_…
├── scripts/         Cargadores en Python
├── web/             El sitio
├── respaldos/       Fuera de Git
└── ARQUITECTURA.md  Qué hay, por qué, y qué falta. Se actualiza con cada cambio
```

### Paso 2. Probar la conexión a la base

| Modo | Puerto | Usuario | Úsalo para |
|---|---|---|---|
| Pooler de sesión | 5432 | `postgres.<ref>` | Migraciones, carga con scripts y respaldos |
| Pooler de transacción | 6543 | `postgres.<ref>` | **QGIS, ArcGIS Pro y la API publicada** |
| Directa `db.<ref>.supabase.co` | 5432 | `postgres` | Solo con IPv6; en muchas redes no resuelve |

`<ref>` es el identificador del proyecto de Supabase (aparece en su URL).

PostGIS: `CREATE EXTENSION IF NOT EXISTS postgis WITH SCHEMA extensions;`

### Paso 3. Revisar los datos antes de diseñar nada

Abrir cada capa y anotar: proyección (`.prj`), codificación (`.cpg`), tipo de geometría, geometrías inválidas, columnas útiles y sobrantes, duplicados. De aquí salen decisiones que después cuesta cambiar:

- **Proyección de trabajo.** Si solo se muestra, todo en 4326. Si se miden áreas o longitudes, se guarda en la UTM de la zona y la API entrega 4326. Si el área de estudio cruza dos zonas UTM, se elige una sola cuando el tramo que sobresale es corto: el error es despreciable y se evita mezclar.
- **Lo que el dueño de los datos descarta.** Se anota la fecha y se deja una lista de exclusión en el cargador, para que una recarga no lo vuelva a traer.

### Paso 4. Migraciones

- Todo el esquema en `db/migrations/NNN_nombre.sql`, numerado y en orden. Una tabla `schema_migraciones` anota las aplicadas.
- Escritas para poder ejecutarse más de una vez (`IF NOT EXISTS`, `CREATE OR REPLACE`).
- **Una migración aplicada no se edita:** se escribe otra.
- **Orden al publicar:** primero la migración en la base, después el código que la usa. Un push no cambia la base.
- Lo que se corrige a mano en la base publicada también se deja escrito (en una migración).

### Paso 5. Cargar los datos

1. El original no se toca: el cargador lee de `capas/` y escribe en la base.
2. Indicar la codificación al leer (muchas fuentes oficiales usan WINDOWS-1252).
3. Reproyectar al cargar (`to_crs(...)` en geopandas, `-t_srs` en ogr2ogr).
4. Corregir geometrías (`ST_MakeValid`) y omitir duplicados exactos.
5. El cargador debe ser **repetible**: ejecutarlo dos veces no duplica nada. Solo llena tablas vacías, para no pisar lo editado en QGIS.
6. La simbología (color, grosor, clases por atributo) se define en el cargador y viaja con la capa en una columna (`estilo`): el sitio la lee y arma la leyenda sola.

### Paso 6. Construir el sitio

Cómo está hecho, en la sección 5; el mapa, en la 6. Las funciones opcionales (fotos por enlace, archivos propios, respaldos) son las recetas de la sección 7; los avisos por Telegram están en la guía B.

### Paso 7. Probar en local

El sitio se enciende en el propio equipo con `npm run dev` dentro de `web/` y se abre en cualquier navegador con una dirección y un puerto: `http://localhost:3000`. `localhost` es el propio equipo; el número es el puerto donde escucha el sitio. La base es la de Supabase: no hay que instalar ninguna.

- Al arrancar, la terminal muestra dos direcciones: **Local** (`http://localhost:<puerto>`) y **Network** (`http://<IP del equipo>:<puerto>`). La segunda sirve para abrirlo desde el celular conectado a la misma red; si no abre, el cortafuegos del equipo está bloqueando ese puerto.
- **Puerto propio y fijo por proyecto** (`next dev -p 3100`): con el de fábrica, dos proyectos abiertos a la vez chocan.
- El sitio se recarga solo al guardar un archivo. Se detiene con `Ctrl + C` en su terminal.
- Esa dirección solo existe mientras la terminal está abierta y solo dentro del equipo o de la red: no es una publicación.

Antes de seguir:

- [ ] La página abre con sus capas sobre el mapa base, y caen donde deben (si no, es la proyección).
- [ ] Los acentos se ven bien.
- [ ] La consola del navegador (F12) no muestra errores.
- [ ] `npm run build` termina sin errores: es lo que hará la plataforma al publicar.

### Paso 8. GitHub

El repositorio se crea una vez:

```bash
gh repo create <usuario>/<repo> --private
git remote add origin https://<usuario>@github.com/<usuario>/<repo>.git
git add -A
git grep --cached -nIE 'ghp_|vcp_|sb_secret|sb_publishable|eyJhbGci'   # debe salir vacío
git commit -m "..." && git push -u origin main
```

Después, cada cambio probado se sube con tres órdenes. Un asistente de IA puede hacerlo solo al terminar cada cambio, si se le pide:

```bash
git add -A
git commit -m "Qué cambió y para qué"
git push
```

- **Un commit por cambio que funciona**, con un mensaje que diga qué hace. Es el historial del proyecto y el punto al que se puede volver.
- `git status` antes de `git add -A`: muestra qué va a entrar. Si aparece un `.env`, falta en `.gitignore`.
- La búsqueda de claves (`git grep --cached …`) se repite antes de cada push; debe salir vacía.
- Con una sola cuenta de GitHub en el equipo basta `gh auth login` y se puede omitir la configuración de credenciales del paso 1, que es para quien maneja varias cuentas.
- Repositorio **privado** mientras no se haya revisado que no hay claves ni datos personales.
- Volver atrás: `git log --oneline` lista los commits; `git revert <id>` deshace uno sin borrar el historial.

### Paso 9. Conectar QGIS

Capa → Administrador de fuentes de datos → PostgreSQL → Nueva:

| Campo | Valor |
|---|---|
| Anfitrión | `aws-0-<region>.pooler.supabase.com` |
| Puerto | `6543` |
| Base de datos | `postgres` |
| Modo SSL | `require` |
| Usuario | `editor_qgis.<ref>` |
| Contraseña | La del rol, guardada en `.env.supabase`; se escribe tal cual |

- Conviene un **rol limitado para QGIS** con permisos solo sobre las capas que edita, no el usuario dueño de la base.
- Guardar en QGIS es publicar: en unos segundos se ve en el sitio.
- ArcGIS Pro: Insertar → Conexiones → Base de datos → PostgreSQL, instancia `host,6543`. Solo para ver.

### Paso 10. Dejar el sitio listo para publicar

Aquí no se publica nada ni se pide ningún token: solo se deja el sitio de modo que publicarlo después sea ejecutar una orden. Vercel es una plataforma **sin estado**: cada petición puede caer en una máquina distinta y el disco no se conserva.

- [ ] **Las claves se leen de variables de entorno** (`process.env.…`), nunca escritas en el código. Las mismas de `.env.local` se cargarán después en Vercel.
- [ ] **Ninguna variable con prefijo `NEXT_PUBLIC_`**, y el archivo que habla con la base empieza con `import "server-only"`.
- [ ] **Nada se guarda en el disco ni en la memoria del servidor** entre una petición y otra: todo lo que debe durar va a la base.
- [ ] **Hay una ruta de salud** (`/api/estado`) que lee una tabla real. La usarán la verificación y la tarea que evita la pausa de la base.
- [ ] **`npm run build` termina sin errores** dentro de `web/`: es exactamente lo que ejecutará la plataforma.
- [ ] **El sitio vive en una sola carpeta** (`web/`) con su `package.json`: esa será la carpeta raíz del proyecto en Vercel.
- [ ] **`.vercel/` y `.env.*` están en `.gitignore`**, y lo último probado está subido a GitHub.
- [ ] `npm audit` sin avisos críticos.

Ojo con la base: el plan gratuito de Supabase la pausa tras 7 días sin actividad, también mientras se trabaja solo en local. Si pasa, se reactiva en su panel; la tarea que lo evita se instala al publicar.

Con esto termina esta guía. La publicación está en la sección 1 de la [guía B](GUIA_GEOPORTAL_B_GESTION.md).

## 5. Cómo está hecho

### Tablas

Una tabla por capa, todas en EPSG:4326:

| Tabla | Geometría | Campos clave |
|---|---|---|
| `zona` | `MultiPolygon` | `id` (código), `nombre`, `descripcion` |
| `lugar` | `Point` | `nombre`, `descripcion`, `foto_url`, `foto_credito`, `zona_id`, `publicado` |
| `recorrido` | `LineString` | `nombre`, `descripcion`, `color`, `publicado` |
| `aporte` | `Point` | Lo que agrega el público. Arranca vacía; mismos campos que `lugar` |

Lo que escribe el público va en **su propia tabla**, no mezclado con los datos del administrador: en QGIS se ve como una capa aparte, fácil de revisar, corregir o borrar.

- **Clave primaria** en todas las tablas: sin ella QGIS no deja editar.
- **`actualizado_en`** con un disparador que lo actualiza en cada guardado: el sitio lo usa para saber qué cambió.
- **Validación en la base** (`CHECK`, `NOT NULL`).
- **Disparadores para lo automático**: por ejemplo, que cada punto tome su zona según el polígono donde cae.
- **Casilla `publicado`**: permite preparar algo en QGIS sin mostrarlo todavía.

### Seguridad de la base

```sql
ALTER TABLE lugar ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON lugar FROM anon, authenticated;
GRANT SELECT ON lugar TO anon, authenticated;
CREATE POLICY lectura_publica ON lugar FOR SELECT TO anon, authenticated USING (publicado);
```

- El público solo lee lo publicado.
- Las escrituras del público pasan por **una función** (`SECURITY DEFINER`) que valida: largo de los textos, que los enlaces sean `https`, que el punto caiga dentro del área de estudio y un tope de envíos por hora.

### Funciones que consulta el sitio

Una función por capa que devuelve GeoJSON (`ST_AsGeoJSON`), más una función de **huella**:

```sql
-- cambia cuando se agrega, edita o borra algo
SELECT count(*) || '|' || max(actualizado_en) FROM lugar;
```

El sitio pregunta la huella cada 2 a 3 segundos; si cambió, vuelve a pedir esa capa. Los cálculos espaciales van en la base, no en el navegador. Ejemplo: los puntos a menos de cierta distancia de una línea (`ST_DWithin` sobre `geography`), ordenados a lo largo de ella con `ST_LineLocatePoint`.

### El sitio

```bash
npx create-next-app@latest web --ts --tailwind --app --src-dir --use-npm --yes
cd web && npm install leaflet server-only && npm install -D @types/leaflet @types/geojson
```

| Archivo | Qué hace |
|---|---|
| `src/lib/servidor.ts` | Único lugar que conoce la base. Empieza con `import "server-only"` |
| `src/app/api/capas/[capa]/route.ts` | Entrega el GeoJSON de cada capa |
| `src/app/api/estado/route.ts` | Entrega la huella; también la usa la tarea programada |
| `src/app/api/aportes/route.ts` | Recibe los aportes del público; rechaza otros orígenes |
| `src/lib/datos.ts` | Lo que usa el navegador: solo llama a `/api` |
| `src/components/Mapa.tsx` | Leaflet: capas, movimiento de puntos, animaciones |
| `src/components/Geoportal.tsx` | Panel, búsqueda, formulario, avisos |

Variables del servidor (`web/.env.local` en local, y en Vercel): `SUPABASE_URL` y `SUPABASE_PUBLISHABLE_KEY`. **Sin** prefijo `NEXT_PUBLIC_`.

- Los puntos **no se redibujan**: se guarda cada marcador por su `id` y, si cambió la posición, se desliza con `requestAnimationFrame`. Eso es lo que se ve cuando se mueve algo en QGIS.
- Las fotos son enlaces: `<img referrerPolicy="no-referrer">` con un respaldo si el enlace falla.

Ideas que funcionan en este camino:

- **Marcadores con la foto** del lugar en vez de pines genéricos.
- **Aviso y destello** cuando algo cambia: demuestra que la edición en QGIS llegó al sitio.
- **Un vehículo que recorre la línea** y se detiene en los puntos cercanos. Las paradas se calculan en la base, así que se actualizan solas.
- **Aportes del público** con un formulario mínimo: tocar el mapa, un nombre y el enlace de una foto.

## 6. El mapa

- Leaflet necesita el navegador: se importa dentro de un `useEffect` (`import("leaflet")`) o se carga el componente sin renderizado en el servidor.
- **Paneles (panes) con orden fijo**, creados antes que las capas: referencia abajo, capas importantes encima, la capa principal arriba y la vista previa al final.
- **Un solo canvas, y abajo.** La cartografía de referencia (miles de entidades) se dibuja en un único `L.canvas` en el panel inferior; lo que se toca y se edita va en SVG encima. Un canvas recibe todos los clics de su área: con otro canvas encima, las capas de abajo dejan de responder.
- `tolerance` en el canvas (por ejemplo 6 px) para poder tocar líneas en el celular.
- **Popups y textos con `textContent`** o con React, nunca pegando texto como HTML: los atributos vienen de fuentes ajenas y de lo que escriben los usuarios.
- Los popups omiten los valores vacíos de la fuente (`N`, `N/A`, `0`).
- Herramientas que siempre piden: encuadre inicial, ubicación, medir distancia y área (geometría esférica) y coordenadas del cursor en lat/lon y en la proyección de trabajo.
- Capas agrupadas por tema o por año; cada grupo se enciende y apaga entero.
- El panel lateral con ancho ajustable ayuda cuando hay tablas y formularios; al ensancharlo, el contenido se acomoda en columnas.
- Celular: el panel es una hoja inferior, y todo lo importante se alcanza con el pulgar.

## 7. Recetas

Funciones opcionales. Se agregan cuando hacen falta, no antes.

### 7.1 Fotos por enlace

- Cada entidad guarda el enlace de la imagen, el crédito y la página de origen.
- Solo enlaces `https`; se valida en la base.
- `<img referrerPolicy="no-referrer">` y una imagen de respaldo si falla.
- Sirven las de Wikimedia Commons y las de sitios que permiten mostrarlas desde otra página.
- Límite: si el sitio de origen borra o mueve la foto, el enlace deja de funcionar. No sirve para documentos que hay que conservar.

### 7.2 Ver archivos propios sobre el mapa

- El usuario arrastra al mapa un KML, KMZ, GeoJSON o shapefile (en ZIP, o eligiendo juntos `.shp`, `.dbf` y `.prj`).
- Se leen **en el navegador** con `shpjs` y `@tmcw/togeojson`: no viajan al servidor ni se guardan, y se quitan al recargar.
- Un shapefile sin `.prj` y con coordenadas proyectadas se asume en la proyección de trabajo (`proj4`).
- Topes para que el navegador no se congele: por ejemplo 30 MB y 8,000 entidades por archivo.

### 7.3 Respaldos

Cuando hay datos que solo existen en la base publicada, antes de cada cambio grande:

```
respaldos/<fecha>_<motivo>/
├── <base>.dump     pg_dump en formato personalizado, por el pooler de sesión
├── codigo.bundle   git bundle del repositorio en ese momento
└── LEEME.md        cómo restaurar, paso a paso
```

- La carpeta va fuera de Git: trae datos personales y contraseñas cifradas.
- `pg_dump` debe ser de la misma versión mayor que el servidor, o superior.
- **Un respaldo que no se ha restaurado no es un respaldo:** se prueba restaurándolo en una base local aparte, y se borra al terminar.
- Para probar con datos reales se usa esa copia local, nunca la base publicada.
- El plan gratuito no incluye respaldos automáticos que se puedan descargar: son responsabilidad propia.

### 7.4 Avisos por Telegram

Avisar por Telegram cuando algo cambia (un aporte nuevo, un estado, un vencimiento) o responder consultas desde un bot sirve también en el geoportal sencillo. Es la receta 6.12 de la [guía B](GUIA_GEOPORTAL_B_GESTION.md), porque pide más piezas: webhook, tablas propias y una tarea programada.

## 8. Regla de las claves

1. Ninguna clave en el código ni en Git. Solo en `.env.*` locales y en las variables de Vercel.
2. Ninguna variable con prefijo `NEXT_PUBLIC_`: ese prefijo la publica en el navegador.
3. El archivo que habla con la base o con la API empieza con `import "server-only"`.
4. Una clave que llegó a un chat, un correo o a Git se considera expuesta: hay que regenerarla.
5. Las claves no se guardan en notas ni en la memoria de un asistente: solo dónde están.

## 9. Trabajar con el dueño de los datos

- **Pocas preguntas y solo las que cambian el sistema.** Listas de ocho o diez preguntas se rechazan; tres se responden. Lo demás se decide con un valor razonable y se anota como «supuesto por confirmar».
- **Anotar cada decisión con su fecha** en `ARQUITECTURA.md`: qué pidió, qué descartó, qué quedó pendiente. Sin eso, a las tres semanas nadie recuerda por qué algo es como es.
- **Lo importante debe verse sin buscarlo ni desplazarse.** Si el usuario no encuentra un botón, no existe.
- **Diseño sencillo:** pocos colores, tipografía del sistema, mucho aire, nada decorativo.
- **Revisar capturas** de la interfaz antes de darla por buena, en escritorio y en celular: detectan fallos que las pruebas de texto no ven.
- **Empezar limpio cuando lo pidan:** las notas automáticas que genera un cargador (solapes, dudas) confunden. Mejor mostrarlas en pantalla al cargar y no guardarlas.
- **Confirmar antes de tocar datos reales;** el código probado puede publicarse sin preguntar.

## 10. Límites del plan gratuito

| Límite | Efecto | Qué hacer |
|---|---|---|
| Base de 500 MB | Al llenarse queda en solo lectura. Los archivos guardados en la base cuentan | Topes de archivo bajos, reducir fotos, y un indicador de espacio usado con aviso al 80 % |
| Pausa tras 7 días sin actividad | El sitio deja de mostrar datos | Guía B, sección 1 |
| Sin respaldos descargables | Una pérdida no se recupera | Receta 7.3 |

Un plan de pago de la base quita los dos primeros sin tocar el código.

## 11. Errores comunes

### Conexión y base de datos

| Síntoma | Causa | Solución |
|---|---|---|
| QGIS no conecta por el 5432 | El modo sesión admite pocas conexiones y QGIS abre varias | Usar el puerto **6543** |
| `could not translate host name db.<ref>.supabase.co` | El host directo solo resuelve por IPv6 | Usar el host del pooler |
| `Tenant or user not found` | Usuario sin el sufijo del proyecto | `postgres.<ref>` o `editor_qgis.<ref>` |
| `password authentication failed` | `%40` escrito en QGIS, o `@` sin codificar en una URL | En QGIS va `@`; dentro de una URL va `%40` |
| La API de Supabase devuelve `[]` | RLS activo sin política de lectura | Crear la política `FOR SELECT` |
| `function st_… does not exist` | PostGIS está en el esquema `extensions` | `SET search_path = public, extensions` |
| Una función SQL falla al crearse | Usa una columna que se agrega más abajo en el archivo | Definir la columna antes que la función |
| QGIS no deja editar la capa | La tabla no tiene clave primaria | Agregar `PRIMARY KEY` |
| `prepared statement already exists` en scripts | Puerto 6543 con sentencias preparadas | Puerto 5432 para scripts, o `prepare_threshold=None` |
| «No se pudo conectar con el servidor de datos» tras unos días | La base se pausó | Reactivarla en el dashboard; revisar la tarea programada |
| El código nuevo falla en producción con «column does not exist» | Se publicó el código antes de aplicar la migración | Aplicar la migración; el orden es base primero |
| `pg_dump` se niega a respaldar | Su versión es menor que la del servidor | Usar un `pg_dump` igual o más nuevo |

### Capas y datos

| Síntoma | Causa | Solución |
|---|---|---|
| Las capas salen desplazadas o en el mar | Proyección mal declarada o sin reproyectar | Revisar el `.prj` y reproyectar |
| Acentos rotos | Codificación del `.dbf` (muchas fuentes oficiales usan WINDOWS-1252) | Indicar la codificación al leer |
| Áreas absurdas | Se calcularon en grados (4326) | Calcular en la proyección métrica o sobre `geography` |
| Una capa de agua tapa medio mapa | La fuente registra el mar como polígonos enormes partidos en el borde de las hojas | Excluirlos en el cargador |
| Entidades de fuera del área de estudio | Las hojas cartográficas no siguen límites administrativos | Recortar con el límite si existe; si no, anotarlo |
| Una capa se descartó «por estar vacía» y no lo estaba | El análisis previo miró un solo tipo de geometría | Contar por tipo de geometría antes de decidir |
| Dos tramos que deberían unirse no empatan | Vienen de zonas UTM distintas | Medir la separación; menos de un metro es normal |

### Mapa y fotos

| Síntoma | Causa | Solución |
|---|---|---|
| El mapa base muestra "API KEY REQUIRED" | El proveedor de teselas empezó a pedir clave | Usar teselas de Esri u OpenStreetMap |
| Las capas de abajo no responden al clic | Hay más de un canvas, uno encima de otro | Un solo canvas, en el panel inferior |
| La foto se ve en su sitio pero no en el geoportal | El sitio de origen bloquea mostrarla desde otra página | `referrerPolicy="no-referrer"`; si falla, elegir otra |
| Un buscador de imágenes devuelve cero resultados | Los buscadores bloquean las consultas automáticas | Usar la imagen principal de la página del tema (`og:image`), o pegar el enlace a mano |
| Wikimedia responde 429 | Demasiadas búsquedas seguidas | Esperar 3 a 4 s entre consultas |

### Local y GitHub

| Síntoma | Causa | Solución |
|---|---|---|
| `EADDRINUSE` o «port is already in use» | Otro programa (u otra terminal olvidada) ocupa el puerto | Cerrarla, o fijar otro puerto con `next dev -p <puerto>` |
| La página abre pero sin capas | Falta `.env.local`, o se cambió sin reiniciar | Revisar el archivo y volver a ejecutar `npm run dev` |
| `git push` pide usuario y contraseña, o responde 403 | Token vencido, sin permiso `repo`, o credenciales de otra cuenta | Generar otro token; revisar `git config --local --list` |
| El push se rechaza por «workflow» | El token no tiene el permiso `workflow` | Agregarlo al token |
| GitHub bloquea el push por un secreto | Una clave quedó en un commit | Sacarla del commit, **revocarla** y generar otra |
| Se subió `node_modules` o un `.env` | `.gitignore` se creó después del primer commit | `git rm -r --cached <ruta>`, commit; si era una clave, revocarla |
| `create-next-app` falla en carpeta con archivos | No acepta carpetas con contenido | Crearlo en una subcarpeta |
| `npm audit` marca avisos críticos del marco | Versión con fallos conocidos | Actualizar a la versión corregida antes de publicar |
| El código escrito «como siempre» no compila | El marco cambió entre versiones | Leer la documentación de la versión instalada |

## 12. Ficha del proyecto

Conviene llevar una ficha por proyecto en `FICHA_PROYECTO.md` (local, fuera de Git) con:

| Dato | Qué anotar |
|---|---|
| Camino | A o B, y por qué |
| Sitio | La URL pública (y la de la API, en el camino B) |
| Repositorio | `<usuario>/<repo>`, si es privado y con qué cuenta se trabaja |
| Vercel | Equipo y nombre de cada proyecto |
| Supabase | Ref del proyecto y región |
| Claves | En qué archivos están (nunca sus valores) |
| Proyección | La de trabajo y por qué |
| Capas | Tablas, geometría y de dónde salió cada capa original |
| Funciones apagadas | Qué variables encienden lo que está «en desarrollo» |
| Telegram | Nombre del bot, a qué ruta apunta el webhook, qué vigila y cada cuánto, y quién lo despierta |
| Respaldos | Dónde están y cuándo se probó el último |
| Pendientes | Qué falta confirmar con el dueño de los datos, con fecha |
| Comandos | Aplicar migraciones, cargar datos, publicar, respaldar |

-- Esquema base del geoportal electoral en PostGIS.
-- Se puede aplicar varias veces: usa IF NOT EXISTS.

CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE IF NOT EXISTS provincias (
  id text PRIMARY KEY,
  codpro integer,
  provincia text NOT NULL,
  geom geometry(MultiPolygon, 4326) NOT NULL
);

CREATE TABLE IF NOT EXISTS cantones (
  id text PRIMARY KEY,
  codpro integer,
  provincia text NOT NULL,
  codcan integer,
  canton text NOT NULL,
  geom geometry(MultiPolygon, 4326) NOT NULL
);

CREATE TABLE IF NOT EXISTS parroquias (
  id text PRIMARY KEY,
  codpro integer,
  provincia text NOT NULL,
  codcan integer,
  canton text NOT NULL,
  codpar integer,
  parroquia text NOT NULL,
  tipo text,
  geom geometry(MultiPolygon, 4326) NOT NULL
);

CREATE TABLE IF NOT EXISTS territorios (
  cod_dignidad integer NOT NULL,
  dignidad text NOT NULL,
  nivel text NOT NULL,
  id text NOT NULL,
  territorio text NOT NULL,
  provincia text,
  canton text,
  candidato_1 text,
  organizacion_1 text,
  votos_1 bigint,
  porc_1 numeric,
  candidato_2 text,
  organizacion_2 text,
  votos_2 bigint,
  porc_2 numeric,
  n_opciones integer,
  votos_validos bigint,
  nulos numeric,
  blancos numeric,
  sufragantes numeric,
  electores numeric,
  participacion numeric,
  actas_validas integer,
  actas_novedad integer,
  actas_pendientes integer,
  corte_cne text,
  PRIMARY KEY (cod_dignidad, id)
);

CREATE TABLE IF NOT EXISTS resultados (
  cod_dignidad integer NOT NULL,
  dignidad text NOT NULL,
  nivel text NOT NULL,
  id text NOT NULL,
  territorio text NOT NULL,
  puesto integer NOT NULL,
  candidato text NOT NULL,
  organizacion text NOT NULL,
  listas text,
  votos bigint,
  porcentaje numeric,
  PRIMARY KEY (cod_dignidad, id, puesto),
  FOREIGN KEY (cod_dignidad, id) REFERENCES territorios (cod_dignidad, id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS ix_territorios_dignidad_nivel
  ON territorios (cod_dignidad, nivel);
CREATE INDEX IF NOT EXISTS ix_territorios_id
  ON territorios (id);
CREATE INDEX IF NOT EXISTS ix_resultados_dignidad_nivel
  ON resultados (cod_dignidad, nivel);
CREATE INDEX IF NOT EXISTS ix_resultados_organizacion
  ON resultados (organizacion);

CREATE INDEX IF NOT EXISTS ix_provincias_geom ON provincias USING gist (geom);
CREATE INDEX IF NOT EXISTS ix_cantones_geom ON cantones USING gist (geom);
CREATE INDEX IF NOT EXISTS ix_parroquias_geom ON parroquias USING gist (geom);

-- Vistas de consulta para el dashboard y para QGIS.

CREATE OR REPLACE VIEW vw_territorios AS
SELECT
  t.*,
  CASE
    WHEN (COALESCE(t.actas_validas, 0) + COALESCE(t.actas_novedad, 0) + COALESCE(t.actas_pendientes, 0)) > 0
    THEN ROUND(
      t.actas_pendientes::numeric * 100
      / (COALESCE(t.actas_validas, 0) + COALESCE(t.actas_novedad, 0) + COALESCE(t.actas_pendientes, 0)),
      2
    )
    ELSE NULL
  END AS pct_pendientes
FROM territorios t;

CREATE OR REPLACE VIEW vw_mapa_alcalde AS
SELECT
  t.cod_dignidad,
  t.dignidad,
  t.nivel,
  t.id,
  t.territorio,
  t.provincia,
  t.canton,
  t.candidato_1,
  t.organizacion_1,
  t.votos_1,
  t.porc_1,
  t.candidato_2,
  t.organizacion_2,
  t.votos_2,
  t.porc_2,
  t.n_opciones,
  t.votos_validos,
  t.nulos,
  t.blancos,
  t.sufragantes,
  t.electores,
  t.participacion,
  t.actas_validas,
  t.actas_novedad,
  t.actas_pendientes,
  t.corte_cne,
  c.canton AS nombre,
  c.geom
FROM territorios t
JOIN cantones c ON c.id = t.id
WHERE t.cod_dignidad = 18 AND t.nivel = 'CANTON';

CREATE OR REPLACE VIEW vw_mapa_prefecto AS
SELECT
  t.cod_dignidad,
  t.dignidad,
  t.nivel,
  t.id,
  t.territorio,
  t.provincia,
  t.canton,
  t.candidato_1,
  t.organizacion_1,
  t.votos_1,
  t.porc_1,
  t.candidato_2,
  t.organizacion_2,
  t.votos_2,
  t.porc_2,
  t.n_opciones,
  t.votos_validos,
  t.nulos,
  t.blancos,
  t.sufragantes,
  t.electores,
  t.participacion,
  t.actas_validas,
  t.actas_novedad,
  t.actas_pendientes,
  t.corte_cne,
  p.provincia AS nombre,
  p.geom
FROM territorios t
JOIN provincias p ON p.id = t.id
WHERE t.cod_dignidad = 17 AND t.nivel = 'PROVINCIA';

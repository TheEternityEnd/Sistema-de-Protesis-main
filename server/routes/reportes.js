const express = require('express');
const router = express.Router();
const pool = require('../db');

function parseAnio(rawAnio) {
  if (rawAnio === undefined) return new Date().getFullYear();
  const str = String(rawAnio);
  if (!/^\d{4}$/.test(str)) return null;
  const anio = Number(str);
  return anio >= 1900 && anio <= 9999 ? anio : null;
}

// ── GET /api/reportes/pacientes-por-mes ──────────────────────────────────────
router.get('/pacientes-por-mes', async (req, res) => {
  const anio = parseAnio(req.query.anio);
  if (!anio) {
    return res.status(400).json({ error: 'Selecciona un año válido.' });
  }
  try {
    const result = await pool.query(`
      SELECT
        TO_CHAR(p.fecha_registro, 'MM') AS mes_num,
        TO_CHAR(p.fecha_registro, 'Mon')AS mes,
        COUNT(*)                        AS total
      FROM protesis.pacientes p
      WHERE EXTRACT(YEAR FROM p.fecha_registro) = $1
      GROUP BY mes_num, mes
      ORDER BY mes_num
    `, [anio]);
    res.json(result.rows);
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ error: 'Error al obtener pacientes por mes' });
  }
});

// ── GET /api/reportes/tipos-protesis ─────────────────────────────────────────
router.get('/tipos-protesis', async (req, res) => {
  const anio = parseAnio(req.query.anio);
  if (!anio) {
    return res.status(400).json({ error: 'Selecciona un año válido.' });
  }
  try {
    const tipos = await pool.query(`
      SELECT
        COALESCE(e.tipo_protesis, 'Sin especificar') AS tipo,
        COUNT(*) AS total
      FROM protesis.evaluaciones e
      GROUP BY e.tipo_protesis
      ORDER BY total DESC
    `);

    const subtipos = await pool.query(`
      SELECT
        COALESCE(e.subtipo_protesis, 'Sin especificar') AS subtipo,
        COUNT(*) AS total
      FROM protesis.evaluaciones e
      WHERE e.subtipo_protesis IS NOT NULL AND e.subtipo_protesis != ''
      GROUP BY e.subtipo_protesis
      ORDER BY total DESC
      LIMIT 8
    `);

    res.json({ tipos: tipos.rows, subtipos: subtipos.rows });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ error: 'Error al obtener tipos de prótesis' });
  }
});

// ── GET /api/reportes/tiempo-estados ─────────────────────────────────────────
router.get('/tiempo-estados', async (req, res) => {
  const anio = parseAnio(req.query.anio);
  if (!anio) {
    return res.status(400).json({ error: 'Selecciona un año válido.' });
  }
  try {
    const result = await pool.query(`
      SELECT
        COALESCE(e.estado, 'Sin estado') AS estado,
        COUNT(*) AS total,
        ROUND(AVG(
          EXTRACT(EPOCH FROM (NOW() - p.fecha_registro)) / 86400
        ), 1) AS dias_promedio
      FROM protesis.evaluaciones e
      JOIN protesis.pacientes p ON p.id_paciente = e.id_paciente
      GROUP BY e.estado
      ORDER BY total DESC
    `);
    res.json(result.rows);
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ error: 'Error al obtener tiempo por estados' });
  }
});

// ── GET /api/reportes/resumen-anual ──────────────────────────────────────────
router.get('/resumen-anual', async (req, res) => {
  const anio = parseAnio(req.query.anio);
  if (!anio) {
    return res.status(400).json({ error: 'Selecciona un año válido.' });
  }
  try {
    const result = await pool.query(`
      SELECT
        COUNT(*)                                                                AS total_pacientes,
        COUNT(*) FILTER (WHERE e.estado = 'Entregado')                        AS entregados,
        COUNT(*) FILTER (WHERE e.estado != 'Entregado' OR e.estado IS NULL)  AS en_proceso,
        COUNT(*) FILTER (WHERE e.tipo_protesis = 'Externa')                  AS externas,
        COUNT(*) FILTER (WHERE e.tipo_protesis = 'Interna')                  AS internas,
        ROUND(AVG(
          EXTRACT(EPOCH FROM (e.fecha_entrega - p.fecha_registro)) / 86400
        ) FILTER (
          WHERE e.fecha_entrega IS NOT NULL AND e.estado = 'Entregado'
            AND EXTRACT(EPOCH FROM (e.fecha_entrega - p.fecha_registro)) / 86400 BETWEEN 0 AND 3650
        ), 1)                                                                 AS dias_promedio_entrega,
        COUNT(*) FILTER (WHERE EXTRACT(YEAR FROM p.fecha_registro) = $1)     AS registrados_este_anio
      FROM protesis.pacientes p
      LEFT JOIN protesis.evaluaciones e ON p.id_paciente = e.id_paciente
    `, [anio]);
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ error: 'Error al obtener resumen anual' });
  }
});

// ── GET /api/reportes/exportar ────────────────────────────────────────────────
router.get('/exportar', async (req, res) => {
  const anio = parseAnio(req.query.anio);
  if (!anio) {
    return res.status(400).json({ error: 'Selecciona un año válido.' });
  }
  try {
    const pacientes = await pool.query(`
      SELECT
        p.id_paciente        AS "ID",
        p.nombre_completo    AS "Nombre Completo",
        p.edad               AS "Edad",
        p.genero             AS "Género",
        p.telefono           AS "Teléfono",
        p.municipio          AS "Municipio",
        p.fecha_registro     AS "Fecha Registro",
        e.tipo_protesis      AS "Tipo Prótesis",
        e.subtipo_protesis   AS "Subtipo",
        e.lado_afectado      AS "Lado Afectado",
        e.estado             AS "Estado",
        e.fecha_entrega      AS "Fecha Entrega",
        e.fecha_entrega_comprometida AS "Fecha Estimada de Entrega",
        CASE
          WHEN e.fecha_entrega IS NOT NULL AND e.estado = 'Entregado'
          THEN ROUND(EXTRACT(EPOCH FROM (e.fecha_entrega - p.fecha_registro)) / 86400)
          ELSE NULL
        END                  AS "Días en Proceso",
        e.materiales         AS "Materiales",
        e.tiempo_amputacion  AS "Tiempo de Amputación",
        e.observaciones      AS "Observaciones"
      FROM protesis.pacientes p
      LEFT JOIN protesis.evaluaciones e ON p.id_paciente = e.id_paciente
      ORDER BY p.fecha_registro DESC
    `);

    res.json(pacientes.rows);
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ error: 'Error al exportar datos' });
  }
});

module.exports = router;

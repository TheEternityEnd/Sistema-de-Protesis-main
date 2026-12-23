const express = require('express');
const { randomBytes } = require('node:crypto');
const pool = require('../db');
const { getCapabilities } = require('../utils/dbInit');
const {
    validarCapturaEstructurada,
    compararCambiosEvaluacion
} = require('../utils/evaluacionEstructurada');
const {
    adquirirBloqueo,
    renovarBloqueo,
    liberarBloqueo,
    eliminarBloqueoForzado,
    exigirBloqueoEdicion,
    obtenerBloqueo
} = require('../utils/bloqueosEdicion');
const {
    obtenerArchivosPaciente,
    borrarArchivosDisco
} = require('./fotos');

const router = express.Router();

const n = (v) => (v === '' || v === undefined ? null : v);
const has = (obj, key) => Object.prototype.hasOwnProperty.call(obj || {}, key);

function normalizarEstado(valor) {
    return String(valor || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .toLowerCase();
}

function fechaValida(valor) {
    if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
    const fecha = new Date(`${valor}T12:00:00Z`);
    return !Number.isNaN(fecha.getTime()) && fecha.toISOString().slice(0, 10) === valor;
}

function datosPublicosUsuario(req) {
    const u = req.usuario || {};
    return {
        id: u.id_usuario ?? u.id ?? null,
        nombre: String(u.nombre || u.nombre_usuario || 'Usuario').slice(0, 120),
        usuario: String(u.usuario || u.nombre_usuario || u.correo || 'usuario').slice(0, 120),
        correo: u.correo ? String(u.correo).slice(0, 150) : null
    };
}

function construirColumnasSelect(caps) {
    const cols = [
        'p.id_paciente AS id',
        'p.id_paciente',
        'p.nombre_completo',
        'p.edad',
        'p.genero',
        'p.telefono',
        'p.contacto_emergencia',
        'p.municipio',
        'p.no_expediente_externo',
        'p.nombre_tutor',
        'p.comorbilidades',
        'p.fecha_registro',
        'p.nivel_socioeconomico',
        'e.lado_afectado',
        'e.tipo_protesis',
        'e.subtipo_protesis',
        'e.estado',
        'e.trazo_maniqui',
        'e.medidas',
        'e.medidas_generales',
        'e.zona_afectada_directa',
        'e.diagnostico',
        'e.materiales',
        'e.fecha_diseno',
        'e.fecha_entrega',
        'e.observaciones',
        "COALESCE(e.tiempo_amputacion, '') AS tiempo_amputacion",
        'e.fecha_entrega_comprometida',
        'e.fecha_aprobacion',
        'e.notas_taller',
        'e.materiales_sugeridos',
        'e.fecha_esperada_recepcion',
        'e.evoluciones'
    ];

    if (caps.hasVersion) cols.push('p.version');
    if (caps.hasRegistradoPor) cols.push('p.registrado_por');
    if (caps.hasActividad) cols.push('p.actividad');
    if (caps.hasEvalEstructurada) cols.push('e.evaluacion_estructurada');
    if (caps.hasEvalResumen) cols.push('e.evaluacion_resumen');

    return cols.join(',\n        ');
}

function normalizarPacienteRow(row) {
    if (!row) return null;
    return {
        ...row,
        id: row.id ?? row.id_paciente,
        id_paciente: row.id_paciente ?? row.id,
        version: row.version ?? 1,
        registrado_por: row.registrado_por ?? null,
        actividad: Array.isArray(row.actividad) ? row.actividad : [],
        evoluciones: Array.isArray(row.evoluciones) ? row.evoluciones : [],
        evaluacion_estructurada: row.evaluacion_estructurada ?? null,
        evaluacion_resumen: row.evaluacion_resumen ?? null,
        tiempo_amputacion: row.tiempo_amputacion ?? ''
    };
}

async function obtenerPacienteCompleto(executor, id, caps) {
    const res = await executor.query(
        `SELECT
        ${construirColumnasSelect(caps)}
         FROM protesis.pacientes p
         LEFT JOIN protesis.evaluaciones e ON p.id_paciente = e.id_paciente
         WHERE p.id_paciente = $1
         ORDER BY e.fecha_registro DESC NULLS LAST, e.id_evaluacion DESC NULLS LAST
         LIMIT 1`,
        [id]
    );
    return normalizarPacienteRow(res.rows[0]);
}

async function actualizarMetaPaciente(client, pacienteId, caps, actual, cambios, accion) {
    const updates = [];
    const params = [];

    if (caps.hasVersion) {
        updates.push('version = COALESCE(version, 1) + 1');
    }

    if (caps.hasActividad && cambios.length > 0) {
        const nuevaActividad = [
            ...(Array.isArray(actual.actividad) ? actual.actividad : []),
            accion
        ];
        params.push(JSON.stringify(nuevaActividad));
        updates.push(`actividad = $${params.length}::jsonb`);
    }

    if (updates.length > 0) {
        params.push(pacienteId);
        await client.query(
            `UPDATE protesis.pacientes SET ${updates.join(', ')} WHERE id_paciente = $${params.length}`,
            params
        );
    }
}

router.param('id', (req, res, next, id) => {
    if (!/^\d+$/.test(id)) {
        return res.status(400).json({ error: 'Identificador de paciente inválido.' });
    }
    next();
});

// ─── GET /api/pacientes/stats — métricas para el dashboard ────────────────────
router.get('/stats', async (req, res) => {
    try {
        const result = await pool.query(`
      SELECT
        COUNT(*)                                                          AS total,
        COUNT(*) FILTER (WHERE e.estado != 'Entregado' OR e.estado IS NULL) AS en_proceso,
        COUNT(*) FILTER (WHERE e.estado = 'Entregado')                    AS entregados,
        COUNT(*) FILTER (
          WHERE p.fecha_registro >= date_trunc('month', NOW())
        )                                                                  AS este_mes,
        ROUND(AVG(
          EXTRACT(EPOCH FROM (e.fecha_entrega - p.fecha_registro)) / 86400
        ) FILTER (
          WHERE e.fecha_entrega IS NOT NULL
            AND e.estado = 'Entregado'
            AND EXTRACT(YEAR FROM e.fecha_entrega) BETWEEN 2000 AND 2100
            AND EXTRACT(EPOCH FROM (e.fecha_entrega - p.fecha_registro)) / 86400 BETWEEN 0 AND 3650
        ), 1)                                                             AS dias_promedio,
        COUNT(*) FILTER (WHERE e.tipo_protesis = 'Externa')               AS protesis_externas,
        COUNT(*) FILTER (WHERE e.tipo_protesis = 'Interna')               AS protesis_internas
      FROM protesis.pacientes p
      LEFT JOIN protesis.evaluaciones e ON p.id_paciente = e.id_paciente
    `);
        res.json(result.rows[0]);
    } catch (err) {
        console.error('Stats error:', err.message);
        res.status(500).json({ error: 'Error al obtener estadísticas' });
    }
});

// ─── GET /api/pacientes ───────────────────────────────────────────────────────
router.get('/', async (req, res) => {
    try {
        const caps = await getCapabilities(pool);
        const result = await pool.query(`
      SELECT
        ${construirColumnasSelect(caps)}
      FROM protesis.pacientes p
      LEFT JOIN protesis.evaluaciones e ON p.id_paciente = e.id_paciente
      ORDER BY p.id_paciente DESC
    `);
        res.set('Cache-Control', 'no-store');
        res.json(result.rows.map(normalizarPacienteRow));
    } catch (err) {
        console.error('Error al obtener pacientes:', err.message);
        res.status(500).json({ error: 'Error del servidor al obtener pacientes' });
    }
});

// ─── GET /api/pacientes/:id ───────────────────────────────────────────────────
router.get('/:id', async (req, res) => {
    try {
        const caps = await getCapabilities(pool);
        const paciente = await obtenerPacienteCompleto(pool, Number(req.params.id), caps);
        if (!paciente) {
            return res.status(404).json({ error: 'El paciente ya no está disponible.' });
        }
        res.set('Cache-Control', 'no-store');
        res.json(paciente);
    } catch (err) {
        console.error('Error al obtener paciente:', err.message);
        res.status(500).json({ error: 'Error del servidor al obtener el paciente' });
    }
});

// ─── Bloqueos concurrentes de edición ─────────────────────────────────────────
router.post('/:id/bloqueo', async (req, res) => {
    const id = Number(req.params.id);
    try {
        const caps = await getCapabilities(pool);
        const paciente = await obtenerPacienteCompleto(pool, id, caps);
        if (!paciente) {
            return res.status(404).json({ error: 'El paciente ya no está disponible.' });
        }

        const resultado = adquirirBloqueo(id, req.sesionKey, datosPublicosUsuario(req));
        if (resultado.conflicto) {
            return res.status(423).json({
                error: 'Este paciente está siendo modificado.',
                colaborador: resultado.colaborador
            });
        }

        res.json({
            token: resultado.bloqueo.token,
            paciente
        });
    } catch (err) {
        console.error('Error al obtener bloqueo de edición:', err.message);
        res.status(500).json({ error: 'No se pudo obtener el permiso de edición.' });
    }
});

router.post('/:id/bloqueo/renovar', (req, res) => {
    const resultado = renovarBloqueo(
        Number(req.params.id),
        req.sesionKey,
        req.get('X-Edicion-Token')
    );

    if (!resultado.ok) {
        return res.status(423).json({
            error: 'Ya no tienes el bloqueo de edición.',
            colaborador: resultado.colaborador
        });
    }

    res.json({ success: true });
});

router.delete('/:id/bloqueo', (req, res) => {
    liberarBloqueo(
        Number(req.params.id),
        req.sesionKey,
        req.get('X-Edicion-Token')
    );
    res.json({ success: true });
});

// ─── POST /api/pacientes ──────────────────────────────────────────────────────
router.post('/', validarCapturaEstructurada, async (req, res) => {
    const body = req.body || {};
    const {
        nombre_completo, edad, genero,
        telefono, contacto_emergencia, municipio,
        no_expediente_externo, nombre_tutor, comorbilidades, nivel_socioeconomico,
        lado_afectado, tipo_protesis, subtipo_protesis,
        medidas_especificas, descripcion_detallada, diagnostico_clinico,
        trazo_maniqui, medidas, tiempo_amputacion, fecha_entrega_comprometida,
        evaluacion_estructurada, evaluacion_resumen
    } = body;

    if (typeof nombre_completo !== 'string' || !nombre_completo.trim()) {
        return res.status(400).json({ error: 'Escribe el nombre del paciente.' });
    }

    const edadNum = Number(edad);
    if (edad === '' || edad === undefined || edad === null || !Number.isFinite(edadNum) || edadNum < 0) {
        return res.status(400).json({ error: 'Indica una edad válida para el paciente.' });
    }

    if (typeof genero !== 'string' || !genero.trim()) {
        return res.status(400).json({ error: 'Selecciona el género del paciente.' });
    }

    const client = await pool.connect();
    try {
        const caps = await getCapabilities(pool);
        await client.query('BEGIN');

        const colaborador = datosPublicosUsuario(req);
        const fechaRegistro = new Date().toISOString();

        const pacCols = [
            'nombre_completo', 'edad', 'genero', 'telefono', 'contacto_emergencia',
            'municipio', 'no_expediente_externo', 'nombre_tutor', 'comorbilidades', 'nivel_socioeconomico'
        ];
        const pacVals = [
            nombre_completo.trim(), Math.trunc(edadNum), genero.trim(),
            n(telefono), n(contacto_emergencia), n(municipio),
            n(no_expediente_externo), n(nombre_tutor), n(comorbilidades), n(nivel_socioeconomico)
        ];

        if (caps.hasVersion) {
            pacCols.push('version');
            pacVals.push(1);
        }
        if (caps.hasRegistradoPor) {
            pacCols.push('registrado_por');
            pacVals.push(JSON.stringify(colaborador));
        }
        if (caps.hasActividad) {
            pacCols.push('actividad');
            pacVals.push(JSON.stringify([{
                accion: 'Registro del paciente',
                colaborador,
                fecha: fechaRegistro,
                cambios: []
            }]));
        }

        const pacPlaceholders = pacVals.map((_, idx) => `$${idx + 1}`).join(',');
        const ins = await client.query(
            `INSERT INTO protesis.pacientes (${pacCols.join(', ')})
             VALUES (${pacPlaceholders})
             RETURNING id_paciente`,
            pacVals
        );
        const idPaciente = ins.rows[0].id_paciente;

        const evalCols = [
            'id_paciente', 'lado_afectado', 'tipo_protesis', 'subtipo_protesis',
            'medidas_generales', 'zona_afectada_directa', 'diagnostico', 'estado',
            'trazo_maniqui', 'medidas', 'tiempo_amputacion', 'fecha_entrega_comprometida'
        ];
        const evalVals = [
            idPaciente, n(lado_afectado), n(tipo_protesis), n(subtipo_protesis),
            n(medidas_especificas), n(descripcion_detallada), n(diagnostico_clinico),
            'En proceso', n(trazo_maniqui), n(medidas), n(tiempo_amputacion), n(fecha_entrega_comprometida)
        ];

        if (caps.hasEvalEstructurada) {
            evalCols.push('evaluacion_estructurada');
            evalVals.push(evaluacion_estructurada ? JSON.stringify(evaluacion_estructurada) : null);
        }
        if (caps.hasEvalResumen) {
            evalCols.push('evaluacion_resumen');
            evalVals.push(n(evaluacion_resumen));
        }

        const evalPlaceholders = evalVals.map((_, idx) => `$${idx + 1}`).join(',');
        await client.query(
            `INSERT INTO protesis.evaluaciones (${evalCols.join(', ')})
             VALUES (${evalPlaceholders})`,
            evalVals
        );

        await client.query('COMMIT');
        const paciente = await obtenerPacienteCompleto(pool, idPaciente, caps);

        res.status(201).json({
            success: true,
            id_paciente: idPaciente,
            paciente
        });
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        console.error('Error al registrar el paciente:', err.message);
        res.status(500).json({ error: 'Error al registrar el paciente' });
    } finally {
        client.release();
    }
});

// ─── DELETE /api/pacientes/:id ────────────────────────────────────────────────
router.delete('/:id', exigirBloqueoEdicion, async (req, res) => {
    const id = Number(req.params.id);
    const client = await pool.connect();
    try {
        const caps = await getCapabilities(pool);
        await client.query('BEGIN');

        const existe = await client.query(
            'SELECT id_paciente FROM protesis.pacientes WHERE id_paciente = $1 FOR UPDATE',
            [id]
        );
        if (!existe.rows.length) {
            await client.query('ROLLBACK');
            return res.status(404).json({ error: 'El paciente ya no está disponible.' });
        }

        const archivos = await obtenerArchivosPaciente(client, id, caps);

        if (caps.hasAdjuntos) {
            await client.query('DELETE FROM protesis.adjuntos WHERE id_paciente = $1', [id]);
        }
        await client.query('DELETE FROM protesis.evaluaciones WHERE id_paciente = $1', [id]);
        await client.query('DELETE FROM protesis.pacientes WHERE id_paciente = $1', [id]);
        await client.query('COMMIT');

        await borrarArchivosDisco(archivos);
        eliminarBloqueoForzado(id);

        res.json({
            success: true,
            id_paciente: id,
            eliminado_por: datosPublicosUsuario(req),
            fecha: new Date().toISOString()
        });
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        console.error('Error al eliminar el paciente:', err.message);
        res.status(500).json({ error: 'Error al eliminar el paciente' });
    } finally {
        client.release();
    }
});

// ─── PUT /api/pacientes/:id ───────────────────────────────────────────────────
router.put('/:id', exigirBloqueoEdicion, validarCapturaEstructurada, async (req, res) => {
    const id = Number(req.params.id);
    const body = req.body;

    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return res.status(400).json({ error: 'Los datos enviados no son válidos.' });
    }

    const client = await pool.connect();
    try {
        const caps = await getCapabilities(pool);
        await client.query('BEGIN');

        const actual = await obtenerPacienteCompleto(client, id, caps);
        if (!actual) {
            await client.query('ROLLBACK');
            return res.status(404).json({ error: 'El paciente ya no está disponible.' });
        }

        const resolverCampo = (claves, destino) => {
            for (const clave of claves) {
                if (has(body, clave)) return body[clave];
            }
            return actual[destino];
        };

        const nombreNuevo = has(body, 'nombre_completo') ? body.nombre_completo : actual.nombre_completo;
        if (typeof nombreNuevo !== 'string' || !nombreNuevo.trim()) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: 'El nombre del paciente no puede quedar vacío.' });
        }

        const edadRaw = has(body, 'edad') ? body.edad : actual.edad;
        const edadNum = Number(edadRaw);
        if (edadRaw === '' || edadRaw === null || !Number.isFinite(edadNum) || edadNum < 0) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: 'Indica una edad válida.' });
        }

        const nuevoPac = {
            nombre_completo: nombreNuevo.trim(),
            edad: Math.trunc(edadNum),
            genero: resolverCampo(['genero'], 'genero'),
            telefono: n(resolverCampo(['telefono'], 'telefono')),
            contacto_emergencia: n(resolverCampo(['contacto_emergencia'], 'contacto_emergencia')),
            municipio: n(resolverCampo(['municipio'], 'municipio')),
            no_expediente_externo: n(resolverCampo(['no_expediente_externo'], 'no_expediente_externo')),
            nombre_tutor: n(resolverCampo(['nombre_tutor'], 'nombre_tutor')),
            comorbilidades: n(resolverCampo(['comorbilidades'], 'comorbilidades')),
            nivel_socioeconomico: n(resolverCampo(['nivel_socioeconomico'], 'nivel_socioeconomico'))
        };

        const nuevoEval = {
            lado_afectado: n(resolverCampo(['lado_afectado'], 'lado_afectado')),
            tipo_protesis: n(resolverCampo(['tipo_protesis'], 'tipo_protesis')),
            subtipo_protesis: n(resolverCampo(['subtipo_protesis'], 'subtipo_protesis')),
            medidas_generales: n(resolverCampo(['medidas_especificas', 'medidas_generales'], 'medidas_generales')),
            zona_afectada_directa: n(resolverCampo(['descripcion_detallada', 'zona_afectada_directa'], 'zona_afectada_directa')),
            diagnostico: n(resolverCampo(['diagnostico_clinico', 'diagnostico'], 'diagnostico')),
            trazo_maniqui: n(resolverCampo(['trazo_maniqui'], 'trazo_maniqui')),
            medidas: n(resolverCampo(['medidas'], 'medidas')),
            tiempo_amputacion: n(resolverCampo(['tiempo_amputacion'], 'tiempo_amputacion')),
            fecha_entrega_comprometida: n(resolverCampo(['fecha_entrega_comprometida'], 'fecha_entrega_comprometida')),
            notas_taller: n(resolverCampo(['notas_taller'], 'notas_taller')),
            materiales_sugeridos: n(resolverCampo(['materiales_sugeridos'], 'materiales_sugeridos')),
            fecha_esperada_recepcion: n(resolverCampo(['fecha_esperada_recepcion'], 'fecha_esperada_recepcion'))
        };

        const tieneEvaluacion = has(body, 'evaluacion_estructurada');
        let evaluacionCambiada = false;
        const cambios = [];

        if (tieneEvaluacion) {
            evaluacionCambiada =
                JSON.stringify(actual.evaluacion_estructurada || null) !==
                JSON.stringify(body.evaluacion_estructurada);
            cambios.push(...compararCambiosEvaluacion(actual, body.evaluacion_estructurada));
        }

        const camposHistorial = [
            ...Object.keys(nuevoPac),
            ...Object.keys(nuevoEval)
        ];
        const derivados = new Set(['diagnostico', 'zona_afectada_directa', 'medidas']);

        for (const campo of camposHistorial) {
            if (tieneEvaluacion && derivados.has(campo)) continue;
            const antes = actual[campo] ?? '';
            const despues = (has(nuevoPac, campo) ? nuevoPac[campo] : nuevoEval[campo]) ?? '';
            if (String(antes) !== String(despues)) {
                cambios.push({ campo, antes, despues });
            }
        }

        const hayActualizacion = cambios.length > 0 || evaluacionCambiada;

        if (hayActualizacion) {
            const pacUpdates = [
                'nombre_completo=$1', 'edad=$2', 'genero=$3',
                'telefono=$4', 'contacto_emergencia=$5', 'municipio=$6',
                'no_expediente_externo=$7', 'nombre_tutor=$8', 'comorbilidades=$9',
                'nivel_socioeconomico=$10'
            ];
            const pacParams = [
                nuevoPac.nombre_completo, nuevoPac.edad, nuevoPac.genero,
                nuevoPac.telefono, nuevoPac.contacto_emergencia, nuevoPac.municipio,
                nuevoPac.no_expediente_externo, nuevoPac.nombre_tutor, nuevoPac.comorbilidades,
                nuevoPac.nivel_socioeconomico
            ];

            if (caps.hasVersion) {
                pacUpdates.push('version = COALESCE(version, 1) + 1');
            }
            if (caps.hasActividad && cambios.length > 0) {
                const nuevaActividad = [
                    ...(actual.actividad || []),
                    {
                        accion: 'Modificación del expediente',
                        colaborador: datosPublicosUsuario(req),
                        fecha: new Date().toISOString(),
                        cambios
                    }
                ];
                pacParams.push(JSON.stringify(nuevaActividad));
                pacUpdates.push(`actividad = $${pacParams.length}::jsonb`);
            }

            pacParams.push(id);
            await client.query(
                `UPDATE protesis.pacientes SET ${pacUpdates.join(', ')} WHERE id_paciente = $${pacParams.length}`,
                pacParams
            );

            const ev = await client.query(
                `SELECT id_evaluacion FROM protesis.evaluaciones
                 WHERE id_paciente=$1 ORDER BY fecha_registro DESC NULLS LAST, id_evaluacion DESC LIMIT 1`,
                [id]
            );

            if (ev.rows.length > 0) {
                const evalUpdates = [
                    'lado_afectado=$1', 'tipo_protesis=$2', 'subtipo_protesis=$3',
                    'medidas_generales=$4', 'zona_afectada_directa=$5', 'diagnostico=$6',
                    'trazo_maniqui=$7', 'medidas=$8', 'tiempo_amputacion=$9',
                    'fecha_entrega_comprometida=$10', 'notas_taller=$11',
                    'materiales_sugeridos=$12', 'fecha_esperada_recepcion=$13'
                ];
                const evalParams = [
                    nuevoEval.lado_afectado, nuevoEval.tipo_protesis, nuevoEval.subtipo_protesis,
                    nuevoEval.medidas_generales, nuevoEval.zona_afectada_directa, nuevoEval.diagnostico,
                    nuevoEval.trazo_maniqui, nuevoEval.medidas, nuevoEval.tiempo_amputacion,
                    nuevoEval.fecha_entrega_comprometida, nuevoEval.notas_taller,
                    nuevoEval.materiales_sugeridos, nuevoEval.fecha_esperada_recepcion
                ];

                if (tieneEvaluacion && caps.hasEvalEstructurada) {
                    evalParams.push(JSON.stringify(body.evaluacion_estructurada));
                    evalUpdates.push(`evaluacion_estructurada = $${evalParams.length}::jsonb`);
                }
                if (tieneEvaluacion && caps.hasEvalResumen) {
                    evalParams.push(n(body.evaluacion_resumen));
                    evalUpdates.push(`evaluacion_resumen = $${evalParams.length}`);
                }

                evalParams.push(ev.rows[0].id_evaluacion);
                await client.query(
                    `UPDATE protesis.evaluaciones SET ${evalUpdates.join(', ')} WHERE id_evaluacion = $${evalParams.length}`,
                    evalParams
                );
            }
        }

        await client.query('COMMIT');
        const paciente = await obtenerPacienteCompleto(pool, id, caps);

        res.json({
            success: true,
            paciente: paciente || actual
        });
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        console.error('Error al actualizar el paciente:', err.message);
        res.status(500).json({ error: 'Error al actualizar el paciente' });
    } finally {
        client.release();
    }
});

// ─── PUT /api/pacientes/:id/fecha-entrega (sin bloqueo de edición) ───────────
router.put('/:id/fecha-entrega', async (req, res) => {
    const id = Number(req.params.id);
    const fecha = req.body?.fecha_entrega_comprometida;

    if (!fechaValida(fecha)) {
        return res.status(400).json({ error: 'Selecciona una fecha de entrega válida.' });
    }

    const client = await pool.connect();
    try {
        const caps = await getCapabilities(pool);
        await client.query('BEGIN');

        const actual = await obtenerPacienteCompleto(client, id, caps);
        if (!actual) {
            await client.query('ROLLBACK');
            return res.status(404).json({ error: 'El paciente ya no está disponible.' });
        }

        const antes = actual.fecha_entrega_comprometida
            ? String(actual.fecha_entrega_comprometida).slice(0, 10)
            : '';

        if (antes === fecha) {
            await client.query('COMMIT');
            return res.json({ success: true, paciente: actual });
        }

        const ev = await client.query(
            `SELECT id_evaluacion FROM protesis.evaluaciones
             WHERE id_paciente=$1 ORDER BY fecha_registro DESC NULLS LAST, id_evaluacion DESC LIMIT 1`,
            [id]
        );

        if (ev.rows.length > 0) {
            await client.query(
                'UPDATE protesis.evaluaciones SET fecha_entrega_comprometida=$1 WHERE id_evaluacion=$2',
                [fecha, ev.rows[0].id_evaluacion]
            );
        }

        const cambios = [{
            campo: 'fecha_entrega_comprometida',
            antes,
            despues: fecha
        }];

        await actualizarMetaPaciente(client, id, caps, actual, cambios, {
            accion: 'Modificación del expediente',
            colaborador: datosPublicosUsuario(req),
            fecha: new Date().toISOString(),
            cambios
        });

        await client.query('COMMIT');
        const paciente = await obtenerPacienteCompleto(pool, id, caps);
        res.json({ success: true, paciente: paciente || actual });
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        console.error('Error al actualizar fecha de entrega:', err.message);
        res.status(500).json({ error: 'Error al actualizar la fecha de entrega' });
    } finally {
        client.release();
    }
});

// ─── PUT /api/pacientes/:id/aprobar ───────────────────────────────────────────
router.put('/:id/aprobar', exigirBloqueoEdicion, async (req, res) => {
    const id = Number(req.params.id);
    const datos = req.body || {};

    const client = await pool.connect();
    try {
        const caps = await getCapabilities(pool);
        await client.query('BEGIN');

        const actual = await obtenerPacienteCompleto(client, id, caps);
        if (!actual) {
            await client.query('ROLLBACK');
            return res.status(404).json({ error: 'El paciente ya no está disponible.' });
        }

        if (!['pendiente', 'en proceso'].includes(normalizarEstado(actual.estado))) {
            await client.query('ROLLBACK');
            return res.status(409).json({
                error: 'Este paciente ya no está pendiente de aprobación. Recarga el expediente.'
            });
        }

        const notas = datos.notas_taller ?? actual.notas_taller ?? '';
        const materiales = datos.materiales_sugeridos ?? actual.materiales_sugeridos ?? '';

        if (
            !fechaValida(datos.fecha_entrega_comprometida) ||
            typeof notas !== 'string' || notas.length > 10000 ||
            typeof materiales !== 'string' || materiales.length > 5000
        ) {
            await client.query('ROLLBACK');
            return res.status(400).json({
                error: 'Revisa la fecha, las instrucciones y los materiales recomendados.'
            });
        }

        const fechaAprobacion = new Date().toISOString();
        const ev = await client.query(
            `SELECT id_evaluacion FROM protesis.evaluaciones
             WHERE id_paciente=$1 ORDER BY fecha_registro DESC NULLS LAST, id_evaluacion DESC LIMIT 1`,
            [id]
        );

        if (ev.rows.length > 0) {
            await client.query(
                `UPDATE protesis.evaluaciones SET
                   estado='En Fabricacion',
                   fecha_entrega_comprometida=$1,
                   fecha_aprobacion=$2,
                   notas_taller=$3,
                   materiales_sugeridos=$4,
                   fecha_esperada_recepcion=$5
                 WHERE id_evaluacion=$6`,
                [
                    datos.fecha_entrega_comprometida,
                    fechaAprobacion,
                    n(notas.trim()),
                    n(materiales.trim()),
                    n(datos.fecha_esperada_recepcion),
                    ev.rows[0].id_evaluacion
                ]
            );
        }

        const nuevosDatos = {
            estado: 'En Fabricacion',
            fecha_aprobacion: fechaAprobacion,
            fecha_entrega_comprometida: datos.fecha_entrega_comprometida,
            notas_taller: notas.trim(),
            materiales_sugeridos: materiales.trim()
        };

        const cambios = Object.entries(nuevosDatos)
            .filter(([campo, val]) => String(actual[campo] ?? '') !== String(val ?? ''))
            .map(([campo, despues]) => ({ campo, antes: actual[campo] ?? '', despues }));

        await actualizarMetaPaciente(client, id, caps, actual, cambios, {
            accion: 'Modificación del expediente',
            colaborador: datosPublicosUsuario(req),
            fecha: fechaAprobacion,
            cambios
        });

        await client.query('COMMIT');
        const paciente = await obtenerPacienteCompleto(pool, id, caps);
        res.json({ success: true, paciente: paciente || actual });
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        console.error('Error al aprobar paciente:', err.message);
        res.status(500).json({ error: 'Error al aprobar paciente' });
    } finally {
        client.release();
    }
});

// ─── PUT /api/pacientes/:id/concluir ──────────────────────────────────────────
router.put('/:id/concluir', exigirBloqueoEdicion, async (req, res) => {
    const id = Number(req.params.id);
    const datos = req.body || {};
    const observaciones = datos.observaciones ?? '';

    if (
        !fechaValida(datos.fecha_diseno) ||
        !fechaValida(datos.fecha_entrega) ||
        datos.fecha_entrega < datos.fecha_diseno ||
        typeof datos.materiales !== 'string' || !datos.materiales.trim() ||
        datos.materiales.length > 5000 ||
        typeof observaciones !== 'string' || observaciones.length > 10000
    ) {
        return res.status(400).json({
            error: 'Revisa los materiales y las fechas. La entrega debe ser igual o posterior al inicio.'
        });
    }

    const client = await pool.connect();
    try {
        const caps = await getCapabilities(pool);
        await client.query('BEGIN');

        const actual = await obtenerPacienteCompleto(client, id, caps);
        if (!actual) {
            await client.query('ROLLBACK');
            return res.status(404).json({ error: 'El paciente ya no está disponible.' });
        }

        if (normalizarEstado(actual.estado) !== 'en fabricacion') {
            await client.query('ROLLBACK');
            return res.status(409).json({
                error: 'Primero debes aprobar la fabricación de esta prótesis.'
            });
        }

        const ev = await client.query(
            `SELECT id_evaluacion FROM protesis.evaluaciones
             WHERE id_paciente=$1 ORDER BY fecha_registro DESC NULLS LAST, id_evaluacion DESC LIMIT 1`,
            [id]
        );

        if (ev.rows.length > 0) {
            await client.query(
                `UPDATE protesis.evaluaciones SET
                   materiales=$1, fecha_diseno=$2, fecha_entrega=$3,
                   observaciones=$4, estado='Entregado'
                 WHERE id_evaluacion=$5`,
                [
                    datos.materiales.trim(),
                    datos.fecha_diseno,
                    datos.fecha_entrega,
                    observaciones.trim(),
                    ev.rows[0].id_evaluacion
                ]
            );
        }

        const nuevosDatos = {
            estado: 'Entregado',
            materiales: datos.materiales.trim(),
            fecha_diseno: datos.fecha_diseno,
            fecha_entrega: datos.fecha_entrega,
            observaciones: observaciones.trim()
        };

        const cambios = Object.entries(nuevosDatos)
            .filter(([campo, val]) => String(actual[campo] ?? '') !== String(val ?? ''))
            .map(([campo, despues]) => ({ campo, antes: actual[campo] ?? '', despues }));

        await actualizarMetaPaciente(client, id, caps, actual, cambios, {
            accion: 'Modificación del expediente',
            colaborador: datosPublicosUsuario(req),
            fecha: new Date().toISOString(),
            cambios
        });

        await client.query('COMMIT');
        const paciente = await obtenerPacienteCompleto(pool, id, caps);
        res.json({ success: true, paciente: paciente || actual });
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        console.error('Error al concluir el paciente:', err.message);
        res.status(500).json({ error: 'Error al concluir el paciente' });
    } finally {
        client.release();
    }
});

// ─── POST /api/pacientes/:id/evoluciones ──────────────────────────────────────
router.post('/:id/evoluciones', exigirBloqueoEdicion, async (req, res) => {
    const id = Number(req.params.id);
    const { fecha, notas, firma } = req.body || {};

    if (
        !fechaValida(fecha) ||
        typeof notas !== 'string' || !notas.trim() || notas.length > 10000 ||
        typeof firma !== 'string' || !firma.trim() || firma.length > 120
    ) {
        return res.status(400).json({
            error: 'Completa una fecha válida, las notas (máximo 10 000 caracteres) y la firma (máximo 120 caracteres).'
        });
    }

    const client = await pool.connect();
    try {
        const caps = await getCapabilities(pool);
        await client.query('BEGIN');

        const actual = await obtenerPacienteCompleto(client, id, caps);
        if (!actual) {
            await client.query('ROLLBACK');
            return res.status(404).json({ error: 'El paciente ya no está disponible.' });
        }

        const momento = new Date().toISOString();
        const colaborador = datosPublicosUsuario(req);
        const seguimiento = {
            id: randomBytes(16).toString('hex'),
            fecha,
            notas: notas.trim(),
            firma: firma.trim(),
            registrado_por: colaborador,
            fecha_registro: momento
        };

        const nuevasEvoluciones = [...(actual.evoluciones || []), seguimiento];

        const ev = await client.query(
            `SELECT id_evaluacion FROM protesis.evaluaciones
             WHERE id_paciente=$1 ORDER BY fecha_registro DESC NULLS LAST, id_evaluacion DESC LIMIT 1`,
            [id]
        );

        if (ev.rows.length > 0) {
            await client.query(
                'UPDATE protesis.evaluaciones SET evoluciones=$1::jsonb WHERE id_evaluacion=$2',
                [JSON.stringify(nuevasEvoluciones), ev.rows[0].id_evaluacion]
            );
        }

        await actualizarMetaPaciente(client, id, caps, actual, [seguimiento], {
            accion: 'Registro de seguimiento clínico',
            colaborador,
            fecha: momento,
            cambios: []
        });

        await client.query('COMMIT');
        const paciente = await obtenerPacienteCompleto(pool, id, caps);
        res.status(201).json({ success: true, paciente: paciente || actual });
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        console.error('Error al agregar evolución:', err.message);
        res.status(500).json({ error: 'Error al agregar seguimiento clínico' });
    } finally {
        client.release();
    }
});

// ─── DELETE /api/pacientes/:id/evoluciones/:evolucionId ───────────────────────
router.delete('/:id/evoluciones/:evolucionId', exigirBloqueoEdicion, async (req, res) => {
    const id = Number(req.params.id);
    const { evolucionId } = req.params;

    const client = await pool.connect();
    try {
        const caps = await getCapabilities(pool);
        await client.query('BEGIN');

        const actual = await obtenerPacienteCompleto(client, id, caps);
        if (!actual) {
            await client.query('ROLLBACK');
            return res.status(404).json({ error: 'El paciente ya no está disponible.' });
        }

        const lista = actual.evoluciones || [];
        const registro = lista.find(item => item.id === evolucionId);
        if (!registro) {
            await client.query('ROLLBACK');
            return res.status(404).json({
                error: 'Ese seguimiento ya no está disponible. Recarga el expediente.'
            });
        }

        const restantes = lista.filter(item => item.id !== evolucionId);
        const ev = await client.query(
            `SELECT id_evaluacion FROM protesis.evaluaciones
             WHERE id_paciente=$1 ORDER BY fecha_registro DESC NULLS LAST, id_evaluacion DESC LIMIT 1`,
            [id]
        );

        if (ev.rows.length > 0) {
            await client.query(
                'UPDATE protesis.evaluaciones SET evoluciones=$1::jsonb WHERE id_evaluacion=$2',
                [JSON.stringify(restantes), ev.rows[0].id_evaluacion]
            );
        }

        const cambios = [{
            campo: 'seguimiento_clinico',
            antes: [registro.fecha, registro.notas || registro.notes, registro.firma || registro.signature].join(' | '),
            despues: ''
        }];

        await actualizarMetaPaciente(client, id, caps, actual, cambios, {
            accion: 'Modificación del expediente',
            colaborador: datosPublicosUsuario(req),
            fecha: new Date().toISOString(),
            cambios
        });

        await client.query('COMMIT');
        const paciente = await obtenerPacienteCompleto(pool, id, caps);
        res.json({ success: true, paciente: paciente || actual });
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        console.error('Error al eliminar evolución:', err.message);
        res.status(500).json({ error: 'Error al eliminar el seguimiento clínico' });
    } finally {
        client.release();
    }
});

// ─── PUT /api/pacientes/:id/evoluciones (compatibilidad con registros legacy) ─
router.put('/:id/evoluciones', async (req, res) => {
    const id = Number(req.params.id);
    const { evoluciones } = req.body || {};

    const token = req.get('X-Edicion-Token');
    const bloqueo = obtenerBloqueo(id);
    if (bloqueo && (bloqueo.sesion !== req.sesionKey || bloqueo.token !== token)) {
        return res.status(423).json({
            error: 'Debes obtener el bloqueo antes de modificar.',
            colaborador: bloqueo.colaborador
        });
    }

    const client = await pool.connect();
    try {
        const caps = await getCapabilities(pool);
        await client.query('BEGIN');

        const actual = await obtenerPacienteCompleto(client, id, caps);
        if (!actual) {
            await client.query('ROLLBACK');
            return res.status(404).json({ error: 'El paciente ya no está disponible.' });
        }

        const ev = await client.query(
            `SELECT id_evaluacion FROM protesis.evaluaciones
             WHERE id_paciente=$1 ORDER BY fecha_registro DESC NULLS LAST, id_evaluacion DESC LIMIT 1`,
            [id]
        );
        if (ev.rows.length > 0) {
            await client.query(
                'UPDATE protesis.evaluaciones SET evoluciones=$1::jsonb WHERE id_evaluacion=$2',
                [JSON.stringify(Array.isArray(evoluciones) ? evoluciones : []), ev.rows[0].id_evaluacion]
            );
        }

        const cambios = [{
            campo: 'seguimiento_clinico',
            antes: String((actual.evoluciones || []).length),
            despues: String(Array.isArray(evoluciones) ? evoluciones.length : 0)
        }];

        await actualizarMetaPaciente(client, id, caps, actual, cambios, {
            accion: 'Modificación del expediente',
            colaborador: datosPublicosUsuario(req),
            fecha: new Date().toISOString(),
            cambios
        });

        await client.query('COMMIT');
        const paciente = await obtenerPacienteCompleto(pool, id, caps);
        res.json({ success: true, paciente: paciente || actual });
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        console.error('Error al actualizar evoluciones:', err.message);
        res.status(500).json({ error: 'Error al actualizar las evoluciones' });
    } finally {
        client.release();
    }
});

module.exports = router;

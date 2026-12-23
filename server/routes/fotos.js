const express = require('express');
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

const pool = require('../db');
const { validarFoto } = require('../utils/mediaValidation');
const { exigirBloqueoEdicion } = require('../utils/bloqueosEdicion');
const { getCapabilities } = require('../utils/dbInit');

const router = express.Router();

const obtenerCarpeta = () => path.resolve(
    process.env.MEDIA_DIR || path.join(__dirname, '../datos/adjuntos')
);

function datosPublicosUsuario(req) {
    const u = req.usuario || {};
    return {
        id: u.id_usuario ?? u.id ?? null,
        nombre: String(u.nombre || u.nombre_usuario || 'Usuario').slice(0, 120),
        usuario: String(u.usuario || u.nombre_usuario || u.correo || 'usuario').slice(0, 120),
        correo: u.correo ? String(u.correo).slice(0, 150) : null
    };
}

function mapearFoto(row, pacienteId) {
    const categoria = row.categoria === 'evidencia' ? 'procedimiento' : row.categoria;
    const autor = row.autor_json && typeof row.autor_json === 'object'
        ? row.autor_json
        : { nombre: row.autor || 'Usuario', usuario: '' };

    return {
        id: row.id,
        categoria,
        descripcion: row.nota || '',
        autor,
        fecha: row.creado_en,
        url: `/api/protesis/pacientes/${pacienteId}/fotos/${row.id}/archivo`
    };
}

async function obtenerArchivosPaciente(executor, pacienteId, caps) {
    if (!caps?.hasAdjuntos) return [];
    const res = await executor.query(
        'SELECT archivo FROM protesis.adjuntos WHERE id_paciente = $1',
        [pacienteId]
    );
    return (res.rows || []).map(r => r.archivo).filter(Boolean);
}

async function borrarArchivosDisco(archivos) {
    const carpeta = obtenerCarpeta();
    for (const archivo of archivos || []) {
        await fs.unlink(path.join(carpeta, path.basename(archivo))).catch(() => {});
    }
}

router.param('id', (req, res, next, id) => {
    if (!/^\d+$/.test(id)) {
        return res.status(400).json({ error: 'Identificador de paciente inválido.' });
    }
    next();
});

// GET /api/protesis/pacientes/:id/fotos
router.get('/:id/fotos', async (req, res) => {
    const pacienteId = Number(req.params.id);
    try {
        const caps = await getCapabilities(pool);

        const pacienteRes = await pool.query(
            'SELECT id_paciente FROM protesis.pacientes WHERE id_paciente = $1',
            [pacienteId]
        );
        if (!pacienteRes.rows.length) {
            return res.status(404).json({ error: 'El paciente ya no está disponible.' });
        }

        if (!caps.hasAdjuntos) {
            res.set('Cache-Control', 'no-store');
            return res.json({ perfil: null, procedimiento: [] });
        }

        const autorJsonCol = caps.hasAdjuntosAutorJson ? ', autor_json' : '';
        const resultado = await pool.query(
            `SELECT id, categoria, mime, bytes, nota, autor${autorJsonCol}, creado_en
             FROM protesis.adjuntos
             WHERE id_paciente = $1
               AND categoria IN ('perfil', 'procedimiento', 'evidencia')
             ORDER BY creado_en ASC`,
            [pacienteId]
        );

        const lista = resultado.rows.map(row => mapearFoto(row, pacienteId));

        res.set('Cache-Control', 'no-store');
        res.json({
            perfil: lista.find(f => f.categoria === 'perfil') || null,
            procedimiento: lista.filter(f => f.categoria === 'procedimiento')
        });
    } catch (error) {
        console.error('Error consultando fotos:', error.message);
        res.status(500).json({ error: 'No se pudieron consultar las fotografías.' });
    }
});

// GET /api/protesis/pacientes/:id/fotos/:fotoId/archivo
router.get('/:id/fotos/:fotoId/archivo', async (req, res) => {
    const pacienteId = Number(req.params.id);
    const { fotoId } = req.params;

    if (!/^[0-9a-f-]{36}$/i.test(fotoId)) {
        return res.status(400).json({ error: 'Identificador de fotografía inválido.' });
    }

    try {
        const caps = await getCapabilities(pool);
        if (!caps.hasAdjuntos) {
            return res.status(404).json({ error: 'La fotografía no está disponible.' });
        }

        const resultado = await pool.query(
            `SELECT archivo, mime
             FROM protesis.adjuntos
             WHERE id = $1 AND id_paciente = $2`,
            [fotoId, pacienteId]
        );

        if (!resultado.rows.length) {
            return res.status(404).json({ error: 'La fotografía no está disponible.' });
        }

        const { archivo, mime } = resultado.rows[0];
        const nombreSeguro = path.basename(archivo);
        const rutaCompleta = path.join(obtenerCarpeta(), nombreSeguro);

        res.set({
            'Content-Type': mime,
            'Cache-Control': 'private, no-store',
            'X-Content-Type-Options': 'nosniff',
            'Content-Disposition': `inline; filename="${nombreSeguro}"`
        });

        res.sendFile(rutaCompleta, (err) => {
            if (err && !res.headersSent) {
                res.status(404).json({ error: 'La fotografía no está disponible.' });
            }
        });
    } catch (error) {
        console.error('Error abriendo fotografía:', error.message);
        res.status(500).json({ error: 'No se pudo abrir la fotografía.' });
    }
});

// POST /api/protesis/pacientes/:id/fotos
router.post('/:id/fotos', exigirBloqueoEdicion, async (req, res) => {
    const pacienteId = Number(req.params.id);
    const { categoria, imagen, descripcion = '' } = req.body || {};

    if (
        !['perfil', 'procedimiento'].includes(categoria) ||
        typeof descripcion !== 'string' ||
        descripcion.length > 500
    ) {
        return res.status(400).json({
            error: 'Indica el tipo de fotografía y una descripción de máximo 500 caracteres.'
        });
    }

    let validada;
    try {
        validada = validarFoto(imagen);
    } catch (error) {
        return res.status(400).json({ error: error.message });
    }

    let caps;
    try {
        caps = await getCapabilities(pool);
    } catch (error) {
        console.error('Error verificando esquema para fotos:', error.message);
        return res.status(500).json({ error: 'No se pudo guardar la fotografía.' });
    }

    if (!caps.hasAdjuntos) {
        return res.status(503).json({
            error: 'El almacenamiento de fotografías requiere aplicar la migración de base de datos.'
        });
    }

    const id = randomUUID();
    const nombreArchivo = `${id}.${validada.ext}`;
    const carpeta = obtenerCarpeta();
    const rutaArchivo = path.join(carpeta, nombreArchivo);
    const colaborador = datosPublicosUsuario(req);

    let conexion;
    let archivoEscrito = false;
    let confirmado = false;

    try {
        conexion = await pool.connect();
        await conexion.query('BEGIN');

        const colsPaciente = ['id_paciente'];
        if (caps.hasVersion) colsPaciente.push('version');
        if (caps.hasActividad) colsPaciente.push('actividad');

        const pacienteRes = await conexion.query(
            `SELECT ${colsPaciente.join(', ')}
             FROM protesis.pacientes
             WHERE id_paciente = $1
             FOR UPDATE`,
            [pacienteId]
        );

        if (!pacienteRes.rows.length) {
            await conexion.query('ROLLBACK');
            return res.status(404).json({ error: 'El paciente ya no está disponible.' });
        }

        if (categoria === 'procedimiento') {
            const conteoRes = await conexion.query(
                `SELECT COUNT(*)::int AS total
                 FROM protesis.adjuntos
                 WHERE id_paciente = $1 AND categoria IN ('procedimiento', 'evidencia')`,
                [pacienteId]
            );
            if ((conteoRes.rows[0]?.total || 0) >= 20) {
                await conexion.query('ROLLBACK');
                return res.status(400).json({
                    error: 'Se permite un máximo de 20 fotos de procedimiento por paciente.'
                });
            }
        }

        let fotosAnteriores = [];
        if (categoria === 'perfil') {
            const anteriores = await conexion.query(
                `DELETE FROM protesis.adjuntos
                 WHERE id_paciente = $1 AND categoria = 'perfil'
                 RETURNING archivo`,
                [pacienteId]
            );
            fotosAnteriores = anteriores.rows.map(r => r.archivo).filter(Boolean);
        }

        await fs.mkdir(carpeta, { recursive: true });
        await fs.writeFile(rutaArchivo, validada.archivo, { flag: 'wx' });
        archivoEscrito = true;

        const insertCols = ['id', 'id_paciente', 'categoria', 'archivo', 'mime', 'bytes', 'nota', 'autor'];
        const insertVals = [
            id,
            pacienteId,
            categoria,
            nombreArchivo,
            validada.mime,
            validada.archivo.length,
            descripcion.trim(),
            colaborador.nombre
        ];

        if (caps.hasAdjuntosAutorJson) {
            insertCols.push('autor_json');
            insertVals.push(JSON.stringify(colaborador));
        }

        const placeholders = insertVals.map((_, idx) => `$${idx + 1}`).join(', ');
        const autorJsonReturning = caps.hasAdjuntosAutorJson ? ', autor_json' : '';
        const insRes = await conexion.query(
            `INSERT INTO protesis.adjuntos (${insertCols.join(', ')})
             VALUES (${placeholders})
             RETURNING id, categoria, mime, bytes, nota, autor${autorJsonReturning}, creado_en`,
            insertVals
        );

        const rowFoto = insRes.rows[0];
        const updatesPaciente = [];
        const paramsPaciente = [];

        if (caps.hasVersion) {
            updatesPaciente.push('version = COALESCE(version, 1) + 1');
        }
        if (caps.hasActividad) {
            const actividadActual = Array.isArray(pacienteRes.rows[0].actividad)
                ? pacienteRes.rows[0].actividad
                : [];
            const nuevaActividad = [
                ...actividadActual,
                {
                    accion: categoria === 'perfil'
                        ? 'Foto de perfil actualizada'
                        : 'Foto de procedimiento agregada',
                    colaborador,
                    fecha: rowFoto.creado_en || new Date().toISOString(),
                    cambios: []
                }
            ];
            paramsPaciente.push(JSON.stringify(nuevaActividad));
            updatesPaciente.push(`actividad = $${paramsPaciente.length}::jsonb`);
        }

        if (updatesPaciente.length > 0) {
            paramsPaciente.push(pacienteId);
            await conexion.query(
                `UPDATE protesis.pacientes
                 SET ${updatesPaciente.join(', ')}
                 WHERE id_paciente = $${paramsPaciente.length}`,
                paramsPaciente
            );
        }

        await conexion.query('COMMIT');
        confirmado = true;

        await borrarArchivosDisco(fotosAnteriores);

        res.status(201).json({
            success: true,
            foto: mapearFoto(rowFoto, pacienteId)
        });
    } catch (error) {
        if (conexion && !confirmado) {
            await conexion.query('ROLLBACK').catch(() => {});
        }
        if (archivoEscrito && !confirmado) {
            await fs.unlink(rutaArchivo).catch(() => {});
        }
        console.error('Error guardando fotografía:', error.message);
        res.status(500).json({ error: 'No se pudo guardar la fotografía.' });
    } finally {
        conexion?.release();
    }
});

// DELETE /api/protesis/pacientes/:id/fotos/:fotoId
router.delete('/:id/fotos/:fotoId', exigirBloqueoEdicion, async (req, res) => {
    const pacienteId = Number(req.params.id);
    const { fotoId } = req.params;

    if (!/^[0-9a-f-]{36}$/i.test(fotoId)) {
        return res.status(400).json({ error: 'Identificador de fotografía inválido.' });
    }

    try {
        const caps = await getCapabilities(pool);
        if (!caps.hasAdjuntos) {
            return res.status(404).json({ error: 'Fotografía no encontrada.' });
        }

        const resultado = await pool.query(
            `DELETE FROM protesis.adjuntos
             WHERE id = $1 AND id_paciente = $2
             RETURNING archivo`,
            [fotoId, pacienteId]
        );

        if (!resultado.rows.length) {
            return res.status(404).json({ error: 'Fotografía no encontrada.' });
        }

        await borrarArchivosDisco([resultado.rows[0].archivo]);
        res.json({ success: true });
    } catch (error) {
        console.error('Error eliminando fotografía:', error.message);
        res.status(500).json({ error: 'No se pudo eliminar la fotografía.' });
    }
});

router.obtenerArchivosPaciente = obtenerArchivosPaciente;
router.borrarArchivosDisco = borrarArchivosDisco;

module.exports = router;

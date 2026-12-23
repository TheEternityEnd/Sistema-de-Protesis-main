const express = require('express');
const bcrypt = require('bcryptjs');
const pool = require('../db');
const { getCapabilities } = require('../utils/dbInit');
const {
    ROLES_PROTESIS,
    parseRoles,
    esAdminGlobal,
    esAdminProtesis,
    obtenerRolProtesis,
    obtenerOtrosRoles,
    combinarRolesProtesis,
    requerirAdminProtesis
} = require('../utils/roles');

const router = express.Router();

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function esPermisoDenegado(err) {
    return (
        err?.code === '42501' ||
        /permission denied|permiso denegado/i.test(String(err?.message || ''))
    );
}

function mapearUsuarioPublico(row) {
    const rol = String(row.rol || '');
    return {
        id: row.id_usuario,
        id_usuario: row.id_usuario,
        nombre: row.nombre_usuario || row.correo || `Usuario #${row.id_usuario}`,
        nombre_usuario: row.nombre_usuario || '',
        usuario: row.nombre_usuario || row.correo || '',
        correo: row.correo || '',
        rol,
        rol_protesis: obtenerRolProtesis(rol),
        es_admin_global: esAdminGlobal(rol),
        otros_roles: obtenerOtrosRoles(rol).filter(
            r => r !== 'administrador' && r !== 'superadmin'
        ),
        activo: row.activo !== false,
        sede: row.sede || 'Centro Comunitario',
        fecha_creacion: row.fecha_creacion || null
    };
}

async function obtenerColaboradoresFallback(req) {
    const mapa = new Map();

    const agregar = (raw) => {
        if (!raw || typeof raw !== 'object') return;
        const idRaw = raw.id_usuario ?? raw.id ?? null;
        const id =
            idRaw !== null && idRaw !== '' && Number.isFinite(Number(idRaw))
                ? Number(idRaw)
                : null;
        const correo = String(raw.correo || '').trim();
        const usuario = String(raw.usuario || raw.nombre_usuario || correo || '').trim();
        const nombre = String(raw.nombre || raw.nombre_usuario || usuario || 'Usuario').trim();
        const rol = raw.rol ? String(raw.rol).trim() : '';

        if (id === null && !usuario && !correo) return;

        const clave =
            id !== null
                ? `id:${id}`
                : correo
                    ? `email:${correo.toLowerCase()}`
                    : `user:${usuario.toLowerCase()}`;
        const existente = mapa.get(clave);

        if (!existente) {
            mapa.set(clave, {
                id,
                id_usuario: id,
                nombre: nombre || usuario || 'Usuario',
                nombre_usuario: nombre || usuario || 'Usuario',
                usuario: usuario || correo || `usuario_${id}`,
                correo,
                rol,
                rol_protesis: obtenerRolProtesis(rol),
                es_admin_global: esAdminGlobal(rol),
                otros_roles: obtenerOtrosRoles(rol).filter(
                    r => r !== 'administrador' && r !== 'superadmin'
                ),
                activo: true,
                sede: 'Centro Comunitario',
                fecha_creacion: null
            });
        } else {
            mapa.set(clave, {
                ...existente,
                id: existente.id ?? id,
                id_usuario: existente.id_usuario ?? id,
                nombre: existente.nombre || nombre,
                nombre_usuario: existente.nombre_usuario || nombre,
                usuario: existente.usuario || usuario,
                correo: existente.correo || correo,
                rol: existente.rol || rol,
                rol_protesis: existente.rol_protesis || obtenerRolProtesis(rol),
                es_admin_global: existente.es_admin_global || esAdminGlobal(rol)
            });
        }
    };

    try {
        const usuariosRes = await pool.query(
            'SELECT id_usuario, usuario, nombre, rol FROM protesis.usuarios ORDER BY id_usuario ASC'
        );
        for (const row of usuariosRes.rows || []) {
            agregar(row);
        }
    } catch (err) {
        console.warn('⚠️ No se pudo consultar protesis.usuarios:', err.message);
    }

    try {
        const caps = await getCapabilities(pool);
        if (caps.hasRegistradoPor) {
            const regRes = await pool.query(
                'SELECT DISTINCT registrado_por FROM protesis.pacientes WHERE registrado_por IS NOT NULL'
            );
            for (const row of regRes.rows || []) {
                agregar(row.registrado_por);
            }
        }
    } catch (err) {
        console.warn('⚠️ No se pudo consultar registrado_por en pacientes:', err.message);
    }

    agregar(req.usuario);
    return [...mapa.values()];
}

router.param('id', (req, res, next, id) => {
    if (!/^\d+$/.test(id)) {
        return res.status(400).json({ error: 'Identificador de usuario inválido.' });
    }
    next();
});

// GET /api/protesis/colaboradores
router.get('/', async (req, res) => {
    const esAdmin = esAdminProtesis(req.usuario?.rol);

    try {
        const result = await pool.query(`
            SELECT
                u.id_usuario,
                u.nombre_usuario,
                u.correo,
                u.rol,
                u.activo,
                u.fecha_creacion,
                COALESCE(string_agg(DISTINCT s.sede, ', '), 'Centro Comunitario') AS sede
            FROM public.usuarios u
            LEFT JOIN public.sedes_usuarios s ON u.id_usuario = s.id_usuario
            WHERE u.rol ILIKE '%protesis%'
               OR u.rol ~* '(^|,)\s*(administrador|admin|superadmin)\s*(,|$)'
            GROUP BY u.id_usuario, u.nombre_usuario, u.correo, u.rol, u.activo, u.fecha_creacion
            ORDER BY u.fecha_creacion DESC NULLS LAST, u.id_usuario ASC
        `);

        res.set('Cache-Control', 'no-store');
        return res.json({
            colaboradores: (result.rows || []).map(mapearUsuarioPublico),
            fuente: 'sistema_integral',
            requiere_permisos_public: false,
            es_admin: esAdmin
        });
    } catch (err) {
        if (!esPermisoDenegado(err)) {
            console.error('Error al consultar public.usuarios:', err.message);
        } else {
            console.warn('⚠️ Sin permisos en public.usuarios; usando fallback local de solo lectura.');
        }

        const colaboradores = await obtenerColaboradoresFallback(req);
        res.set('Cache-Control', 'no-store');
        return res.json({
            colaboradores,
            fuente: 'local_fallback',
            requiere_permisos_public: true,
            es_admin: esAdmin
        });
    }
});

// POST /api/protesis/colaboradores
router.post('/', requerirAdminProtesis, async (req, res) => {
    const body = req.body || {};
    const nombreUsuario = typeof body.nombre_usuario === 'string' ? body.nombre_usuario.trim() : '';
    const correo = typeof body.correo === 'string' ? body.correo.trim().toLowerCase() : '';
    const rolProtesis = String(body.rol_protesis || body.rol || '').trim().toLowerCase();
    const sede = typeof body.sede === 'string' && body.sede.trim()
        ? body.sede.trim().slice(0, 120)
        : 'Centro Comunitario';
    const password = body.password;

    if (nombreUsuario.length < 2 || nombreUsuario.length > 120) {
        return res.status(400).json({
            error: 'Escribe un nombre de usuario válido (2 a 120 caracteres).'
        });
    }

    if (!EMAIL_REGEX.test(correo) || correo.length > 150) {
        return res.status(400).json({
            error: 'Escribe un correo electrónico válido del Sistema Integral.'
        });
    }

    if (!ROLES_PROTESIS.includes(rolProtesis)) {
        return res.status(400).json({
            error: 'Selecciona un rol válido (Administrador o Usuario normal).'
        });
    }

    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        const existenteRes = await client.query(
            `SELECT id_usuario, nombre_usuario, correo, rol, activo
             FROM public.usuarios
             WHERE LOWER(correo) = LOWER($1)
             FOR UPDATE`,
            [correo]
        );

        if (existenteRes.rows.length > 0) {
            const actual = existenteRes.rows[0];

            if (esAdminGlobal(actual.rol)) {
                await client.query('ROLLBACK');
                return res.status(409).json({
                    error: 'Este correo ya cuenta con acceso global de Administrador en el Sistema Integral.'
                });
            }

            if (parseRoles(actual.rol).some(r => r.startsWith('protesis'))) {
                await client.query('ROLLBACK');
                return res.status(409).json({
                    error: 'Este correo ya tiene acceso a Prótesis. Puedes editarlo directamente en la lista.'
                });
            }

            const rolCombinado = combinarRolesProtesis(actual.rol, rolProtesis);

            await client.query(
                `UPDATE public.usuarios
                 SET nombre_usuario = $1, rol = $2
                 WHERE id_usuario = $3`,
                [nombreUsuario, rolCombinado, actual.id_usuario]
            );

            const sedeRes = await client.query(
                `SELECT 1 FROM public.sedes_usuarios
                 WHERE id_usuario = $1 AND LOWER(sede) = LOWER($2)`,
                [actual.id_usuario, sede]
            );

            if (!sedeRes.rows.length) {
                await client.query(
                    'INSERT INTO public.sedes_usuarios (id_usuario, sede) VALUES ($1, $2)',
                    [actual.id_usuario, sede]
                );
            }

            await client.query('COMMIT');
            return res.status(200).json({
                success: true,
                vinculado: true,
                id_usuario: actual.id_usuario,
                message: 'Usuario existente del Sistema Integral vinculado a Prótesis conservando sus accesos previos.'
            });
        }

        if (
            typeof password !== 'string' ||
            password.length < 8 ||
            Buffer.byteLength(password, 'utf8') > 72
        ) {
            await client.query('ROLLBACK');
            return res.status(400).json({
                error: 'La contraseña para cuentas nuevas debe tener entre 8 caracteres y 72 bytes.'
            });
        }

        const passwordHash = await bcrypt.hash(password, 10);

        const insUser = await client.query(
            `INSERT INTO public.usuarios
                (nombre_usuario, correo, password, rol, activo, verificado, fecha_creacion, activo_desde)
             VALUES ($1, $2, $3, $4, true, true, NOW(), NOW())
             RETURNING id_usuario`,
            [nombreUsuario, correo, passwordHash, rolProtesis]
        );

        const idUsuario = insUser.rows[0].id_usuario;

        await client.query(
            'INSERT INTO public.sedes_usuarios (id_usuario, sede) VALUES ($1, $2)',
            [idUsuario, sede]
        );

        await client.query('COMMIT');
        return res.status(201).json({
            success: true,
            vinculado: false,
            id_usuario: idUsuario,
            message: 'Usuario creado exitosamente en el Sistema Integral.'
        });
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});

        if (esPermisoDenegado(err)) {
            return res.status(503).json({
                error: 'Faltan permisos en PostgreSQL sobre public.usuarios para crear cuentas desde Prótesis.',
                requiere_permisos_public: true
            });
        }

        if (err?.code === '23505') {
            return res.status(409).json({
                error: 'Ese correo electrónico ya está registrado en el Sistema Integral.'
            });
        }

        console.error('Error al crear usuario:', err.message);
        return res.status(500).json({
            error: 'No se pudo registrar el usuario en el Sistema Integral.'
        });
    } finally {
        client.release();
    }
});

// PUT /api/protesis/colaboradores/:id
router.put('/:id', requerirAdminProtesis, async (req, res) => {
    const id = Number(req.params.id);
    const body = req.body || {};
    const nombreUsuario = typeof body.nombre_usuario === 'string' ? body.nombre_usuario.trim() : '';
    const correo = typeof body.correo === 'string' ? body.correo.trim().toLowerCase() : '';
    const rolProtesis = String(body.rol_protesis || body.rol || '').trim().toLowerCase();
    const tieneActivo = Object.prototype.hasOwnProperty.call(body, 'activo');
    const activo = tieneActivo ? Boolean(body.activo) : undefined;
    const tieneSede = typeof body.sede === 'string' && body.sede.trim().length > 0;
    const sede = tieneSede ? body.sede.trim().slice(0, 120) : null;
    const password = typeof body.password === 'string' ? body.password : '';
    const tienePassword = password.length > 0;

    if (nombreUsuario.length < 2 || nombreUsuario.length > 120) {
        return res.status(400).json({
            error: 'Escribe un nombre de usuario válido (2 a 120 caracteres).'
        });
    }

    if (!EMAIL_REGEX.test(correo) || correo.length > 150) {
        return res.status(400).json({
            error: 'Escribe un correo electrónico válido.'
        });
    }

    if (!ROLES_PROTESIS.includes(rolProtesis)) {
        return res.status(400).json({
            error: 'Selecciona un rol válido (Administrador o Usuario normal).'
        });
    }

    if (tienePassword && (password.length < 8 || Buffer.byteLength(password, 'utf8') > 72)) {
        return res.status(400).json({
            error: 'La nueva contraseña debe tener entre 8 caracteres y 72 bytes.'
        });
    }

    const miId = req.usuario?.id_usuario ?? req.usuario?.id;
    if (miId !== undefined && miId !== null && Number(miId) === id && activo === false) {
        return res.status(400).json({
            error: 'No puedes desactivar tu propia cuenta.'
        });
    }

    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        const actualRes = await client.query(
            `SELECT id_usuario, nombre_usuario, correo, rol, activo
             FROM public.usuarios
             WHERE id_usuario = $1
             FOR UPDATE`,
            [id]
        );

        if (!actualRes.rows.length) {
            await client.query('ROLLBACK');
            return res.status(404).json({ error: 'Usuario no encontrado.' });
        }

        const actual = actualRes.rows[0];

        if (
            esAdminGlobal(actual.rol) &&
            !esAdminGlobal(req.usuario?.rol) &&
            (tienePassword || activo === false)
        ) {
            await client.query('ROLLBACK');
            return res.status(403).json({
                error: 'No puedes cambiar la contraseña ni desactivar a un Administrador global.'
            });
        }

        const dupRes = await client.query(
            `SELECT id_usuario
             FROM public.usuarios
             WHERE LOWER(correo) = LOWER($1) AND id_usuario <> $2`,
            [correo, id]
        );

        if (dupRes.rows.length > 0) {
            await client.query('ROLLBACK');
            return res.status(409).json({
                error: 'Ese correo electrónico ya pertenece a otro usuario.'
            });
        }

        const rolFinal = combinarRolesProtesis(actual.rol, rolProtesis);
        const activoFinal = activo !== undefined ? activo : actual.activo !== false;

        if (tienePassword) {
            const passwordHash = await bcrypt.hash(password, 10);
            await client.query(
                `UPDATE public.usuarios
                 SET nombre_usuario = $1, correo = $2, rol = $3, activo = $4, password = $5
                 WHERE id_usuario = $6`,
                [nombreUsuario, correo, rolFinal, activoFinal, passwordHash, id]
            );
        } else {
            await client.query(
                `UPDATE public.usuarios
                 SET nombre_usuario = $1, correo = $2, rol = $3, activo = $4
                 WHERE id_usuario = $5`,
                [nombreUsuario, correo, rolFinal, activoFinal, id]
            );
        }

        if (sede) {
            await client.query('DELETE FROM public.sedes_usuarios WHERE id_usuario = $1', [id]);
            await client.query(
                'INSERT INTO public.sedes_usuarios (id_usuario, sede) VALUES ($1, $2)',
                [id, sede]
            );
        }

        await client.query('COMMIT');
        return res.json({
            success: true,
            message: 'Usuario actualizado con éxito.'
        });
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});

        if (esPermisoDenegado(err)) {
            return res.status(503).json({
                error: 'Faltan permisos en PostgreSQL sobre public.usuarios para editar este usuario.',
                requiere_permisos_public: true
            });
        }

        if (err?.code === '23505') {
            return res.status(409).json({
                error: 'Ese correo electrónico ya pertenece a otro usuario.'
            });
        }

        console.error('Error al actualizar usuario:', err.message);
        return res.status(500).json({
            error: 'No se pudo actualizar el usuario.'
        });
    } finally {
        client.release();
    }
});

module.exports = router;

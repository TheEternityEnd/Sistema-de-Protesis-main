const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

const JWT_SECRET = 'test-jwt-secret-protesis-2026';
process.env.JWT_SECRET = JWT_SECRET;

const tempMediaDir = fs.mkdtempSync(path.join(os.tmpdir(), 'protesis-media-'));
process.env.MEDIA_DIR = tempMediaDir;

// 1x1 PNG válido (magic bytes + contenido mínimo válido)
const PNG_BASE64 =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aW3sAAAAASUVORK5CYII=';
const PNG_DATA_URL = `data:image/png;base64,${PNG_BASE64}`;

function createMockDb() {
    const state = {
        legacyMode: false,
        publicAccess: false,
        nextPacienteId: 1,
        nextEvalId: 1,
        nextPublicUserId: 100,
        pacientes: [],
        evaluaciones: [],
        adjuntos: [],
        publicUsuarios: [],
        sedesUsuarios: []
    };

    function reset(legacyMode = false, publicAccess = false) {
        state.legacyMode = legacyMode;
        state.publicAccess = publicAccess;
        state.nextPacienteId = 1;
        state.nextEvalId = 1;
        state.nextPublicUserId = 100;
        state.pacientes = [];
        state.evaluaciones = [];
        state.adjuntos = [];
        state.publicUsuarios = [];
        state.sedesUsuarios = [];
    }

    function parseCols(colsSql) {
        return colsSql.split(',').map(s => s.trim().replace(/^['"]|['"]$/g, ''));
    }

    function query(sql, params = []) {
        const text = String(sql).trim();
        const normalized = text.replace(/\s+/g, ' ');
        const upper = normalized.toUpperCase();

        if (['BEGIN', 'COMMIT', 'ROLLBACK', 'SELECT 1'].includes(upper)) {
            return Promise.resolve({ rows: [], rowCount: 0 });
        }

        if (
            upper.startsWith('ALTER TABLE') ||
            upper.startsWith('CREATE TABLE') ||
            upper.startsWith('CREATE UNIQUE INDEX') ||
            upper.startsWith('CREATE INDEX') ||
            upper.startsWith('DO $$')
        ) {
            if (state.legacyMode) {
                return Promise.reject(new Error('permission denied for schema protesis'));
            }
            return Promise.resolve({ rows: [], rowCount: 0 });
        }

        if (text.includes('information_schema.columns')) {
            const rows = [
                { table_name: 'pacientes', column_name: 'id_paciente' },
                { table_name: 'pacientes', column_name: 'nombre_completo' },
                { table_name: 'pacientes', column_name: 'edad' },
                { table_name: 'pacientes', column_name: 'genero' },
                { table_name: 'evaluaciones', column_name: 'id_evaluacion' },
                { table_name: 'evaluaciones', column_name: 'id_paciente' },
                { table_name: 'evaluaciones', column_name: 'diagnostico' }
            ];
            if (!state.legacyMode) {
                rows.push(
                    { table_name: 'pacientes', column_name: 'version' },
                    { table_name: 'pacientes', column_name: 'registrado_por' },
                    { table_name: 'pacientes', column_name: 'actividad' },
                    { table_name: 'evaluaciones', column_name: 'evaluacion_estructurada' },
                    { table_name: 'evaluaciones', column_name: 'evaluacion_resumen' },
                    { table_name: 'adjuntos', column_name: 'id' },
                    { table_name: 'adjuntos', column_name: 'id_paciente' },
                    { table_name: 'adjuntos', column_name: 'categoria' },
                    { table_name: 'adjuntos', column_name: 'archivo' },
                    { table_name: 'adjuntos', column_name: 'mime' },
                    { table_name: 'adjuntos', column_name: 'bytes' },
                    { table_name: 'adjuntos', column_name: 'nota' },
                    { table_name: 'adjuntos', column_name: 'autor' },
                    { table_name: 'adjuntos', column_name: 'autor_json' },
                    { table_name: 'adjuntos', column_name: 'creado_en' }
                );
            }
            return Promise.resolve({ rows, rowCount: rows.length });
        }

        if (state.legacyMode) {
            for (const forbidden of ['version', 'registrado_por', 'actividad', 'evaluacion_estructurada', 'evaluacion_resumen', 'protesis.adjuntos']) {
                if (text.includes(forbidden)) {
                    return Promise.reject(new Error(`Legacy DB violation: unexpected reference to ${forbidden}`));
                }
            }
        }

        // INSERT INTO protesis.pacientes
        if (upper.startsWith('INSERT INTO PROTESIS.PACIENTES')) {
            const m = text.match(/\(([^)]+)\)\s*VALUES/i);
            const cols = parseCols(m[1]);
            const id = state.nextPacienteId++;
            const row = {
                id_paciente: id,
                fecha_registro: new Date().toISOString()
            };
            cols.forEach((col, i) => {
                let val = params[i];
                if ((col === 'registrado_por' || col === 'actividad') && typeof val === 'string') {
                    val = JSON.parse(val);
                }
                row[col] = val;
            });
            state.pacientes.push(row);
            return Promise.resolve({ rows: [{ id_paciente: id }], rowCount: 1 });
        }

        // INSERT INTO protesis.evaluaciones
        if (upper.startsWith('INSERT INTO PROTESIS.EVALUACIONES')) {
            const m = text.match(/\(([^)]+)\)\s*VALUES/i);
            const cols = parseCols(m[1]);
            const idEval = state.nextEvalId++;
            const row = {
                id_evaluacion: idEval,
                fecha_registro: new Date().toISOString(),
                evoluciones: []
            };
            cols.forEach((col, i) => {
                let val = params[i];
                if (col === 'evaluacion_estructurada' && typeof val === 'string') {
                    val = JSON.parse(val);
                }
                row[col] = val;
            });
            state.evaluaciones.push(row);
            return Promise.resolve({ rows: [{ id_evaluacion: idEval }], rowCount: 1 });
        }

        // SELECT joined pacientes + evaluaciones (GET / or GET /:id)
        if (text.includes('FROM protesis.pacientes p') && text.includes('LEFT JOIN protesis.evaluaciones e')) {
            const filterId = text.includes('WHERE p.id_paciente = $1') ? Number(params[0]) : null;
            const list = state.pacientes
                .filter(p => (filterId === null ? true : p.id_paciente === filterId))
                .sort((a, b) => b.id_paciente - a.id_paciente)
                .map(p => {
                    const e = state.evaluaciones.find(ev => ev.id_paciente === p.id_paciente) || {};
                    const combined = {
                        id: p.id_paciente,
                        id_paciente: p.id_paciente,
                        nombre_completo: p.nombre_completo,
                        edad: p.edad,
                        genero: p.genero,
                        telefono: p.telefono ?? null,
                        contacto_emergencia: p.contacto_emergencia ?? null,
                        municipio: p.municipio ?? null,
                        no_expediente_externo: p.no_expediente_externo ?? null,
                        nombre_tutor: p.nombre_tutor ?? null,
                        comorbilidades: p.comorbilidades ?? null,
                        fecha_registro: p.fecha_registro,
                        nivel_socioeconomico: p.nivel_socioeconomico ?? null,
                        lado_afectado: e.lado_afectado ?? null,
                        tipo_protesis: e.tipo_protesis ?? null,
                        subtipo_protesis: e.subtipo_protesis ?? null,
                        estado: e.estado ?? 'En proceso',
                        trazo_maniqui: e.trazo_maniqui ?? null,
                        medidas: e.medidas ?? null,
                        medidas_generales: e.medidas_generales ?? null,
                        zona_afectada_directa: e.zona_afectada_directa ?? null,
                        diagnostico: e.diagnostico ?? null,
                        materiales: e.materiales ?? null,
                        fecha_diseno: e.fecha_diseno ?? null,
                        fecha_entrega: e.fecha_entrega ?? null,
                        observaciones: e.observaciones ?? null,
                        tiempo_amputacion: e.tiempo_amputacion ?? '',
                        fecha_entrega_comprometida: e.fecha_entrega_comprometida ?? null,
                        fecha_aprobacion: e.fecha_aprobacion ?? null,
                        notas_taller: e.notas_taller ?? null,
                        materiales_sugeridos: e.materiales_sugeridos ?? null,
                        fecha_esperada_recepcion: e.fecha_esperada_recepcion ?? null,
                        evoluciones: e.evoluciones ?? []
                    };
                    if (!state.legacyMode) {
                        combined.version = p.version ?? 1;
                        combined.registrado_por = p.registrado_por ?? null;
                        combined.actividad = p.actividad ?? [];
                        combined.evaluacion_estructurada = e.evaluacion_estructurada ?? null;
                        combined.evaluacion_resumen = e.evaluacion_resumen ?? null;
                    }
                    return combined;
                });
            return Promise.resolve({ rows: list, rowCount: list.length });
        }

        // public.usuarios / public.sedes_usuarios
        if (text.includes('public.usuarios') || text.includes('public.sedes_usuarios')) {
            if (!state.publicAccess) {
                const err = new Error('permission denied for table usuarios');
                err.code = '42501';
                return Promise.reject(err);
            }

            if (upper.includes('FROM PUBLIC.USUARIOS U')) {
                const esProtesisOAdmin = (rolStr) => {
                    const roles = String(rolStr || '').toLowerCase().split(',').map(r => r.trim()).filter(Boolean);
                    return roles.some(r => r.includes('protesis') || ['administrador', 'admin', 'superadmin'].includes(r));
                };
                const rows = state.publicUsuarios
                    .filter(u => (upper.includes('ACTIVO = TRUE') ? u.activo !== false : true))
                    .filter(u => esProtesisOAdmin(u.rol))
                    .map(u => {
                        const sedes = state.sedesUsuarios
                            .filter(s => s.id_usuario === u.id_usuario)
                            .map(s => s.sede);
                        return {
                            id_usuario: u.id_usuario,
                            nombre_usuario: u.nombre_usuario,
                            nombre: u.nombre_usuario,
                            usuario: u.nombre_usuario,
                            correo: u.correo,
                            rol: u.rol,
                            activo: u.activo,
                            fecha_creacion: u.fecha_creacion,
                            sede: sedes.length ? [...new Set(sedes)].join(', ') : 'Centro Comunitario'
                        };
                    });
                return Promise.resolve({ rows, rowCount: rows.length });
            }

            if (upper.includes('FROM PUBLIC.USUARIOS') && upper.includes('WHERE LOWER(CORREO) = LOWER($1)') && upper.includes('ID_USUARIO <> $2')) {
                const [correo, id] = params;
                const found = state.publicUsuarios.filter(
                    u => u.correo.toLowerCase() === String(correo).toLowerCase() && u.id_usuario !== Number(id)
                );
                return Promise.resolve({ rows: found.map(u => ({ id_usuario: u.id_usuario })), rowCount: found.length });
            }

            if (upper.includes('FROM PUBLIC.USUARIOS') && upper.includes('WHERE LOWER(CORREO) = LOWER($1)')) {
                const correo = String(params[0]).toLowerCase();
                const found = state.publicUsuarios.filter(u => u.correo.toLowerCase() === correo);
                return Promise.resolve({ rows: found.map(u => ({ ...u })), rowCount: found.length });
            }

            if (upper.includes('FROM PUBLIC.USUARIOS') && upper.includes('WHERE ID_USUARIO = $1')) {
                const found = state.publicUsuarios.filter(u => u.id_usuario === Number(params[0]));
                return Promise.resolve({ rows: found.map(u => ({ ...u })), rowCount: found.length });
            }

            if (upper.startsWith('INSERT INTO PUBLIC.USUARIOS')) {
                const [nombre_usuario, correo, password, rol] = params;
                if (state.publicUsuarios.some(u => u.correo.toLowerCase() === String(correo).toLowerCase())) {
                    const dup = new Error('duplicate key');
                    dup.code = '23505';
                    return Promise.reject(dup);
                }
                const id_usuario = state.nextPublicUserId++;
                state.publicUsuarios.push({
                    id_usuario,
                    nombre_usuario,
                    correo,
                    password,
                    rol,
                    activo: true,
                    verificado: true,
                    fecha_creacion: new Date().toISOString()
                });
                return Promise.resolve({ rows: [{ id_usuario }], rowCount: 1 });
            }

            if (upper.startsWith('UPDATE PUBLIC.USUARIOS SET')) {
                const id = Number(params[params.length - 1]);
                const u = state.publicUsuarios.find(item => item.id_usuario === id);
                if (!u) return Promise.resolve({ rows: [], rowCount: 0 });
                if (upper.includes('PASSWORD = $5')) {
                    u.nombre_usuario = params[0];
                    u.correo = params[1];
                    u.rol = params[2];
                    u.activo = params[3];
                    u.password = params[4];
                } else if (upper.includes('ACTIVO = $4')) {
                    u.nombre_usuario = params[0];
                    u.correo = params[1];
                    u.rol = params[2];
                    u.activo = params[3];
                } else {
                    u.nombre_usuario = params[0];
                    u.rol = params[1];
                }
                return Promise.resolve({ rows: [{ ...u }], rowCount: 1 });
            }

            if (upper.includes('FROM PUBLIC.SEDES_USUARIOS')) {
                const [id, sede] = params;
                const found = state.sedesUsuarios.filter(
                    s => s.id_usuario === Number(id) && s.sede.toLowerCase() === String(sede).toLowerCase()
                );
                return Promise.resolve({ rows: found.length ? [{ '?column?': 1 }] : [], rowCount: found.length });
            }

            if (upper.startsWith('DELETE FROM PUBLIC.SEDES_USUARIOS')) {
                const id = Number(params[0]);
                state.sedesUsuarios = state.sedesUsuarios.filter(s => s.id_usuario !== id);
                return Promise.resolve({ rows: [], rowCount: 1 });
            }

            if (upper.startsWith('INSERT INTO PUBLIC.SEDES_USUARIOS')) {
                state.sedesUsuarios.push({ id_usuario: Number(params[0]), sede: params[1] });
                return Promise.resolve({ rows: [], rowCount: 1 });
            }
        }

        // SELECT protesis.usuarios (auto-login y colaboradores)
        if (text.includes('FROM protesis.usuarios')) {
            return Promise.resolve({
                rows: [{ id_usuario: 1, usuario: 'admin_protesis', nombre: 'Admin Prótesis', rol: 'administrador' }],
                rowCount: 1
            });
        }

        // SELECT DISTINCT registrado_por FROM protesis.pacientes
        if (text.includes('SELECT DISTINCT registrado_por FROM protesis.pacientes')) {
            const seen = new Set();
            const rows = [];
            for (const p of state.pacientes) {
                if (p.registrado_por) {
                    const serialized = JSON.stringify(p.registrado_por);
                    if (!seen.has(serialized)) {
                        seen.add(serialized);
                        rows.push({ registrado_por: p.registrado_por });
                    }
                }
            }
            return Promise.resolve({ rows, rowCount: rows.length });
        }

        // SELECT paciente simple (existe / FOR UPDATE)
        if (text.includes('FROM protesis.pacientes') && text.includes('WHERE id_paciente = $1')) {
            const p = state.pacientes.find(item => item.id_paciente === Number(params[0]));
            return Promise.resolve({ rows: p ? [{ ...p }] : [], rowCount: p ? 1 : 0 });
        }

        // SELECT id_evaluacion
        if (text.includes('SELECT id_evaluacion FROM protesis.evaluaciones')) {
            const e = state.evaluaciones.find(item => item.id_paciente === Number(params[0]));
            return Promise.resolve({ rows: e ? [{ id_evaluacion: e.id_evaluacion }] : [], rowCount: e ? 1 : 0 });
        }

        // UPDATE protesis.pacientes
        if (upper.startsWith('UPDATE PROTESIS.PACIENTES SET')) {
            const id = Number(params[params.length - 1]);
            const p = state.pacientes.find(item => item.id_paciente === id);
            if (!p) return Promise.resolve({ rows: [], rowCount: 0 });
            const setPart = normalized.slice(upper.indexOf('SET ') + 4, upper.lastIndexOf(' WHERE '));
            const assignments = [];
            let depth = 0;
            let buf = '';
            for (const ch of setPart) {
                if (ch === '(') depth++;
                else if (ch === ')') depth--;
                if (ch === ',' && depth === 0) {
                    assignments.push(buf);
                    buf = '';
                } else {
                    buf += ch;
                }
            }
            if (buf.trim()) assignments.push(buf);

            for (const assign of assignments) {
                const eqIdx = assign.indexOf('=');
                const col = assign.slice(0, eqIdx).trim();
                const rhs = assign.slice(eqIdx + 1).trim();
                if (col === 'version' && rhs.includes('+ 1')) {
                    p.version = (p.version || 1) + 1;
                } else {
                    const pm = rhs.match(/\$(\d+)/);
                    if (pm) {
                        let val = params[Number(pm[1]) - 1];
                        if ((col === 'actividad' || col === 'registrado_por') && typeof val === 'string') {
                            val = JSON.parse(val);
                        }
                        p[col] = val;
                    }
                }
            }
            return Promise.resolve({ rows: [p], rowCount: 1 });
        }

        // UPDATE protesis.evaluaciones
        if (upper.startsWith('UPDATE PROTESIS.EVALUACIONES SET')) {
            const idEval = Number(params[params.length - 1]);
            const e = state.evaluaciones.find(item => item.id_evaluacion === idEval);
            if (!e) return Promise.resolve({ rows: [], rowCount: 0 });
            const setPart = normalized.slice(upper.indexOf('SET ') + 4, upper.lastIndexOf(' WHERE '));
            for (const assign of setPart.split(',')) {
                const eqIdx = assign.indexOf('=');
                const col = assign.slice(0, eqIdx).trim();
                const rhs = assign.slice(eqIdx + 1).trim();
                const pm = rhs.match(/\$(\d+)/);
                if (pm) {
                    let val = params[Number(pm[1]) - 1];
                    if ((col === 'evoluciones' || col === 'evaluacion_estructurada') && typeof val === 'string') {
                        val = JSON.parse(val);
                    }
                    e[col] = val;
                } else if (rhs.startsWith("'") && rhs.endsWith("'")) {
                    e[col] = rhs.slice(1, -1);
                }
            }
            return Promise.resolve({ rows: [e], rowCount: 1 });
        }

        // ADJUNTOS: SELECT COUNT
        if (text.includes('COUNT(*)::int AS total') && text.includes('FROM protesis.adjuntos')) {
            const idPac = Number(params[0]);
            const total = state.adjuntos.filter(
                a => a.id_paciente === idPac && ['procedimiento', 'evidencia'].includes(a.categoria)
            ).length;
            return Promise.resolve({ rows: [{ total }], rowCount: 1 });
        }

        // ADJUNTOS: SELECT list
        if (text.includes('FROM protesis.adjuntos') && text.includes('WHERE id_paciente = $1') && !upper.startsWith('DELETE')) {
            const idPac = Number(params[0]);
            const rows = state.adjuntos
                .filter(a => a.id_paciente === idPac)
                .map(a => ({ ...a }));
            return Promise.resolve({ rows, rowCount: rows.length });
        }

        // ADJUNTOS: SELECT single archivo
        if (text.includes('SELECT archivo, mime') && text.includes('FROM protesis.adjuntos')) {
            const [fotoId, pacId] = params;
            const row = state.adjuntos.find(a => a.id === fotoId && a.id_paciente === Number(pacId));
            return Promise.resolve({ rows: row ? [{ archivo: row.archivo, mime: row.mime }] : [], rowCount: row ? 1 : 0 });
        }

        // ADJUNTOS: INSERT
        if (upper.startsWith('INSERT INTO PROTESIS.ADJUNTOS')) {
            const m = text.match(/\(([^)]+)\)\s*VALUES/i);
            const cols = parseCols(m[1]);
            const row = { creado_en: new Date().toISOString() };
            cols.forEach((col, i) => {
                let val = params[i];
                if (col === 'autor_json' && typeof val === 'string') {
                    val = JSON.parse(val);
                }
                row[col] = col === 'id_paciente' ? Number(val) : val;
            });
            state.adjuntos.push(row);
            return Promise.resolve({ rows: [{ ...row }], rowCount: 1 });
        }

        // ADJUNTOS: DELETE
        if (upper.startsWith('DELETE FROM PROTESIS.ADJUNTOS')) {
            let deleted = [];
            if (text.includes("categoria = 'perfil'")) {
                const pacId = Number(params[0]);
                deleted = state.adjuntos.filter(a => a.id_paciente === pacId && a.categoria === 'perfil');
                state.adjuntos = state.adjuntos.filter(a => !(a.id_paciente === pacId && a.categoria === 'perfil'));
            } else if (text.includes('WHERE id = $1 AND id_paciente = $2')) {
                const [fotoId, pacId] = params;
                deleted = state.adjuntos.filter(a => a.id === fotoId && a.id_paciente === Number(pacId));
                state.adjuntos = state.adjuntos.filter(a => !(a.id === fotoId && a.id_paciente === Number(pacId)));
            } else if (text.includes('WHERE id_paciente = $1')) {
                const pacId = Number(params[0]);
                deleted = state.adjuntos.filter(a => a.id_paciente === pacId);
                state.adjuntos = state.adjuntos.filter(a => a.id_paciente !== pacId);
            }
            return Promise.resolve({ rows: deleted, rowCount: deleted.length });
        }

        // DELETE FROM protesis.evaluaciones / protesis.pacientes
        if (upper.startsWith('DELETE FROM PROTESIS.EVALUACIONES')) {
            const pacId = Number(params[0]);
            state.evaluaciones = state.evaluaciones.filter(e => e.id_paciente !== pacId);
            return Promise.resolve({ rows: [], rowCount: 1 });
        }
        if (upper.startsWith('DELETE FROM PROTESIS.PACIENTES')) {
            const pacId = Number(params[0]);
            state.pacientes = state.pacientes.filter(p => p.id_paciente !== pacId);
            return Promise.resolve({ rows: [], rowCount: 1 });
        }

        return Promise.reject(new Error(`Consulta no contemplada en mock DB: ${text}`));
    }

    const mockPool = {
        query,
        connect: () => Promise.resolve({
            query,
            release: () => {}
        }),
        on: () => {},
        __state: state,
        __reset: reset
    };

    return mockPool;
}

const mockPool = createMockDb();
const dbPath = require.resolve('../db');
require.cache[dbPath] = {
    id: dbPath,
    filename: dbPath,
    loaded: true,
    exports: mockPool
};

const { app } = require('../index');
const { resetCapabilitiesCache } = require('../utils/dbInit');

let server;
let baseUrl;

function signToken(payload = { id_usuario: 7, nombre: 'Dra. Ana', usuario: 'ana', rol: 'administrador' }) {
    return jwt.sign(payload, JWT_SECRET, { expiresIn: '1h' });
}

async function reqJson(route, { method = 'GET', body, token, headers = {} } = {}) {
    const reqHeaders = { ...headers };
    if (token) reqHeaders.Cookie = `auth_token=${token}`;
    if (body !== undefined) reqHeaders['Content-Type'] = 'application/json';

    const res = await fetch(`${baseUrl}${route}`, {
        method,
        headers: reqHeaders,
        body: body !== undefined ? JSON.stringify(body) : undefined
    });

    const contentType = res.headers.get('content-type') || '';
    const data = contentType.includes('application/json')
        ? await res.json()
        : Buffer.from(await res.arrayBuffer());

    return { status: res.status, headers: res.headers, data };
}

test.before(async () => {
    server = http.createServer(app);
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
});

test.after(async () => {
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tempMediaDir, { recursive: true, force: true });
});

test('status, usuario-activo y logout funcionan en ambos prefijos (/api y /api/protesis)', async () => {
    mockPool.__reset(false);
    resetCapabilitiesCache();

    for (const prefix of ['/api', '/api/protesis']) {
        const statusRes = await reqJson(`${prefix}/status`);
        assert.equal(statusRes.status, 200);
        assert.equal(statusRes.data.success, true);

        const unauth = await reqJson(`${prefix}/usuario-activo`);
        assert.equal(unauth.status, 401);

        const token = signToken();
        const auth = await reqJson(`${prefix}/usuario-activo`, { token });
        assert.equal(auth.status, 200);
        assert.equal(auth.data.user.nombre, 'Dra. Ana');

        const logoutRes = await reqJson(`${prefix}/logout`, { method: 'POST' });
        assert.equal(logoutRes.status, 200);
        const setCookie = logoutRes.headers.get('set-cookie') || '';
        assert.match(setCookie, /auth_token=;/);
    }
});

test('flujo completo de paciente: evaluación estructurada, bloqueo concurrente, edición parcial sin borrado, fechas, evoluciones, aprobación, conclusión y fotos', async () => {
    mockPool.__reset(false);
    resetCapabilitiesCache();

    const tokenA = signToken({ id_usuario: 1, nombre: 'Especialista Uno', usuario: 'esp1', rol: 'administrador' });
    const tokenB = signToken({ id_usuario: 2, nombre: 'Especialista Dos', usuario: 'esp2', rol: 'colaborador' });

    // 1. Crear paciente con evaluación estructurada
    const createRes = await reqJson('/api/protesis/pacientes', {
        method: 'POST',
        token: tokenA,
        body: {
            nombre_completo: 'Carlos Mendoza',
            edad: '34',
            genero: 'Masculino',
            tipo_protesis: 'Externa',
            subtipo_protesis: 'Pierna Transfemoral',
            lado_afectado: 'Izquierdo',
            trazo_maniqui: 'M 10 10 L 20 20',
            evaluacion_estructurada: {
                version: 1,
                datos: {
                    causa: { valor: 'trauma', otro: '' },
                    nivel_izquierdo: { valor: 'transfemoral', otro: '' },
                    diagnosticos: { valor: ['inferior'], otro: '' },
                    diagnostico_detalle: { valor: 'Muñón estable', otro: '' },
                    hallazgos: { valor: ['cicatrizado'], otro: '' },
                    longitud_residual: { valor: '28', otro: '', unidad: 'cm' }
                }
            }
        }
    });
    assert.equal(createRes.status, 201);
    assert.equal(createRes.data.success, true);
    const id = createRes.data.id_paciente;
    assert.equal(createRes.data.paciente.registrado_por.nombre, 'Especialista Uno');
    assert.equal(createRes.data.paciente.evaluacion_estructurada.version, 1);
    assert.match(createRes.data.paciente.evaluacion_resumen, /Amputación de miembro inferior/);
    assert.equal(createRes.data.paciente.actividad.length, 1);

    // 2. GET /pacientes/:id
    const getOne = await reqJson(`/api/protesis/pacientes/${id}`, { token: tokenA });
    assert.equal(getOne.status, 200);
    assert.equal(getOne.data.nombre_completo, 'Carlos Mendoza');
    const diagnosticoOriginal = getOne.data.diagnostico;
    const zonaOriginal = getOne.data.zona_afectada_directa;
    const medidasOriginal = getOne.data.medidas;
    assert.ok(diagnosticoOriginal);
    assert.ok(zonaOriginal);
    assert.ok(medidasOriginal);

    // 3. Bloqueo concurrente y edición parcial (no debe borrar diagnóstico/zona/medidas)
    const lockA = await reqJson(`/api/protesis/pacientes/${id}/bloqueo`, { method: 'POST', token: tokenA });
    assert.equal(lockA.status, 200);
    const editToken = lockA.data.token;
    assert.ok(editToken);

    const lockB = await reqJson(`/api/protesis/pacientes/${id}/bloqueo`, { method: 'POST', token: tokenB });
    assert.equal(lockB.status, 423);
    assert.equal(lockB.data.colaborador.nombre, 'Especialista Uno');

    const renew = await reqJson(`/api/protesis/pacientes/${id}/bloqueo/renovar`, {
        method: 'POST',
        token: tokenA,
        headers: { 'X-Edicion-Token': editToken }
    });
    assert.equal(renew.status, 200);

    const partialPut = await reqJson(`/api/protesis/pacientes/${id}`, {
        method: 'PUT',
        token: tokenA,
        headers: { 'X-Edicion-Token': editToken },
        body: {
            notas_taller: 'Usar liner de silicón',
            materiales_sugeridos: 'Fibra de carbono'
        }
    });
    assert.equal(partialPut.status, 200);
    assert.equal(partialPut.data.paciente.notas_taller, 'Usar liner de silicón');
    assert.equal(partialPut.data.paciente.diagnostico, diagnosticoOriginal);
    assert.equal(partialPut.data.paciente.zona_afectada_directa, zonaOriginal);
    assert.equal(partialPut.data.paciente.medidas, medidasOriginal);
    assert.equal(partialPut.data.paciente.version, 2);

    const unlock = await reqJson(`/api/protesis/pacientes/${id}/bloqueo`, {
        method: 'DELETE',
        token: tokenA,
        headers: { 'X-Edicion-Token': editToken }
    });
    assert.equal(unlock.status, 200);

    // 4. PUT /fecha-entrega sin bloqueo
    const fechaRes = await reqJson(`/api/protesis/pacientes/${id}/fecha-entrega`, {
        method: 'PUT',
        token: tokenB,
        body: { fecha_entrega_comprometida: '2026-12-28' }
    });
    assert.equal(fechaRes.status, 200);
    assert.equal(fechaRes.data.paciente.fecha_entrega_comprometida, '2026-12-28');

    // 5. Fotos: POST, GET lista, GET archivo binario, DELETE
    const lockFotos = await reqJson(`/api/protesis/pacientes/${id}/bloqueo`, { method: 'POST', token: tokenA });
    const fotoToken = lockFotos.data.token;

    const postFoto = await reqJson(`/api/protesis/pacientes/${id}/fotos`, {
        method: 'POST',
        token: tokenA,
        headers: { 'X-Edicion-Token': fotoToken },
        body: {
            categoria: 'perfil',
            imagen: PNG_DATA_URL,
            descripcion: 'Foto inicial'
        }
    });
    assert.equal(postFoto.status, 201);
    const fotoId = postFoto.data.foto.id;

    const listFotos = await reqJson(`/api/protesis/pacientes/${id}/fotos`, { token: tokenB });
    assert.equal(listFotos.status, 200);
    assert.equal(listFotos.data.perfil.id, fotoId);

    const fileRes = await reqJson(`/api/protesis/pacientes/${id}/fotos/${fotoId}/archivo`, { token: tokenB });
    assert.equal(fileRes.status, 200);
    assert.equal(fileRes.headers.get('content-type'), 'image/png');
    assert.deepEqual(fileRes.data, Buffer.from(PNG_BASE64, 'base64'));

    const delFoto = await reqJson(`/api/protesis/pacientes/${id}/fotos/${fotoId}`, {
        method: 'DELETE',
        token: tokenA,
        headers: { 'X-Edicion-Token': fotoToken }
    });
    assert.equal(delFoto.status, 200);

    // 6. Aprobar fabricación, agregar/eliminar evolución y concluir
    const aprobarRes = await reqJson(`/api/protesis/pacientes/${id}/aprobar`, {
        method: 'PUT',
        token: tokenA,
        headers: { 'X-Edicion-Token': fotoToken },
        body: {
            fecha_entrega_comprometida: '2026-12-30',
            notas_taller: 'Listo para laminado'
        }
    });
    assert.equal(aprobarRes.status, 200);
    assert.equal(aprobarRes.data.paciente.estado, 'En Fabricacion');

    const addEv = await reqJson(`/api/protesis/pacientes/${id}/evoluciones`, {
        method: 'POST',
        token: tokenA,
        headers: { 'X-Edicion-Token': fotoToken },
        body: {
            fecha: '2026-12-20',
            notas: 'Primera prueba de socket',
            firma: 'Dr. García'
        }
    });
    assert.equal(addEv.status, 201);
    assert.equal(addEv.data.paciente.evoluciones.length, 1);
    const evId = addEv.data.paciente.evoluciones[0].id;

    const delEv = await reqJson(`/api/protesis/pacientes/${id}/evoluciones/${evId}`, {
        method: 'DELETE',
        token: tokenA,
        headers: { 'X-Edicion-Token': fotoToken }
    });
    assert.equal(delEv.status, 200);
    assert.equal(delEv.data.paciente.evoluciones.length, 0);

    const concluirRes = await reqJson(`/api/protesis/pacientes/${id}/concluir`, {
        method: 'PUT',
        token: tokenA,
        headers: { 'X-Edicion-Token': fotoToken },
        body: {
            materiales: 'Fibra de carbono, Resina',
            fecha_diseno: '2026-12-18',
            fecha_entrega: '2026-12-29',
            observaciones: 'Adaptación óptima'
        }
    });
    assert.equal(concluirRes.status, 200);
    assert.equal(concluirRes.data.paciente.estado, 'Entregado');
    assert.ok(concluirRes.data.paciente.actividad.length >= 6);

    // Subir otra foto y probar borrado en cascada al eliminar paciente
    const postProc = await reqJson(`/api/protesis/pacientes/${id}/fotos`, {
        method: 'POST',
        token: tokenA,
        headers: { 'X-Edicion-Token': fotoToken },
        body: { categoria: 'procedimiento', imagen: PNG_DATA_URL, descripcion: 'Evidencia' }
    });
    assert.equal(postProc.status, 201);
    assert.equal(fs.readdirSync(tempMediaDir).length, 1);

    const delPac = await reqJson(`/api/protesis/pacientes/${id}`, {
        method: 'DELETE',
        token: tokenA,
        headers: { 'X-Edicion-Token': fotoToken }
    });
    assert.equal(delPac.status, 200);
    assert.equal(fs.readdirSync(tempMediaDir).length, 0);

    // Ruta inexistente devuelve JSON 404
    const notFound = await reqJson('/api/protesis/inexistente', { token: tokenA });
    assert.equal(notFound.status, 404);
    assert.equal(notFound.data.error, 'Ruta API no encontrada.');
});

test('degradación limpia cuando faltan columnas/tablas nuevas en PostgreSQL', async () => {
    mockPool.__reset(true);
    resetCapabilitiesCache();

    const token = signToken();

    const postRes = await reqJson('/api/protesis/pacientes', {
        method: 'POST',
        token,
        body: {
            nombre_completo: 'María López',
            edad: 42,
            genero: 'Femenino',
            tipo_protesis: 'Interna',
            subtipo_protesis: 'Rodilla',
            lado_afectado: 'Derecho',
            diagnostico_clinico: 'Gonartrosis severa'
        }
    });
    assert.equal(postRes.status, 201);
    assert.equal(postRes.data.paciente.nombre_completo, 'María López');
    assert.equal(postRes.data.paciente.version, 1);
    assert.deepEqual(postRes.data.paciente.actividad, []);

    const listRes = await reqJson('/api/protesis/pacientes', { token });
    assert.equal(listRes.status, 200);
    assert.equal(listRes.data.length, 1);

    const fotosRes = await reqJson(`/api/protesis/pacientes/${postRes.data.id_paciente}/fotos`, { token });
    assert.equal(fotosRes.status, 200);
    assert.deepEqual(fotosRes.data, { perfil: null, procedimiento: [] });
});

test('/api/protesis/auto-login se bloquea en producción y funciona en desarrollo local', async () => {
    const prevNodeEnv = process.env.NODE_ENV;
    try {
        process.env.NODE_ENV = 'production';
        const prodRes = await fetch(`${baseUrl}/api/protesis/auto-login`, { redirect: 'manual' });
        assert.equal(prodRes.status, 302);
        assert.equal(prodRes.headers.get('location'), '/');

        process.env.NODE_ENV = 'development';
        const devRes = await fetch(`${baseUrl}/api/protesis/auto-login`, { redirect: 'manual' });
        assert.equal(devRes.status, 302);
        assert.equal(devRes.headers.get('location'), '/protesis/');
        const setCookie = devRes.headers.get('set-cookie') || '';
        assert.match(setCookie, /auth_token=/);
    } finally {
        process.env.NODE_ENV = prevNodeEnv;
    }
});

test('GET /api/protesis/colaboradores fallback local requiere sesión y fusiona usuarios y SSO sin contraseñas', async () => {
    mockPool.__reset(false, false);
    resetCapabilitiesCache();

    const unauth = await reqJson('/api/protesis/colaboradores');
    assert.equal(unauth.status, 401);

    const tokenSso = signToken({
        id_usuario: 65,
        nombre: 'Dra. Sofía',
        usuario: 'sofia',
        correo: 'sofia@centro.org',
        rol: 'protesis_ayudante'
    });

    const createRes = await reqJson('/api/protesis/pacientes', {
        method: 'POST',
        token: tokenSso,
        body: {
            nombre_completo: 'Paciente Colaborador',
            edad: 29,
            genero: 'Femenino'
        }
    });
    assert.equal(createRes.status, 201);

    const listRes = await reqJson('/api/protesis/colaboradores', { token: tokenSso });
    assert.equal(listRes.status, 200);
    assert.equal(listRes.data.fuente, 'local_fallback');
    assert.equal(listRes.data.requiere_permisos_public, true);
    assert.equal(listRes.data.es_admin, false);
    assert.ok(listRes.data.colaboradores.some(u => u.id === 1 && u.usuario === 'admin_protesis'));
    assert.ok(listRes.data.colaboradores.some(u => u.id === 65 && u.correo === 'sofia@centro.org'));
    for (const u of listRes.data.colaboradores) {
        assert.equal(Object.prototype.hasOwnProperty.call(u, 'password'), false);
    }

    // Bloqueo en POST/PUT cuando faltan permisos sobre public.usuarios
    const tokenAdmin = signToken({ id_usuario: 1, nombre: 'Admin', usuario: 'admin', rol: 'administrador' });
    const postBlocked = await reqJson('/api/protesis/colaboradores', {
        method: 'POST',
        token: tokenAdmin,
        body: {
            nombre_usuario: 'Nuevo',
            correo: 'nuevo@centro.org',
            rol_protesis: 'protesis_ayudante',
            password: 'Password123'
        }
    });
    assert.equal(postBlocked.status, 503);
    assert.equal(postBlocked.data.requiere_permisos_public, true);

    // Modo degradado (legacyMode sin columna registrado_por ni public.usuarios)
    mockPool.__reset(true, false);
    resetCapabilitiesCache();
    const legacyRes = await reqJson('/api/protesis/colaboradores', { token: tokenSso });
    assert.equal(legacyRes.status, 200);
    assert.equal(legacyRes.data.fuente, 'local_fallback');
    assert.ok(legacyRes.data.colaboradores.some(u => u.id === 1 && u.usuario === 'admin_protesis'));
    assert.ok(legacyRes.data.colaboradores.some(u => u.id === 65 && u.usuario === 'sofia'));
});

test('gestión completa de usuarios en public.usuarios: roles, creación, vinculación multi-módulo, edición y protección', async () => {
    mockPool.__reset(false, true);
    resetCapabilitiesCache();

    // Poblar usuarios existentes en el Sistema Integral
    mockPool.__state.publicUsuarios.push(
        {
            id_usuario: 1,
            nombre_usuario: 'Admin Global',
            correo: 'admin@centro.org',
            password: 'hash_existente_global',
            rol: 'administrador',
            activo: true,
            fecha_creacion: new Date().toISOString()
        },
        {
            id_usuario: 2,
            nombre_usuario: 'Farmacia Mixto',
            correo: 'farmacia@centro.org',
            password: 'hash_farmacia',
            rol: 'farmacia_ayudante',
            activo: true,
            fecha_creacion: new Date().toISOString()
        },
        {
            id_usuario: 3,
            nombre_usuario: 'Solo Farmacia',
            correo: 'solofarm@centro.org',
            password: 'hash_otro',
            rol: 'farmacia_administrador',
            activo: true,
            fecha_creacion: new Date().toISOString()
        }
    );
    mockPool.__state.sedesUsuarios.push({ id_usuario: 1, sede: 'Matriz' });

    const tokenNormal = signToken({ id_usuario: 20, nombre: 'Normal', correo: 'norm@centro.org', rol: 'protesis_ayudante' });
    const tokenAdminProtesis = signToken({ id_usuario: 10, nombre: 'Admin Prótesis', correo: 'adminp@centro.org', rol: 'protesis_administrador' });

    // Usuario normal NO puede crear ni editar
    const forbidPost = await reqJson('/api/protesis/colaboradores', {
        method: 'POST',
        token: tokenNormal,
        body: { nombre_usuario: 'X', correo: 'x@centro.org', rol_protesis: 'protesis_ayudante', password: 'Password123' }
    });
    assert.equal(forbidPost.status, 403);

    const forbidPut = await reqJson('/api/protesis/colaboradores/2', {
        method: 'PUT',
        token: tokenNormal,
        body: { nombre_usuario: 'X', correo: 'farmacia@centro.org', rol_protesis: 'protesis_ayudante' }
    });
    assert.equal(forbidPut.status, 403);

    // GET solo lista usuarios de prótesis y administradores globales (oculta Solo Farmacia y nunca devuelve password)
    const getIni = await reqJson('/api/protesis/colaboradores', { token: tokenAdminProtesis });
    assert.equal(getIni.status, 200);
    assert.equal(getIni.data.fuente, 'sistema_integral');
    assert.equal(getIni.data.es_admin, true);
    assert.equal(getIni.data.colaboradores.length, 1);
    assert.equal(getIni.data.colaboradores[0].correo, 'admin@centro.org');
    assert.equal(getIni.data.colaboradores[0].es_admin_global, true);
    assert.equal(Object.prototype.hasOwnProperty.call(getIni.data.colaboradores[0], 'password'), false);

    // Admin crea nuevo usuario con correo/contraseña -> 201 y contraseña hasheada con bcrypt
    const createNew = await reqJson('/api/protesis/colaboradores', {
        method: 'POST',
        token: tokenAdminProtesis,
        body: {
            nombre_usuario: 'Laura García',
            correo: 'laura@centro.org',
            rol_protesis: 'protesis_ayudante',
            sede: 'Tijuana',
            password: 'ClaveSegura2026'
        }
    });
    assert.equal(createNew.status, 201);
    const nuevaId = createNew.data.id_usuario;
    const nuevaFila = mockPool.__state.publicUsuarios.find(u => u.id_usuario === nuevaId);
    assert.equal(nuevaFila.rol, 'protesis_ayudante');
    assert.equal(await bcrypt.compare('ClaveSegura2026', nuevaFila.password), true);

    // Admin vincula un correo ya existente de Farmacia -> 200 y preserva 'farmacia_ayudante' + su password
    const linkExisting = await reqJson('/api/protesis/colaboradores', {
        method: 'POST',
        token: tokenAdminProtesis,
        body: {
            nombre_usuario: 'Farmacia y Prótesis',
            correo: 'farmacia@centro.org',
            rol_protesis: 'protesis_ayudante',
            sede: 'Centro Comunitario'
        }
    });
    assert.equal(linkExisting.status, 200);
    assert.equal(linkExisting.data.vinculado, true);
    const farmFila = mockPool.__state.publicUsuarios.find(u => u.id_usuario === 2);
    assert.equal(farmFila.rol, 'farmacia_ayudante,protesis_ayudante');
    assert.equal(farmFila.password, 'hash_farmacia');

    // Admin edita nombre de usuario y promueve a Administrador preservando 'farmacia_ayudante'
    const editRes = await reqJson('/api/protesis/colaboradores/2', {
        method: 'PUT',
        token: tokenAdminProtesis,
        body: {
            nombre_usuario: 'Farmacia Admin Prótesis',
            correo: 'farmacia@centro.org',
            rol_protesis: 'protesis_administrador',
            sede: 'Tijuana',
            activo: true
        }
    });
    assert.equal(editRes.status, 200);
    assert.equal(farmFila.nombre_usuario, 'Farmacia Admin Prótesis');
    assert.equal(farmFila.rol, 'farmacia_ayudante,protesis_administrador');

    // Impide auto-desactivarse
    const selfDisable = await reqJson('/api/protesis/colaboradores/1', {
        method: 'PUT',
        token: signToken({ id_usuario: 1, nombre: 'Admin Global', correo: 'admin@centro.org', rol: 'administrador' }),
        body: {
            nombre_usuario: 'Admin Global',
            correo: 'admin@centro.org',
            rol_protesis: 'protesis_administrador',
            activo: false
        }
    });
    assert.equal(selfDisable.status, 400);

    // Non-global admin no puede desactivar o cambiar clave de Admin Global -> 403
    const tamperGlobal = await reqJson('/api/protesis/colaboradores/1', {
        method: 'PUT',
        token: tokenAdminProtesis,
        body: {
            nombre_usuario: 'Admin Global',
            correo: 'admin@centro.org',
            rol_protesis: 'protesis_administrador',
            password: 'HackPassword123',
            activo: true
        }
    });
    assert.equal(tamperGlobal.status, 403);
});

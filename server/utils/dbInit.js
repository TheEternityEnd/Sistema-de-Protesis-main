const DDL_STATEMENTS = [
    `ALTER TABLE protesis.pacientes ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;`,
    `ALTER TABLE protesis.pacientes ADD COLUMN IF NOT EXISTS registrado_por JSONB;`,
    `ALTER TABLE protesis.pacientes ADD COLUMN IF NOT EXISTS actividad JSONB NOT NULL DEFAULT '[]'::jsonb;`,
    `ALTER TABLE protesis.evaluaciones ADD COLUMN IF NOT EXISTS evaluacion_estructurada JSONB;`,
    `ALTER TABLE protesis.evaluaciones ADD COLUMN IF NOT EXISTS evaluacion_resumen TEXT;`,
    `CREATE TABLE IF NOT EXISTS protesis.adjuntos (
        id UUID PRIMARY KEY,
        id_paciente INTEGER NOT NULL
            REFERENCES protesis.pacientes(id_paciente)
            ON DELETE CASCADE,
        categoria TEXT NOT NULL
            CHECK (categoria IN ('perfil', 'procedimiento', 'evidencia', 'voz')),
        archivo TEXT NOT NULL UNIQUE,
        mime TEXT NOT NULL,
        bytes INTEGER NOT NULL CHECK (bytes > 0),
        nota TEXT NOT NULL DEFAULT '',
        autor TEXT NOT NULL DEFAULT 'Usuario',
        autor_json JSONB,
        creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );`,
    `ALTER TABLE protesis.adjuntos ADD COLUMN IF NOT EXISTS autor_json JSONB;`,
    `DO $$
     BEGIN
       IF EXISTS (
         SELECT 1
         FROM pg_constraint c
         JOIN pg_class t ON c.conrelid = t.oid
         JOIN pg_namespace n ON t.relnamespace = n.oid
         WHERE n.nspname = 'protesis'
           AND t.relname = 'adjuntos'
           AND c.conname = 'adjuntos_categoria_check'
           AND pg_get_constraintdef(c.oid) NOT LIKE '%procedimiento%'
       ) THEN
         ALTER TABLE protesis.adjuntos DROP CONSTRAINT adjuntos_categoria_check;
         ALTER TABLE protesis.adjuntos
           ADD CONSTRAINT adjuntos_categoria_check
           CHECK (categoria IN ('perfil', 'procedimiento', 'evidencia', 'voz'));
       END IF;
     END $$;`,
    `CREATE UNIQUE INDEX IF NOT EXISTS adjuntos_un_perfil
     ON protesis.adjuntos(id_paciente)
     WHERE categoria = 'perfil';`,
    `CREATE INDEX IF NOT EXISTS adjuntos_paciente_fecha
     ON protesis.adjuntos(id_paciente, creado_en DESC);`
];

let cachedCapabilities = null;
let pendingInit = null;

async function inspectCapabilities(pool) {
    const res = await pool.query(`
        SELECT table_name, column_name
        FROM information_schema.columns
        WHERE table_schema = 'protesis'
          AND table_name IN ('pacientes', 'evaluaciones', 'adjuntos')
    `);

    const cols = {
        pacientes: new Set(),
        evaluaciones: new Set(),
        adjuntos: new Set()
    };

    for (const row of res.rows || []) {
        if (cols[row.table_name]) {
            cols[row.table_name].add(row.column_name);
        }
    }

    return {
        hasVersion: cols.pacientes.has('version'),
        hasRegistradoPor: cols.pacientes.has('registrado_por'),
        hasActividad: cols.pacientes.has('actividad'),
        hasEvalEstructurada: cols.evaluaciones.has('evaluacion_estructurada'),
        hasEvalResumen: cols.evaluaciones.has('evaluacion_resumen'),
        hasAdjuntos: cols.adjuntos.size > 0,
        hasAdjuntosAutorJson: cols.adjuntos.has('autor_json')
    };
}

/**
 * Ejecuta las migraciones DDL idempotentes una por una y detecta las columnas
 * disponibles en PostgreSQL sin detener el arranque si faltan permisos DDL.
 */
async function ensureSchema(pool) {
    if (pendingInit) return pendingInit;

    pendingInit = (async () => {
        for (const sql of DDL_STATEMENTS) {
            try {
                await pool.query(sql);
            } catch (err) {
                console.warn('⚠️  Aviso en auto-migración DDL:', err.message);
            }
        }

        try {
            const caps = await inspectCapabilities(pool);
            cachedCapabilities = caps;

            const missing = Object.entries(caps)
                .filter(([, ok]) => !ok)
                .map(([key]) => key);

            if (missing.length > 0) {
                console.warn(
                    `⚠️  Capacidades de BD pendientes (${missing.join(', ')}). ` +
                    'Ejecuta server/migrations/001_colaboracion_y_evaluacion.sql como administrador si el usuario de BD no tiene permisos DDL.'
                );
            } else {
                console.log('✅ Esquema protesis verificado y actualizado.');
            }

            return caps;
        } catch (err) {
            console.warn('⚠️  No se pudo inspeccionar el esquema en PostgreSQL:', err.message);
            return null;
        } finally {
            pendingInit = null;
        }
    })();

    return pendingInit;
}

async function getCapabilities(pool) {
    if (cachedCapabilities) return cachedCapabilities;

    const caps = await ensureSchema(pool);
    if (caps) return caps;

    return {
        hasVersion: false,
        hasRegistradoPor: false,
        hasActividad: false,
        hasEvalEstructurada: false,
        hasEvalResumen: false,
        hasAdjuntos: false,
        hasAdjuntosAutorJson: false
    };
}

function resetCapabilitiesCache() {
    cachedCapabilities = null;
    pendingInit = null;
}

module.exports = {
    DDL_STATEMENTS,
    ensureSchema,
    getCapabilities,
    inspectCapabilities,
    resetCapabilitiesCache
};

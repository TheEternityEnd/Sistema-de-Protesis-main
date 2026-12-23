BEGIN;

CREATE SCHEMA IF NOT EXISTS protesis;

-- Controlar cambios simultáneos, autoría y bitácora de modificaciones.
ALTER TABLE protesis.pacientes
    ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;

ALTER TABLE protesis.pacientes
    ADD COLUMN IF NOT EXISTS registrado_por JSONB;

ALTER TABLE protesis.pacientes
    ADD COLUMN IF NOT EXISTS actividad JSONB NOT NULL DEFAULT '[]'::jsonb;

-- Captura clínica estructurada y resumen legible por idioma.
ALTER TABLE protesis.evaluaciones
    ADD COLUMN IF NOT EXISTS evaluacion_estructurada JSONB;

ALTER TABLE protesis.evaluaciones
    ADD COLUMN IF NOT EXISTS evaluacion_resumen TEXT;

-- Referencias a fotografías de perfil / procedimiento y evidencias.
CREATE TABLE IF NOT EXISTS protesis.adjuntos (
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
);

ALTER TABLE protesis.adjuntos
    ADD COLUMN IF NOT EXISTS autor_json JSONB;

DO $$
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
END $$;

-- Cada paciente tendrá una sola foto de perfil.
CREATE UNIQUE INDEX IF NOT EXISTS adjuntos_un_perfil
    ON protesis.adjuntos(id_paciente)
    WHERE categoria = 'perfil';

-- Facilitar la consulta de los archivos del paciente.
CREATE INDEX IF NOT EXISTS adjuntos_paciente_fecha
    ON protesis.adjuntos(id_paciente, creado_en DESC);

COMMIT;

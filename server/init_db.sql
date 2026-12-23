-- Si no existe el esquema, lo creamos
CREATE SCHEMA IF NOT EXISTS protesis;

-- Tabla principal de pacientes
CREATE TABLE IF NOT EXISTS protesis.pacientes (
    id_paciente SERIAL PRIMARY KEY,
    nombre_completo VARCHAR(255) NOT NULL,
    edad INTEGER NOT NULL,
    genero VARCHAR(50) NOT NULL,
    telefono VARCHAR(50),
    contacto_emergencia VARCHAR(255),
    municipio VARCHAR(255),
    no_expediente_externo VARCHAR(100),
    nombre_tutor VARCHAR(255),
    comorbilidades TEXT,
    nivel_socioeconomico VARCHAR(100),
    fecha_registro TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    version INTEGER NOT NULL DEFAULT 1,
    registrado_por JSONB,
    actividad JSONB NOT NULL DEFAULT '[]'::jsonb
);

-- Tabla de evaluaciones y seguimiento clínico
CREATE TABLE IF NOT EXISTS protesis.evaluaciones (
    id_evaluacion SERIAL PRIMARY KEY,
    id_paciente INTEGER NOT NULL
        REFERENCES protesis.pacientes(id_paciente)
        ON DELETE CASCADE,
    lado_afectado VARCHAR(50),
    tipo_protesis VARCHAR(50),
    subtipo_protesis VARCHAR(100),
    estado VARCHAR(50) DEFAULT 'En proceso',
    trazo_maniqui TEXT,
    medidas TEXT,
    medidas_generales TEXT,
    zona_afectada_directa TEXT,
    diagnostico TEXT,
    materiales TEXT,
    fecha_diseno DATE,
    fecha_entrega DATE,
    observaciones TEXT,
    tiempo_amputacion VARCHAR(255),
    fecha_entrega_comprometida DATE,
    fecha_aprobacion TIMESTAMP,
    notas_taller TEXT,
    materiales_sugeridos TEXT,
    fecha_esperada_recepcion DATE,
    evoluciones JSONB DEFAULT '[]'::jsonb,
    evaluacion_estructurada JSONB,
    evaluacion_resumen TEXT,
    fecha_registro TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Referencias a fotografías de perfil / procedimiento y evidencias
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

CREATE UNIQUE INDEX IF NOT EXISTS adjuntos_un_perfil
    ON protesis.adjuntos(id_paciente)
    WHERE categoria = 'perfil';

CREATE INDEX IF NOT EXISTS adjuntos_paciente_fecha
    ON protesis.adjuntos(id_paciente, creado_en DESC);

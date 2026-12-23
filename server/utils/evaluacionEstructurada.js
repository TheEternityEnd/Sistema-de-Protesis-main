const catalogo = require('../catalogo-evaluacion.json');

const GRUPOS_BASE = ['amputacion', 'movilidad', 'estilo', 'diagnostico', 'zona', 'medidas', 'componentes'];
const camposDe = grupos => catalogo.campos.filter(c => grupos.includes(c.grupo));
const opcionesDe = campo => [
    ...(campo.opciones || []),
    ...(campo.otro ? [['__otro__', 'Otro (especificar)', 'Other (specify)']] : [])
];

function crearVacio(grupos = GRUPOS_BASE) {
    return Object.fromEntries(camposDe(grupos).map(c => [
        c.id, { valor: c.tipo === 'varios' ? [] : '', otro: '', ...(c.unidad ? { unidad: c.unidad } : {}) }
    ]));
}

function fechaValida(valor) {
    const fecha = new Date(valor + 'T12:00:00Z');
    return /^\d{4}-\d{2}-\d{2}$/.test(valor) &&
        !Number.isNaN(fecha.getTime()) && fecha.toISOString().slice(0, 10) === valor;
}

function normalizarDatos(entrada, grupos = GRUPOS_BASE) {
    if (!entrada || typeof entrada !== 'object' || Array.isArray(entrada)) {
        throw new Error('La evaluación enviada no es válida.');
    }
    const campos = camposDe(grupos);
    const permitidos = new Set(campos.map(c => c.id));
    if (Object.keys(entrada).some(id => !permitidos.has(id))) {
        throw new Error('La evaluación contiene un campo desconocido.');
    }
    const salida = crearVacio(grupos);
    for (const campo of campos) {
        const fallar = mensaje => {
            const error = new Error(campo.titulo[0] + ': ' + mensaje);
            error.campo = campo.id;
            error.paso = catalogo.grupos.find(g => g.id === campo.grupo).paso;
            throw error;
        };
        const dato = entrada[campo.id] ?? salida[campo.id];
        if (!dato || typeof dato !== 'object' || Array.isArray(dato) ||
            Object.keys(dato).some(k => !['valor', 'otro', 'unidad'].includes(k))) {
            fallar('el valor no es válido.');
        }
        let valor = dato.valor ?? (campo.tipo === 'varios' ? [] : '');
        const otro = dato.otro ?? '';
        if (typeof otro !== 'string' || otro.length > 1000) fallar('revisa Otro (máximo 1000 caracteres).');
        if (campo.tipo === 'varios') {
            if (!Array.isArray(valor) || valor.some(v => typeof v !== 'string')) fallar('selecciona opciones válidas.');
            const ids = opcionesDe(campo).map(o => o[0]);
            if (valor.some(v => !ids.includes(v))) fallar('hay una opción desconocida.');
            valor = ids.filter(id => valor.includes(id));
            if (valor.length > 1 && (campo.exclusivos || []).some(id => valor.includes(id))) {
                fallar('la opción Ninguna no puede combinarse con otras.');
            }
        } else {
            if (typeof valor !== 'string' || valor.length > 10000) fallar('escribe un valor de máximo 10000 caracteres.');
            valor = valor.trim();
            if (campo.tipo === 'uno' && valor && !opcionesDe(campo).some(o => o[0] === valor)) {
                fallar('selecciona una opción válida.');
            }
            if (campo.tipo === 'fecha' && valor && !fechaValida(valor)) fallar('selecciona una fecha válida.');
            if (campo.tipo === 'numero' && valor) {
                valor = valor.replace(',', '.');
                if (!/^\d+(\.\d+)?$/.test(valor) || !Number.isFinite(Number(valor)) || Number(valor) <= 0) {
                    fallar('la medida debe ser un número positivo.');
                }
            }
        }
        const tieneOtro = Array.isArray(valor) ? valor.includes('__otro__') : valor === '__otro__';
        if (tieneOtro && !otro.trim()) fallar('especifica la opción Otro.');
        const normalizado = { valor, otro: tieneOtro ? otro.trim() : '' };
        if (campo.tipo === 'numero') {
            const unidad = dato.unidad ?? campo.unidad;
            if (!campo.unidades.includes(unidad)) fallar('selecciona una unidad válida.');
            normalizado.unidad = unidad;
        }
        salida[campo.id] = normalizado;
    }
    return salida;
}

function valorCampo(campo, dato) {
    if (!dato) return '';
    const valor = dato.valor;
    if (campo.tipo === 'varios' || campo.tipo === 'uno') {
        const seleccion = Array.isArray(valor) ? valor : [valor];
        return opcionesDe(campo).filter(o => seleccion.includes(o[0])).map(o =>
            o[0] === '__otro__' ? (dato.otro || '').trim() : o[1]
        ).filter(Boolean).join(', ');
    }
    const texto = String(valor ?? '').trim();
    if (!texto) return '';
    return campo.tipo === 'numero' ? texto + ' ' + (dato.unidad || campo.unidad) : texto;
}

function resumirGrupo(datos, grupo) {
    return camposDe([grupo]).map(c => {
        const texto = valorCampo(c, datos[c.id]);
        return texto ? c.titulo[0] + ': ' + texto : '';
    }).filter(Boolean).join('\n');
}

function resumenCompleto(datos) {
    return catalogo.grupos.filter(g => GRUPOS_BASE.includes(g.id)).map(g => {
        const texto = resumirGrupo(datos, g.id);
        return texto ? g.titulo[0] + '\n' + texto : '';
    }).filter(Boolean).join('\n\n');
}

function crearDatosPaciente(paciente = {}) {
    const datos = crearVacio();
    const anteriores = paciente?.evaluacion_estructurada;
    if (anteriores?.version === 1 && anteriores.datos && typeof anteriores.datos === 'object') {
        return { ...datos, ...anteriores.datos };
    }
    for (const campo of camposDe(GRUPOS_BASE).filter(c => c.legacy)) {
        const texto = campo.legacy.map(key => paciente?.[key]).find(v => typeof v === 'string' && v);
        if (texto) datos[campo.id].valor = texto;
    }
    return datos;
}

function prepararDatosEvaluacion(formulario, datos) {
    const medidas = [resumirGrupo(datos, 'medidas'), resumirGrupo(datos, 'componentes')].filter(Boolean).join('\n\n');
    return {
        ...formulario,
        evaluacion_estructurada: { version: 1, datos },
        evaluacion_resumen: resumenCompleto(datos),
        diagnostico_clinico: resumirGrupo(datos, 'diagnostico'),
        descripcion_detallada: resumirGrupo(datos, 'zona'),
        medidas
    };
}

function compararCambiosEvaluacion(paciente, paquete) {
    const antes = normalizarDatos(crearDatosPaciente(paciente));
    const despues = normalizarDatos(paquete.datos);

    return camposDe(GRUPOS_BASE).flatMap(campo => {
        const valorAntes = valorCampo(campo, antes[campo.id]);
        const valorDespues = valorCampo(campo, despues[campo.id]);

        if (valorAntes === valorDespues) return [];

        return [{
            campo: 'evaluacion.' + campo.id,
            antes: valorAntes,
            despues: valorDespues
        }];
    });
}

function validarCapturaEstructurada(req, res, next) {
    if (!Object.prototype.hasOwnProperty.call(req.body || {}, 'evaluacion_estructurada')) return next();
    try {
        const paquete = req.body.evaluacion_estructurada;
        if (!paquete || paquete.version !== 1 || JSON.stringify(paquete).length > 150000) {
            throw new Error('La versión o el tamaño de la evaluación no es válido.');
        }
        const datos = normalizarDatos(paquete.datos);
        req.body = prepararDatosEvaluacion(req.body, datos);
        next();
    } catch (error) {
        res.status(400).json({ error: error.message });
    }
}

module.exports = {
    validarCapturaEstructurada,
    normalizarDatos,
    prepararDatosEvaluacion,
    resumenCompleto,
    compararCambiosEvaluacion,
    crearDatosPaciente
};

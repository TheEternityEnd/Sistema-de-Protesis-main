import catalogo from './catalogo-evaluacion.json';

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

function validarDatos(entrada, grupos = GRUPOS_BASE) {
    try {
        const sonTodos = grupos.length === GRUPOS_BASE.length && GRUPOS_BASE.every(g => grupos.includes(g));
        const subset = sonTodos ? entrada : Object.fromEntries(camposDe(grupos).map(c => [c.id, entrada[c.id]]));
        normalizarDatos(subset, grupos);
        return null;
    } catch (error) {
        return { mensaje: error.message, campo: error.campo, paso: error.paso };
    }
}

function valorCampo(campo, dato, idioma = 0) {
    if (!dato) return '';

    const valor = dato.valor;

    if (campo.tipo === 'varios' || campo.tipo === 'uno') {
        const seleccion = Array.isArray(valor) ? valor : [valor];

        return opcionesDe(campo)
            .filter(opcion => seleccion.includes(opcion[0]))
            .map(opcion => {
                if (opcion[0] === '__otro__') {
                    return (dato.otro || '').trim();
                }

                return opcion[idioma + 1] || opcion[1];
            })
            .filter(Boolean)
            .join(', ');
    }

    const texto = String(valor ?? '').trim();

    if (!texto) return '';

    return campo.tipo === 'numero'
        ? texto + ' ' + (dato.unidad || campo.unidad)
        : texto;
}

function resumirGrupo(datos, grupo, idioma = 0) {
    return camposDe([grupo])
        .map(campo => {
            const texto = valorCampo(
                campo,
                datos[campo.id],
                idioma
            );

            const titulo = campo.titulo[idioma] || campo.titulo[0];

            return texto ? titulo + ': ' + texto : '';
        })
        .filter(Boolean)
        .join('\n');
}

function resumenCompleto(datos, idioma = 0) {
    return catalogo.grupos
        .filter(grupo => GRUPOS_BASE.includes(grupo.id))
        .map(grupo => {
            const texto = resumirGrupo(datos, grupo.id, idioma);
            const titulo = grupo.titulo[idioma] || grupo.titulo[0];

            return texto ? titulo + '\n' + texto : '';
        })
        .filter(Boolean)
        .join('\n\n');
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

function crearMateriales(texto = '') {
    const datos = crearVacio(['cierre']);
    if (!texto.trim()) return datos;
    const campo = catalogo.campos.find(c => c.id === 'materiales_usados');
    const normal = valor => valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
    const conocidos = [], otros = [];
    texto.split(',').map(v => v.trim()).filter(Boolean).forEach(valor => {
        const opcion = campo.opciones.find(o => normal(o[1]) === normal(valor));
        if (opcion) conocidos.push(opcion[0]); else otros.push(valor);
    });
    datos.materiales_usados = {
        valor: [...new Set(conocidos), ...(otros.length ? ['__otro__'] : [])],
        otro: otros.join(', ')
    };
    return datos;
}

export { catalogo, GRUPOS_BASE, camposDe, opcionesDe, crearVacio, normalizarDatos, validarDatos, valorCampo, resumirGrupo, resumenCompleto, crearDatosPaciente, prepararDatosEvaluacion, crearMateriales };
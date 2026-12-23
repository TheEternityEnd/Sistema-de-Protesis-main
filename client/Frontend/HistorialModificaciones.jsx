import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import axios from 'axios';
import catalogo from './catalogo-evaluacion.json';
import {translateGender, translateSide, translateStatus, translateProsthesisType, translateProsthesisSubtype} from '../src/utils/i18nHelpers';
const etiquetas = {
        ...Object.fromEntries(catalogo.campos.map(campo => [
        'evaluacion.' + campo.id, campo.titulo
    ])),
    nombre_completo: ['Nombre', 'Name'],
    edad: ['Edad', 'Age'],
    genero: ['Género', 'Gender'],
    telefono: ['Teléfono', 'Phone'],
    contacto_emergencia: ['Contacto de emergencia', 'Emergency contact'],
    municipio: ['Municipio', 'Municipality'],
    no_expediente_externo: ['Expediente externo', 'External record'],
    nombre_tutor: ['Tutor', 'Guardian'],
    comorbilidades: ['Comorbilidades', 'Comorbidities'],
    lado_afectado: ['Lado afectado', 'Affected side'],
    tipo_protesis: ['Tipo de prótesis', 'Prosthesis type'],
    subtipo_protesis: ['Subtipo de prótesis', 'Prosthesis subtype'],
    medidas_generales: ['Medidas generales', 'General measurements'],
    zona_afectada_directa: ['Zona afectada', 'Affected area'],
    diagnostico: ['Diagnóstico', 'Diagnosis'],
    trazo_maniqui: ['Dibujo del maniquí', 'Mannequin drawing'],
    medidas: ['Medidas', 'Measurements'],
    tiempo_amputacion: ['Tiempo de amputación', 'Time since amputation'],
    notas_taller: ['Notas', 'Notes'],
    materiales_sugeridos: ['Materiales sugeridos', 'Suggested materials'],
    fecha_esperada_recepcion: ['Recepción esperada', 'Expected reception'],
    fecha_entrega_comprometida: ['Fecha de entrega', 'Delivery date'],
    nivel_socioeconomico: ['Nivel socioeconómico', 'Socioeconomic level'],
    estado: ['Estado', 'Status'],
    fecha_aprobacion: ['Aprobación de fabricación', 'Fabrication approval'],
    materiales: ['Materiales utilizados', 'Materials used'],
    fecha_diseno: ['Fecha de inicio', 'Start date'],
    fecha_entrega: ['Fecha de entrega real', 'Actual delivery date'],
    observaciones: ['Observaciones', 'Observations'],
    seguimiento_clinico: ['Seguimiento clínico eliminado', 'Deleted clinical follow-up'],
    evaluacion_estructurada: ['Evaluación detallada', 'Detailed evaluation']
};

function separarResumenHistorial(texto) {
    const campos = catalogo.campos.filter(campo =>
        !['seguimiento', 'cierre'].includes(campo.grupo)
    );
    const prefijos = campos.flatMap(campo =>
        campo.titulo.map(titulo => ({
            id: campo.id,
            texto: titulo + ': '
        }))
    ).sort((a, b) => b.texto.length - a.texto.length);
    const titulos = new Set(catalogo.grupos.flatMap(grupo => grupo.titulo));
    const valores = new Map();
    let actual = null;

    for (const linea of String(texto ?? '').replace(/\r\n?/g, '\n').split('\n')) {
        const inicio = prefijos.find(prefijo => linea.startsWith(prefijo.texto));

        if (inicio) {
            actual = inicio.id;
            valores.set(actual, [linea.slice(inicio.texto.length)]);
        } else if (titulos.has(linea.trim())) {
            actual = null;
        } else if (actual) {
            valores.get(actual).push(linea);
        }
    }

    return new Map([...valores].map(([id, lineas]) => [
        id, lineas.join('\n').trim()
    ]));
}

function prepararCambiosHistorial(lista = []) {
    const cambios = Array.isArray(lista) ? lista : [];
    const resumen = cambios.find(cambio =>
        cambio.campo === 'evaluacion_estructurada'
    );
    const antes = separarResumenHistorial(resumen?.antes);
    const despues = separarResumenHistorial(resumen?.despues);
    const separar = Boolean(resumen && (antes.size || despues.size));
    const tieneCampos = cambios.some(cambio =>
        String(cambio.campo).startsWith('evaluacion.')
    );
    const derivados = ['diagnostico', 'zona_afectada_directa', 'medidas'];

    return cambios.flatMap(cambio => {
        if (separar && cambio === resumen) {
            return catalogo.campos.flatMap(campo => {
                const valorAntes = antes.get(campo.id) || '';
                const valorDespues = despues.get(campo.id) || '';

                return valorAntes === valorDespues ? [] : [{
                    campo: 'evaluacion.' + campo.id,
                    antes: valorAntes,
                    despues: valorDespues
                }];
            });
        }

        if ((separar || tieneCampos) && derivados.includes(cambio.campo)) {
            return [];
        }

        return String(cambio.antes ?? '') === String(cambio.despues ?? '')
            ? [] : [cambio];
    });
}

function tituloAccionHistorial(accion, ingles) {
    const clave = accion === 'Modificaci\u00c3\u00b3n del expediente'
        ? 'Modificaci\u00f3n del expediente'
        : accion;
    const acciones = {
    'Registro de seguimiento clínico': [
     'Registró un seguimiento clínico',
      'Added a clinical follow-up'
        ],
        'Registro del paciente': [
            'Registr\u00f3 al paciente', 'Registered the patient'
        ],
        'Modificaci\u00f3n del expediente': [
            'Modific\u00f3 el expediente', 'Updated the record'
        ],
        'Foto de perfil actualizada': [
            'Actualiz\u00f3 la foto de perfil', 'Updated the profile photo'
        ],
        'Foto de procedimiento agregada': [
            'Agreg\u00f3 una foto del procedimiento', 'Added a procedure photo'
        ]
    };

    return acciones[clave]?.[ingles ? 1 : 0] || clave;
}

function traducirValorHistorial(campo, valor, ingles, t) {
    const original = String(valor ?? '');

    if (!ingles || !original.trim()) {
        return original;
    }

    if (campo === 'estado') {
        return translateStatus(original);
    }

    if (campo === 'genero') {
        return translateGender(original);
    }

    if (campo === 'lado_afectado') {
        return translateSide(original);
    }

    if (campo === 'tipo_protesis') {
        return translateProsthesisType(original);
    }

    if (campo === 'subtipo_protesis') {
        return translateProsthesisSubtype(original);
    }

    const traducirLista = traductor => original
        .split(/(,\s*)/)
        .map(fragmento => {
            const limpio = fragmento.trim();

            return limpio
                ? fragmento.replace(limpio, () => traductor(limpio))
                : fragmento;
        })
        .join('');

    if (campo === 'comorbilidades') {
        const opciones = [
            ['Ninguna', 'none'],
            ['Diabetes', 'diabetes'],
            ['Hipertensión', 'hypertension'],
            ['Enfermedad Vascular', 'vascular'],
            ['Obesidad', 'obesity'],
            ['Artritis', 'arthritis'],
            ['Neuropatía', 'neuropathy'],
            ['Tabaquismo', 'smoking'],
            ['Cáncer', 'cancer'],
            ['Otra', 'other']
        ];

        return traducirLista(textoValor => {
            const opcion = opciones.find(
                entrada => entrada[0] === textoValor
            );

            return opcion
                ? t(`evaluation.comorbidities.${opcion[1]}`)
                : textoValor;
        });
    }

    if (campo === 'nivel_socioeconomico') {
        const nivel = original.trim().toLowerCase();

        if (['bajo', 'medio', 'alto', 'otro'].includes(nivel)) {
            return t(`details.conclude.lvl_${nivel}`);
        }

        return original;
    }

    const nombreCampo = String(campo || '');

    const idCampo = campo === 'materiales'
        ? 'materiales_usados'
        : nombreCampo.startsWith('evaluacion.')
            ? nombreCampo.slice('evaluacion.'.length)
            : null;

    const definicion = catalogo.campos.find(
        entrada => entrada.id === idCampo
    );

    if (
        !definicion ||
        !['uno', 'varios'].includes(definicion.tipo)
    ) {
        return original;
    }

    return traducirLista(textoValor => {
        const opcion = (definicion.opciones || []).find(
            entrada =>
                entrada[1] === textoValor ||
                entrada[2] === textoValor
        );

        return opcion?.[2] || textoValor;
    });
}

export default function HistorialModificaciones({ pacienteId }) {
    const { t, i18n } = useTranslation();
    const ingles = i18n.resolvedLanguage?.startsWith('en');
    const texto = (es, en) => ingles ? en : es;

    const [actividad, setActividad] = useState([]);
    const [cargando, setCargando] = useState(true);
    const [error, setError] = useState(false);

    useEffect(() => {
        let activo = true;
        let consultando = false;

        setActividad([]);
        setCargando(true);
        setError(false);

        async function cargar() {
            if (consultando || !pacienteId) return;
            consultando = true;

            try {
                const respuesta = await axios.get(
                    `/api/protesis/pacientes/${pacienteId}`
                );

                if (activo) {
                    setActividad(respuesta.data.actividad || []);
                    setError(false);
                }
            } catch {
                if (activo) setError(true);
            } finally {
                consultando = false;
                if (activo) setCargando(false);
            }
        }

        cargar();
        const intervalo = setInterval(cargar, 5000);

        return () => {
            activo = false;
            clearInterval(intervalo);
        };
    }, [pacienteId]);

    return (
        <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="mb-4 text-lg font-bold text-slate-800">
                {texto('Historial de modificaciones', 'Change history')}
            </h2>

            {error && (
                <p role="alert" className="mb-3 text-sm text-red-600">
                    {texto(
                        'No se pudo actualizar el historial.',
                        'Could not update the history.'
                    )}
                </p>
            )}

            {cargando ? (
                <p>{texto('Cargando...', 'Loading...')}</p>
            ) : actividad.length === 0 ? (
                <p className="text-sm text-slate-500">
                    {texto('Sin actividad disponible.', 'No activity available.')}
                </p>
            ) : (
                <div className="max-h-96 space-y-3 overflow-y-auto">
                    {[...actividad].reverse().map((evento, indice) => (
                        <article
                            key={`${evento.fecha}-${indice}`}
                            className="rounded-xl bg-slate-50 p-4"
                        >
                            <p className="font-semibold text-slate-800">
                                {evento.colaborador?.nombre ||
                                    texto('Sin información', 'No information')}
                                {evento.colaborador?.usuario &&
                                    ` (@${evento.colaborador.usuario})`}
                            </p>

                            <p className="text-xs text-slate-500">
                                {new Date(evento.fecha).toLocaleString(
                                    ingles ? 'en-US' : 'es-MX'
                                )}
                            </p>

                            <p className="mt-2 text-sm font-medium text-teal-700">
                                {tituloAccionHistorial(evento.accion, ingles)}
                            </p>

                            <ul className="mt-2 space-y-2">
                                {prepararCambiosHistorial(evento.cambios).map((cambio, posicion) => (
                                    <li
                                        key={`${cambio.campo}-${posicion}`}
                                        className="break-words text-sm text-slate-600"
                                    >
                                        <strong>
                                            {etiquetas[cambio.campo]?.[ingles ? 1 : 0] ||
                                                cambio.campo}
                                        </strong>

                                        {cambio.campo === 'trazo_maniqui' ? (
                                            <p>
                                                {texto(
                                                    'Se modificó el dibujo.',
                                                    'The drawing was changed.'
                                                )}
                                            </p>
                                        ) : (
                                            <>
                                                <p className="whitespace-pre-wrap">
                                                    {traducirValorHistorial(
                                                        cambio.campo,
                                                        cambio.antes,
                                                        ingles,
                                                        t
                                                        ) || texto('(vacío)', '(empty)')}
                                                </p>
                                                <p className="whitespace-pre-wrap">
                                                    {traducirValorHistorial(
                                                        cambio.campo,
                                                        cambio.despues,
                                                        ingles,
                                                        t
                                                        ) || texto('(vacío)', '(empty)')}
                                                </p>
                                            </>
                                        )}
                                    </li>
                                ))}
                            </ul>
                        </article>
                    ))}
                </div>
            )}
        </section>
    );
}
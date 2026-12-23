import React, { useState, useEffect } from 'react';
import { ArrowLeft, Save, Crosshair, User, Ruler, FileText, ChevronRight, ChevronLeft, Phone, MapPin, Hash, UserCheck, Activity, CheckCircle, Clock, Calendar, ShieldCheck } from 'lucide-react';
import axios from 'axios';
import ManiquiVector from './ManiquiVector';
import { generarComprobantePaciente } from './ComprobantePacientePDF';
import { useTranslation } from 'react-i18next';
import Swal from 'sweetalert2';
import FotosPaciente from './FotosPaciente';
import CamposEvaluacion from './CamposEvaluacion';
import { catalogo, crearDatosPaciente, prepararDatosEvaluacion, normalizarDatos, validarDatos } from './evaluacion-opciones';

const STEP_DEFS = [
    { id: 1, titleKey: 'evaluation.steps.personal.title', icon: User, descKey: 'evaluation.steps.personal.desc' },
    { id: 2, titleKey: 'evaluation.steps.history.title', icon: Activity, descKey: 'evaluation.steps.history.desc' },
    { id: 3, titleKey: 'evaluation.steps.clinical.title', icon: FileText, descKey: 'evaluation.steps.clinical.desc' },
    { id: 4, titleKey: 'evaluation.steps.measures.title', icon: Ruler, descKey: 'evaluation.steps.measures.desc' }
];

const NuevaEvaluacion = ({
    onNavigate,
    pacienteAEditar = null,
    isModal = false,
    tokenEdicion = null
}) => {
    const { t, i18n } = useTranslation();
    const steps = STEP_DEFS.map(step => ({ ...step, title: t(step.titleKey), desc: t(step.descKey) }));
    const comorbidityOptions = [
        { value: 'Ninguna', key: 'none' },
        { value: 'Diabetes', key: 'diabetes' },
        { value: 'Hipertensión', key: 'hypertension' },
        { value: 'Enfermedad Vascular', key: 'vascular' },
        { value: 'Obesidad', key: 'obesity' },
        { value: 'Artritis', key: 'arthritis' },
        { value: 'Neuropatía', key: 'neuropathy' },
        { value: 'Tabaquismo', key: 'smoking' },
        { value: 'Cáncer', key: 'cancer' },
        { value: 'Otra', key: 'other' },
    ];
    const [comorbilidadesList, setComorbilidadesList] = useState([]);
    const [otraComorbilidad, setOtraComorbilidad] = useState('');
    const [currentStep, setCurrentStep] = useState(1);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState('');
    const [showSocioeconomic, setShowSocioeconomic] = useState(false);
    const [formData, setFormData] = useState({
        nombre_completo: '', edad: '', genero: '', telefono: '',
        contacto_emergencia: '', municipio: '', no_expediente_externo: '', nombre_tutor: '',
        lado_afectado: '', tipo_protesis: '', subtipo_protesis: '', medidas_especificas: '',
        descripcion_detallada: '', diagnostico_clinico: '', trazo_maniqui: '', medidas: '',
        comorbilidades: '', tiempo_amputacion: '',
        notas_taller: '', materiales_sugeridos: '', fecha_esperada_recepcion: '',
        fecha_entrega_comprometida: '', nivel_socioeconomico: ''
    });

   const [evaluacionRapida, setEvaluacionRapida] = useState(() => crearDatosPaciente(pacienteAEditar));

const cambiarEvaluacion = datos => {
    setEvaluacionRapida(datos);
    setFormData(prev => prepararDatosEvaluacion(prev, datos));
};

const obtenerCapturaActual = () => prepararDatosEvaluacion(formData, normalizarDatos(evaluacionRapida)); 

const [fotosProcedimiento, setFotosProcedimiento] = useState([]);
const [leyendoFoto, setLeyendoFoto] = useState(false);
const [pacienteFotosId, setPacienteFotosId] = useState(null);

async function prepararFoto(evento) {
    const archivo = evento.target.files?.[0];
    evento.target.value = '';

    if (!archivo || leyendoFoto || isSubmitting) return;

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(archivo.type)) {
        setError('La foto debe ser JPG, PNG o WebP.');
        return;
    }

    if (archivo.size > 5 * 1024 * 1024) {
        setError('La foto debe pesar hasta 5 MB.');
        return;
    }

    if (fotosProcedimiento.length >= 20) {
        setError('Puedes agregar hasta 20 fotos del procedimiento.');
        return;
    }

    setLeyendoFoto(true);
    setError('');

    try {
        const imagen = await new Promise((resolve, reject) => {
            const lector = new FileReader();
            lector.onload = () => resolve(lector.result);
            lector.onerror = () => reject(new Error('No se pudo leer la foto.'));
            lector.readAsDataURL(archivo);
        });

        setFotosProcedimiento(prev => [
            ...prev,
            { id: crypto.randomUUID(), imagen, descripcion: '' }
        ]);
    } catch (problema) {
        setError(problema.message);
    } finally {
        setLeyendoFoto(false);
    }
}
    useEffect(() => {
        if (pacienteAEditar) {
    const datosRapidos = crearDatosPaciente(pacienteAEditar);
    setEvaluacionRapida(datosRapidos);
    setFormData(prepararDatosEvaluacion({
                nombre_completo:       pacienteAEditar.nombre_completo       || '',
                edad:                  pacienteAEditar.edad                  || '',
                genero:                pacienteAEditar.genero                || '',
                telefono:              pacienteAEditar.telefono              || '',
                contacto_emergencia:   pacienteAEditar.contacto_emergencia   || '',
                municipio:             pacienteAEditar.municipio             || '',
                no_expediente_externo: pacienteAEditar.no_expediente_externo || '',
                nombre_tutor:          pacienteAEditar.nombre_tutor          || '',
                lado_afectado:         pacienteAEditar.lado_afectado         || '',
                tipo_protesis:         pacienteAEditar.tipo_protesis         || '',
                subtipo_protesis:      pacienteAEditar.subtipo_protesis      || '',
                medidas_especificas:   pacienteAEditar.medidas_generales     || '',
                descripcion_detallada: pacienteAEditar.zona_afectada_directa || '',
                diagnostico_clinico:   pacienteAEditar.diagnostico           || '',
                trazo_maniqui:         pacienteAEditar.trazo_maniqui         || '',
                medidas:               pacienteAEditar.medidas               || '',
                comorbilidades:        pacienteAEditar.comorbilidades        || '',
                tiempo_amputacion:     pacienteAEditar.tiempo_amputacion     || '',
                notas_taller:          pacienteAEditar.notas_taller          || '',
                materiales_sugeridos:  pacienteAEditar.materiales_sugeridos  || '',
                fecha_esperada_recepcion: pacienteAEditar.fecha_esperada_recepcion || '',
                fecha_entrega_comprometida: pacienteAEditar.fecha_entrega_comprometida || '',
               nivel_socioeconomico:  pacienteAEditar.nivel_socioeconomico  || '',
}, datosRapidos));
            if (pacienteAEditar.nivel_socioeconomico) {
                setShowSocioeconomic(true);
            }
            if (pacienteAEditar.comorbilidades) {
                const predefined = ['Ninguna', 'Diabetes', 'Hipertensión', 'Enfermedad Vascular', 'Obesidad', 'Artritis', 'Neuropatía', 'Tabaquismo', 'Cáncer'];
                const list = pacienteAEditar.comorbilidades.split(',').map(s => s.trim()).filter(Boolean);
                const known = list.filter(c => predefined.includes(c));
                const unknown = list.filter(c => !predefined.includes(c));
                
                if (unknown.length > 0) {
                    setComorbilidadesList([...known, 'Otra']);
                    setOtraComorbilidad(unknown.join(', '));
                } else {
                    setComorbilidadesList(known);
                }
            }
        }
    }, [pacienteAEditar]);

    const [telefonoActivo, setTelefonoActivo] = useState(null);

const formatearTelefono = valor => {
    const texto = String(valor ?? '');
    const numeros = texto.replace(/\D/g, '');

    if (numeros.length !== 10) return texto;

    return '(' + numeros.slice(0, 3) + ') ' +
    numeros.slice(3, 6) + '-' + numeros.slice(6);
};

const handleTelefonoChange = evento => {
    const { name, value } = evento.target;
   const limpio = value.replace(/\D/g, '').slice(0, 10);

    setFormData(prev => {
        const anterior = String(prev[name] ?? '')
            .replace(/[()\s-]/g, '');

        return anterior === limpio
            ? prev
            : { ...prev, [name]: limpio };
    });

    if (error) setError('');
};

const [contactoEmergencia, setContactoEmergencia] = useState({
    nombre: '',
    telefono: ''
});

useEffect(() => {
    const texto = String(pacienteAEditar?.contacto_emergencia ?? '');
    const partes = texto.match(/^(.*?)\s*·\s*(\+?[\d()\s.-]*)$/s);
    const soloTelefono = /^\+?[\d()\s.-]+$/.test(texto) && /\d/.test(texto);

    setContactoEmergencia({
        nombre: partes ? partes[1] : soloTelefono ? '' : texto,
        telefono: partes ? partes[2].trim() : soloTelefono ? texto.trim() : ''
    });
}, [pacienteAEditar]);

const cambiarContactoEmergencia = (campo, valor) => {
    const nuevoValor = campo === 'telefono'
    ? valor.replace(/\D/g, '').slice(0, 10)
    : valor;

    const anterior = campo === 'telefono'
        ? contactoEmergencia.telefono.replace(/[()\s.-]/g, '')
        : contactoEmergencia.nombre;

    if (anterior === nuevoValor) return;

    const actualizado = { ...contactoEmergencia, [campo]: nuevoValor };
    setContactoEmergencia(actualizado);

    const resumen = [actualizado.nombre.trim(), actualizado.telefono.trim()]
        .filter(Boolean)
        .join(' · ');

    setFormData(prev => ({ ...prev, contacto_emergencia: resumen }));
    if (error) setError('');
};

const nombreSubtipoSeleccionado = (subtipo, clave, ladoForzado = '') => {
    const nombres = {
        Cadera: [
            ['Cadera izquierda', 'Cadera derecha'],
            ['Left hip', 'Right hip']
        ],
        Rodilla: [
            ['Rodilla izquierda', 'Rodilla derecha'],
            ['Left knee', 'Right knee']
        ],
        'Pierna Transfemoral': [
            ['Pierna transfemoral izquierda', 'Pierna transfemoral derecha'],
            ['Left transfemoral leg', 'Right transfemoral leg']
        ]
    };

    const lado = ladoForzado || formData.lado_afectado;

    if (
        formData.subtipo_protesis !== subtipo ||
        !nombres[subtipo] ||
        !['Izquierdo', 'Derecho', 'Bilateral'].includes(lado)
    ) {
        return clave ? t(clave) : '';
    }

    const idioma = (i18n.resolvedLanguage || i18n.language || 'es')
        .startsWith('en') ? 1 : 0;

    return nombres[subtipo][idioma][lado === 'Derecho' ? 1 : 0];
};

    const handleInputChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
        if (error) setError('');
    };

    const nextStep = () => {
        const grupos = catalogo.grupos.filter(g => g.paso === currentStep).map(g => g.id);
        const problemaOpciones = validarDatos(evaluacionRapida, grupos);
        if (problemaOpciones) {
            setError(problemaOpciones.mensaje);
            return;
        }
        // Validaciones por paso
        if (currentStep === 1) {
            if (!formData.nombre_completo || !formData.edad || !formData.genero) {
                setError(t('evaluation.errors.step1_required'));
                window.scrollTo({ top: 0, behavior: 'smooth' });
                return;
            }
        } else if (currentStep === 3) {
            if (!formData.tipo_protesis || !formData.diagnostico_clinico || !formData.descripcion_detallada || !formData.trazo_maniqui) {
                setError(t('evaluation.errors.step3_required'));
                window.scrollTo({ top: 0, behavior: 'smooth' });
                return;
            }
        }
        setError('');
        setCurrentStep(prev => Math.min(prev + 1, steps.length));
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const prevStep = () => {
        setError('');
        setCurrentStep(prev => Math.max(prev - 1, 1));
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };


    const handleSubmit = async (e) => {
        e.preventDefault();
        if (leyendoFoto || isSubmitting) return;

        const problemaOpciones = validarDatos(evaluacionRapida);
        if (problemaOpciones) {
            setError(problemaOpciones.mensaje);
            if (problemaOpciones.paso) setCurrentStep(problemaOpciones.paso);
            return;
        }
        const formData = obtenerCapturaActual();
        
        // Final check just in case
        if (!formData.nombre_completo || !formData.edad || !formData.genero || !formData.tipo_protesis) {
            setError(t('evaluation.errors.final_required'));
            window.scrollTo({ top: 0, behavior: 'smooth' });
            return;
        }

        setIsSubmitting(true);
        setError('');
        
        try {
            const finalComorbs = comorbilidadesList.map(c => c === 'Otra' ? otraComorbilidad : c).filter(Boolean);
            const comorbs = finalComorbs.join(', ');
            formData.comorbilidades = comorbs;

           if (pacienteAEditar) {
    const respuestaEdicion = await axios.put(
    `/api/protesis/pacientes/${pacienteAEditar.id}`,
    formData,
    {
        headers: tokenEdicion
            ? { 'X-Edicion-Token': tokenEdicion }
            : {}
    }
);

                const updatedPatient = respuestaEdicion.data?.paciente || {
                    ...pacienteAEditar,
                    nombre_completo:       formData.nombre_completo,
                    edad:                  formData.edad,
                    genero:                formData.genero,
                    telefono:              formData.telefono,
                    contacto_emergencia:   formData.contacto_emergencia,
                    municipio:             formData.municipio,
                    no_expediente_externo: formData.no_expediente_externo,
                    nombre_tutor:          formData.nombre_tutor,
                    comorbilidades:        formData.comorbilidades,
                    lado_afectado:         formData.lado_afectado,
                    tipo_protesis:         formData.tipo_protesis,
                    subtipo_protesis:      formData.subtipo_protesis,
                    medidas_generales:     formData.medidas_especificas,
                    zona_afectada_directa: formData.descripcion_detallada,
                    diagnostico:           formData.diagnostico_clinico,
                    trazo_maniqui:         formData.trazo_maniqui,
                    medidas:               formData.medidas,
                    tiempo_amputacion:     formData.tiempo_amputacion,
                    notas_taller:          formData.notas_taller,
                    materiales_sugeridos:  formData.materiales_sugeridos,
                    fecha_esperada_recepcion: formData.fecha_esperada_recepcion,
                    fecha_entrega_comprometida: formData.fecha_entrega_comprometida,
                    nivel_socioeconomico:  formData.nivel_socioeconomico,
                };
                await Swal.fire({
                    icon: 'success',
                    title: t('evaluation.swal.updated_title'),
                    text: t('evaluation.success_edit'),
                    confirmButtonColor: '#3085d6'
                });

                if (tokenEdicion) {
    await axios.delete(
        `/api/protesis/pacientes/${pacienteAEditar.id}/bloqueo`,
        {
            headers: { 'X-Edicion-Token': tokenEdicion },
            timeout: 10000
        }
    ).catch(() => {
        // Si falla la conexión, el bloqueo vencerá automáticamente.
    });
}

                onNavigate('detalle-paciente', updatedPatient);
            } else {
                const rutaPacientes = '/api/protesis/pacientes';

let resp;

if (pacienteFotosId) {
    // Reintenta sobre el mismo paciente si falló alguna foto.
    resp = { data: { id_paciente: pacienteFotosId } };
} else {
    resp = await axios.post(rutaPacientes, formData);
    setPacienteFotosId(resp.data.id_paciente);
}

if (pacienteFotosId || fotosProcedimiento.length > 0) {
    const id = resp.data.id_paciente;
    const rutaBloqueo = `/api/protesis/pacientes/${id}/bloqueo`;

    const permiso = await axios.post(rutaBloqueo, {});
    const token = permiso.data.token;

    const intervalo = setInterval(() => {
        axios.post(
            `${rutaBloqueo}/renovar`,
            {},
            {
                headers: { 'X-Edicion-Token': token },
                timeout: 10000
            }
        ).catch(() => {});
    }, 20000);

    try {
        // Guarda también los textos actuales si estamos reintentando.
        await axios.put(
            `${rutaPacientes}/${id}`,
            formData,
            { headers: { 'X-Edicion-Token': token } }
        );

        for (const foto of fotosProcedimiento) {
            await axios.post(
                `${rutaPacientes}/${id}/fotos`,
                {
                    categoria: 'procedimiento',
                    imagen: foto.imagen,
                    descripcion: foto.descripcion
                },
                {
                    headers: { 'X-Edicion-Token': token },
                    timeout: 30000
                }
            );

            setFotosProcedimiento(prev =>
                prev.filter(item => item.id !== foto.id)
            );
        }
    } finally {
        clearInterval(intervalo);

        await axios.delete(rutaBloqueo, {
            headers: { 'X-Edicion-Token': token },
            timeout: 10000
        }).catch(() => {});
    }
}
                const nuevoPaciente = resp.data?.paciente || {
                    id: resp.data.id_paciente,
                    nombre_completo: formData.nombre_completo,
                    edad: formData.edad,
                    genero: formData.genero,
                    telefono: formData.telefono,
                    contacto_emergencia: formData.contacto_emergencia,
                    municipio: formData.municipio,
                    no_expediente_externo: formData.no_expediente_externo,
                    nombre_tutor: formData.nombre_tutor,
                    tipo_protesis: formData.tipo_protesis,
                    subtipo_protesis: formData.subtipo_protesis,
                    lado_afectado: formData.lado_afectado,
                    tiempo_amputacion: formData.tiempo_amputacion,
                    nivel_socioeconomico: formData.nivel_socioeconomico,
                    fecha_registro: new Date().toISOString(),
                };
                try {
                    await generarComprobantePaciente(nuevoPaciente);
                } catch (pdfErr) {
                    console.warn('El comprobante no pudo generarse:', pdfErr);
                }
                await Swal.fire({
                    icon: 'success',
                    title: t('evaluation.swal.registered_title'),
                    text: t('evaluation.success_new'),
                    confirmButtonColor: '#3085d6'
                });
                onNavigate('dashboard');
            }
        } catch (err) {
            console.error('Error guardando:', err);
            const detail = err.response?.data?.details || err.response?.data?.error || err.message;
            Swal.fire({
                icon: 'error',
                title: t('common.error'),
                text: detail,
                confirmButtonColor: '#d33'
            });
            setError(`${t('common.error_prefix')} ${detail}`);
        } finally {
            setIsSubmitting(false);
        }
    };

    // UI Helpers
    const inputFocusStyles = "focus:outline-none focus:ring-4 focus:ring-teal-500/10 focus:border-teal-500 transition-all duration-300";

    return (
        <div className={`font-sans relative pb-28 ${isModal ? 'bg-transparent' : 'min-h-screen bg-[#F8FAFC]'}`}>
            <div className={`max-w-5xl mx-auto ${isModal ? 'p-5 pt-6' : 'p-6 lg:p-10'}`}>
                
                {/* Cabecera y Back Button */}
                {!isModal && (
                    <button
                        onClick={() => onNavigate(pacienteAEditar ? 'detalle-paciente' : 'dashboard')}
                        className="flex items-center gap-2 text-sm text-slate-500 hover:text-teal-600
                                   mb-8 font-semibold transition bg-white border border-slate-200 hover:border-teal-200
                                   px-4 py-2.5 rounded-full shadow-sm"
                    >
                        <ArrowLeft size={16} /> {t('evaluation.back')}
                    </button>
                )}

                <div className="mb-8">
                    <h1 className="text-3xl font-extrabold text-slate-800 tracking-tight flex items-center gap-3">
                        {pacienteAEditar ? t('evaluation.title_edit_record') : t('evaluation.title_new_record')}
                        {pacienteAEditar && <span className="px-3 py-1 bg-teal-100 text-teal-700 text-xs rounded-full border border-teal-200">{t('evaluation.id_badge', { id: String(pacienteAEditar.id).padStart(4,'0') })}</span>}
                    </h1>
                    <p className="text-slate-500 mt-2 text-sm font-medium">
                        {pacienteAEditar
                            ? `${t('evaluation.subtitle_edit_prefix')} ${pacienteAEditar.nombre_completo}`
                            : t('evaluation.subtitle_new_wizard')}
                    </p>
                </div>

                {/* Progress Wizard Bar */}
                <div className="bg-white p-4 rounded-3xl border border-slate-200 shadow-sm mb-8">
                    <div className="flex items-center justify-between relative">
                        <div className="absolute left-0 top-1/2 -translate-y-1/2 w-full h-1 bg-slate-100 rounded-full z-0"></div>
                        <div className="absolute left-0 top-1/2 -translate-y-1/2 h-1 bg-gradient-to-r from-teal-400 to-teal-500 rounded-full z-0 transition-all duration-500 ease-out" 
                             style={{ width: `${((currentStep - 1) / (steps.length - 1)) * 100}%` }}></div>
                        
                        {steps.map((step) => {
                            const Icon = step.icon;
                            const isActive = currentStep === step.id;
                            const isPast = currentStep > step.id;
                            return (
                                <div key={step.id} className="relative z-10 flex flex-col items-center gap-2 cursor-pointer group" onClick={() => { if(isPast) setCurrentStep(step.id) }}>
                                    <div className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-all duration-300 shadow-sm
                                        ${isActive ? 'bg-teal-500 text-white shadow-teal-500/30 scale-110' : 
                                          isPast ? 'bg-white text-teal-500 border-2 border-teal-500' : 'bg-white border-2 border-slate-100 text-slate-300'}`}>
                                        {isPast ? <CheckCircle size={20} /> : <Icon size={isActive ? 22 : 20} />}
                                    </div>
                                    <div className="hidden md:flex flex-col items-center">
                                        <span className={`text-xs font-bold ${isActive ? 'text-teal-600' : isPast ? 'text-slate-700' : 'text-slate-400'}`}>{step.title}</span>
                                        <span className={`text-[9px] uppercase tracking-wider ${isActive ? 'text-teal-400' : 'text-slate-300'}`}>{step.desc}</span>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>

                {error && (
                    <div className="mb-6 p-4 bg-red-50/80 text-red-600 rounded-2xl border border-red-200 text-sm flex items-center gap-3 backdrop-blur-sm shadow-sm animate-pulse">
                        <ShieldCheck size={20} />
                        <span className="font-medium">{error}</span>
                    </div>
                )}

                {/* Contenedor del Formulario Activo */}
                <form onSubmit={handleSubmit} className="relative">
                    
                    {pacienteAEditar &&
    (currentStep === 1 || currentStep === 4) && (
        <FotosPaciente
            key={`${pacienteAEditar.id}-${currentStep}`}
            pacienteId={pacienteAEditar.id}
            tokenEdicion={tokenEdicion}
            categoria={currentStep === 1 ? 'perfil' : 'procedimiento'}
        />
    )}

{!pacienteAEditar && currentStep === 4 && (
    <section className="my-5 rounded-2xl border border-teal-200 bg-white p-5">
        <h3 className="text-lg font-bold text-slate-800">
            Fotos del procedimiento
        </h3>

        <p className="my-3 text-sm text-slate-600">
            Toma las fotos durante las medidas. Se enviarán al finalizar
            el registro. Máximo 20 fotos de hasta 5 MB cada una.
        </p>

        <label className="inline-block rounded-xl bg-teal-600 px-4 py-3 text-white">
            {leyendoFoto ? 'Preparando foto…' : 'Tomar foto'}
            <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                capture="environment"
                disabled={leyendoFoto || isSubmitting}
                onChange={prepararFoto}
                className="sr-only"
            />
        </label>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {fotosProcedimiento.map(foto => (
                <div key={foto.id} className="rounded-xl border p-3">
                    <img
                        src={foto.imagen}
                        alt="Foto pendiente del procedimiento"
                        className="h-48 w-full rounded-lg object-contain"
                    />

                    <textarea
                        placeholder="Descripción opcional"
                        value={foto.descripcion}
                        maxLength={500}
                        disabled={isSubmitting}
                        onChange={evento => {
                            const descripcion = evento.target.value;
                            setFotosProcedimiento(prev => prev.map(item =>
                                item.id === foto.id
                                    ? { ...item, descripcion }
                                    : item
                            ));
                        }}
                        className="mt-2 w-full rounded-lg border p-2"
                    />

                    <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => setFotosProcedimiento(prev =>
                            prev.filter(item => item.id !== foto.id)
                        )}
                        className="mt-2 text-red-700 underline"
                    >
                        Quitar foto
                    </button>
                </div>
            ))}
        </div>
    </section>
)}
                    {/* PASO 1: Datos Personales */}
                    <div className={`transition-all duration-500 ${currentStep === 1 ? 'block opacity-100 translate-y-0' : 'hidden opacity-0 translate-y-4'}`}>
                        <div className="bg-white p-8 rounded-[2rem] border border-slate-100 shadow-md shadow-slate-200/40 space-y-8">
                            <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2 border-b border-slate-100 pb-4">
                                <User size={20} className="text-teal-500" /> {t('evaluation.section.basic_info')}
                            </h2>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                <div className="md:col-span-2">
                                    <label className="block text-[10px] font-bold text-slate-400 mb-2 uppercase tracking-widest">{t('evaluation.full_name')} *</label>
                                    <input required type="text" name="nombre_completo" value={formData.nombre_completo} onChange={handleInputChange} placeholder={t('evaluation.full_name_placeholder')} className={`w-full bg-[#F8FAFC] border border-slate-200 rounded-2xl p-4 text-sm text-slate-700 ${inputFocusStyles}`} />
                                </div>
                                <div>
                                    <label className="block text-[10px] font-bold text-slate-400 mb-2 uppercase tracking-widest">{t('evaluation.age')} *</label>
                                    <input required type="number" name="edad" value={formData.edad} onChange={handleInputChange} placeholder="34" className={`w-full bg-[#F8FAFC] border border-slate-200 rounded-2xl p-4 text-sm text-slate-700 ${inputFocusStyles}`} />
                                </div>
                                <div className="md:col-span-3">
                                    <label className="block text-[10px] font-bold text-slate-400 mb-2 uppercase tracking-widest">{t('evaluation.gender')} *</label>
                                    <div className="flex gap-4">
                                        {['Femenino', 'Masculino'].map(g => {
                                            const active = formData.genero === g;
                                            return (
                                                <button key={g} type="button" onClick={() => setFormData(prev => ({ ...prev, genero: g }))}
                                                    className={`flex-1 py-4 rounded-2xl border text-sm font-bold transition-all duration-300
                                                        ${active ? 'bg-teal-500 text-white border-teal-500 shadow-lg shadow-teal-500/20' : 'bg-[#F8FAFC] border-slate-200 text-slate-500 hover:border-teal-300 hover:bg-teal-50'}`}
                                                >
                                                    {g === 'Femenino' ? t('evaluation.gender_f') : t('evaluation.gender_m')}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            </div>

                            <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2 border-b border-slate-100 pb-4 pt-4">
                                <Phone size={20} className="text-teal-500" /> {t('evaluation.contact_section_optional')}
                            </h2>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div className="relative">
                                    <label className="block text-[10px] font-bold text-slate-400 mb-2 uppercase tracking-widest">{t('evaluation.phone')}</label>
                                    <div className="relative">
                                        <Phone size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                                        <input
    type="tel"
    inputMode="numeric"
    autoComplete="tel"
    name="telefono"
    value={telefonoActivo === 'telefono'
        ? String(formData.telefono ?? '').replace(/[()\s-]/g, '')
        : formatearTelefono(formData.telefono)}
    onFocus={() => setTelefonoActivo('telefono')}
    onBlur={() => setTelefonoActivo(null)}
    onChange={handleTelefonoChange}
    placeholder="(000) 000-0000"
    className={`w-full bg-[#F8FAFC] border border-slate-200 rounded-2xl pl-11 pr-4 py-4 text-sm text-slate-700 ${inputFocusStyles}`}
/>
                                    </div>
                                </div>
                                <div className="relative">
                                    <label className="block text-[10px] font-bold text-slate-400 mb-2 uppercase tracking-widest">{t('evaluation.municipality_city')}</label>
                                    <div className="relative">
                                        <MapPin size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                                        <input type="text" name="municipio" value={formData.municipio} onChange={handleInputChange} placeholder={t('evaluation.municipality_placeholder')} className={`w-full bg-[#F8FAFC] border border-slate-200 rounded-2xl pl-11 pr-4 py-4 text-sm text-slate-700 ${inputFocusStyles}`} />
                                    </div>
                                </div>
                                <fieldset className="min-w-0 md:col-span-2">
    <legend className="mb-3 text-xs font-bold text-slate-500">
        <UserCheck size={14} className="mr-2 inline" />
        {t('evaluation.emergency_contact')}
    </legend>

    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <label className="block">
            <span className="mb-2 block text-xs font-bold text-slate-400">
                {t('evaluation.full_name')}
            </span>
            <input
                type="text"
                name="contacto_emergencia_nombre"
                autoComplete="off"
                value={contactoEmergencia.nombre}
                onChange={e => cambiarContactoEmergencia('nombre', e.target.value)}
                className={`w-full bg-[#F8FAFC] border border-slate-200 rounded-2xl p-4 text-sm text-slate-700 ${inputFocusStyles}`}
            />
        </label>

        <label className="block">
            <span className="mb-2 block text-xs font-bold text-slate-400">
                {t('evaluation.phone')}
            </span>
            <input
                type="tel"
                inputMode="numeric"
                name="contacto_emergencia_telefono"
                autoComplete="off"
                value={telefonoActivo === 'emergencia'
                    ? contactoEmergencia.telefono.replace(/[()\s.-]/g, '')
                    : formatearTelefono(contactoEmergencia.telefono)}
                onFocus={() => setTelefonoActivo('emergencia')}
                onBlur={() => setTelefonoActivo(null)}
                onChange={e => cambiarContactoEmergencia('telefono', e.target.value)}
                placeholder="(000) 000-0000"
                className={`w-full bg-[#F8FAFC] border border-slate-200 rounded-2xl p-4 text-sm text-slate-700 ${inputFocusStyles}`}
            />
        </label>
    </div>
</fieldset>
                            </div>

                            <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2 border-b border-slate-100 pb-4 pt-4">
                                <Hash size={20} className="text-teal-500" /> {t('evaluation.additional_data')}
                            </h2>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div className="relative">
                                    <label className="block text-[10px] font-bold text-slate-400 mb-2 uppercase tracking-widest">{t('evaluation.external_record')}</label>
                                    <input type="text" name="no_expediente_externo" value={formData.no_expediente_externo} onChange={handleInputChange} placeholder={t('evaluation.external_record_placeholder')} className={`w-full bg-[#F8FAFC] border border-slate-200 rounded-2xl p-4 text-sm text-slate-700 ${inputFocusStyles}`} />
                                </div>
                                <div className="relative">
                                    <label className="block text-[10px] font-bold text-slate-400 mb-2 uppercase tracking-widest">{t('evaluation.tutor_if_minor')}</label>
                                    <input type="text" name="nombre_tutor" value={formData.nombre_tutor} onChange={handleInputChange} placeholder={t('evaluation.tutor_name_placeholder')} className={`w-full bg-[#F8FAFC] border border-slate-200 rounded-2xl p-4 text-sm text-slate-700 ${inputFocusStyles}`} />
                                </div>
                                
                                <div className="md:col-span-2 mt-4 pt-4 border-t border-slate-100/60">
                                    <button
                                        type="button"
                                        onClick={() => setShowSocioeconomic(!showSocioeconomic)}
                                        className="flex items-center gap-2 text-xs font-bold text-slate-400 hover:text-teal-600 transition-colors uppercase tracking-wider focus:outline-none"
                                    >
                                        <ChevronRight size={14} className={`transform transition-transform duration-300 ${showSocioeconomic ? 'rotate-90 text-teal-500' : 'text-slate-400'}`} />
                                        {t('details.conclude.socioeconomic')} <span className="text-[10px] lowercase font-semibold text-slate-400">({t('evaluation.contact_optional').toLowerCase()})</span>
                                    </button>
                                    
                                    <div className={`transition-all duration-500 ease-in-out overflow-hidden ${showSocioeconomic ? 'max-h-[300px] opacity-100 mt-4' : 'max-h-0 opacity-0'}`}>
                                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-slate-50/50 p-4 rounded-2xl border border-slate-100">
                                            {['Bajo', 'Medio', 'Alto', 'Otro'].map(lvl => {
                                                const active = formData.nivel_socioeconomico === lvl || 
                                                    (lvl === 'Otro' && formData.nivel_socioeconomico && !['Bajo', 'Medio', 'Alto'].includes(formData.nivel_socioeconomico));
                                                return (
                                                    <button 
                                                        type="button" 
                                                        key={lvl}
                                                        onClick={() => setFormData(prev => ({ ...prev, nivel_socioeconomico: lvl === 'Otro' ? ' ' : lvl }))}
                                                        className={`p-3 rounded-xl border text-sm font-bold transition-all duration-300
                                                            ${active 
                                                                ? 'bg-teal-500 text-white border-teal-500 shadow-md shadow-teal-500/10' 
                                                                : 'bg-white border-slate-200 text-slate-500 hover:border-teal-200 hover:bg-teal-50/30'}`}
                                                    >
                                                        {t(`details.conclude.lvl_${lvl.toLowerCase()}`, lvl)}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                        {formData.nivel_socioeconomico && !['Bajo', 'Medio', 'Alto', ''].includes(formData.nivel_socioeconomico) && (
                                            <div className="mt-3 animate-fadeIn">
                                                <input 
                                                    required 
                                                    type="text" 
                                                    name="nivel_socioeconomico" 
                                                    value={formData.nivel_socioeconomico === ' ' ? '' : formData.nivel_socioeconomico} 
                                                    onChange={handleInputChange} 
                                                    placeholder={t('details.conclude.other_placeholder', 'Especificar...')} 
                                                    className={`w-full bg-white border border-slate-200 rounded-xl p-3 text-sm font-bold focus:border-teal-500 outline-none ${inputFocusStyles}`} 
                                                />
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* PASO 2: Antecedentes */}
                    <div className={`transition-all duration-500 ${currentStep === 2 ? 'block opacity-100 translate-y-0' : 'hidden opacity-0 translate-y-4'}`}>
                        <div className="mb-6 space-y-6">
<CamposEvaluacion grupo="amputacion" value={evaluacionRapida} onChange={cambiarEvaluacion} />
<CamposEvaluacion grupo="movilidad" value={evaluacionRapida} onChange={cambiarEvaluacion} />
<CamposEvaluacion grupo="estilo" value={evaluacionRapida} onChange={cambiarEvaluacion} />
</div>
                        <div className="bg-white p-8 rounded-[2rem] border border-slate-100 shadow-md shadow-slate-200/40">
                            <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2 mb-6">
                                <Activity size={20} className="text-rose-500" /> {t('evaluation.comorbidities_title')}
                            </h2>
                            <p className="text-sm text-slate-500 mb-8">{t('evaluation.comorbidities_help')}</p>
                            
                            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                                {comorbidityOptions.map(({ value: cond, key }) => {
                                    const isSelected = comorbilidadesList.includes(cond);
                                    return (
                                        <label key={cond} className={`
                                            cursor-pointer select-none rounded-2xl p-4 border-2 transition-all duration-300 flex items-center gap-3
                                            ${isSelected 
                                                ? (cond === 'Ninguna' ? 'bg-emerald-50 border-emerald-500 text-emerald-700 shadow-sm' : 'bg-rose-50 border-rose-500 text-rose-700 shadow-sm')
                                                : 'bg-[#F8FAFC] border-slate-100 text-slate-600 hover:border-slate-300'}
                                        `}>
                                            <input
                                                type="checkbox" className="hidden"
                                                checked={isSelected}
                                                onChange={(e) => {
                                                    if (e.target.checked) {
                                                        if (cond === 'Ninguna') {
                                                            setComorbilidadesList(['Ninguna']);
                                                            setOtraComorbilidad('');
                                                        } else {
                                                            setComorbilidadesList([...comorbilidadesList.filter(c => c !== 'Ninguna'), cond]);
                                                        }
                                                    } else {
                                                        setComorbilidadesList(comorbilidadesList.filter(c => c !== cond));
                                                        if (cond === 'Otra') setOtraComorbilidad('');
                                                    }
                                                }}
                                            />
                                            <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors
                                                ${isSelected 
                                                    ? (cond === 'Ninguna' ? 'border-emerald-500 bg-emerald-500' : 'border-rose-500 bg-rose-500') 
                                                    : 'border-slate-300 bg-white'}`}>
                                                {isSelected && <CheckCircle size={12} className="text-white" />}
                                            </div>
                                            <span className="text-sm font-bold">{t(`evaluation.comorbidities.${key}`)}</span>
                                        </label>
                                    )
                                })}
                            </div>

                            {comorbilidadesList.includes('Otra') && (
                                <div className="mt-8 pt-8 border-t border-slate-100 animate-fadeIn">
                                    <label className="block text-[10px] font-bold text-slate-400 mb-2 uppercase tracking-widest">{t('evaluation.comorbidities.other_specify')}</label>
                                    <input type="text" value={otraComorbilidad} onChange={(e) => setOtraComorbilidad(e.target.value)}
                                        placeholder={t('evaluation.comorbidities.other_placeholder')} 
                                        className={`w-full bg-[#F8FAFC] border border-slate-200 rounded-2xl p-4 text-sm text-slate-700 ${inputFocusStyles}`} 
                                    />
                                </div>
                            )}
        

                        </div>
                    </div>

                    {/* PASO 3: Clínica y Maniquí */}
                    <div className={`transition-all duration-500 ${currentStep === 3 ? 'block opacity-100 translate-y-0' : 'hidden opacity-0 translate-y-4'}`}>
                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                            
                            {/* Panel Izquierdo: Maniquí */}
                            <div className="lg:col-span-5 flex flex-col h-[700px]">
                                <div className="bg-[#1e293b] rounded-[2rem] p-6 shadow-xl flex-1 flex flex-col relative overflow-hidden border border-slate-700">
                                    <div className="absolute inset-0 opacity-10" style={{ backgroundImage: 'radial-gradient(#475569 1px, transparent 1px)', backgroundSize: '20px 20px' }}></div>
                                    <div className="relative z-10 flex justify-between items-center mb-4">
                                        <h3 className="text-teal-400 font-bold uppercase tracking-widest text-xs flex items-center gap-2">
                                            <Crosshair size={14} /> {t('evaluation.scanner_title')}
                                        </h3>
                                        {formData.lado_afectado && (
                                            <span className="bg-teal-500/20 text-teal-300 border border-teal-500/30 px-3 py-1 rounded-full text-[10px] font-bold tracking-widest uppercase animate-pulse">
                                                {t('evaluation.side_label')} {formData.lado_afectado}
                                            </span>
                                        )}
                                    </div>
                                    <div className="flex-1 bg-white/5 rounded-2xl border border-white/10 backdrop-blur-sm p-4 relative">
                                        <ManiquiVector
                                            onDraw={(path) => setFormData(prev => ({ ...prev, trazo_maniqui: path }))}
                                            onSideDetected={(side) => setFormData(prev => ({ ...prev, lado_afectado: side }))}
                                            initialPath={formData.trazo_maniqui}
                                            tipoProtesis={formData.tipo_protesis}
                                            subtipoProtesis={formData.subtipo_protesis}
                                            ladoAfectado={formData.lado_afectado}
                                            onChange={(updates) => setFormData(prev => ({ ...prev, ...updates }))}
                                        />
                                    </div>
                                    <p className="text-slate-400 text-[10px] text-center mt-4 uppercase tracking-widest z-10">{t('evaluation.draw_on_figure_hint')}</p>
                                </div>
                            </div>

                            {/* Panel Derecho: Campos Clínicos */}
                            <div className="lg:col-span-7 space-y-6">
                                <div className="bg-white p-8 rounded-[2rem] border border-slate-100 shadow-md shadow-slate-200/40 space-y-6">
                                    
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                        <div>
                                            <label className="block text-[10px] font-bold text-slate-400 mb-2 uppercase tracking-widest">{t('evaluation.prosthesis_type')} *</label>
                                            <select required name="tipo_protesis" value={formData.tipo_protesis} 
                                                onChange={(e) => { 
                                                    handleInputChange(e); 
                                                    setFormData(prev => ({ ...prev, subtipo_protesis: '' })); 
                                                }} 
                                                className={`w-full bg-[#F8FAFC] border border-slate-200 rounded-2xl p-4 text-sm text-slate-700 cursor-pointer appearance-none ${inputFocusStyles}`}>
                                                <option value="">{t('evaluation.select_type')}</option>
                                                <option value="Externa">{t('evaluation.external')}</option>
                                                <option value="Interna">{t('evaluation.internal')}</option>
                                            </select>
                                        </div>

                                        {formData.tipo_protesis && (
                                            <div>
                                                <label className="block text-[10px] font-bold text-teal-600 mb-2 uppercase tracking-widest">{t('evaluation.subtype_label')}</label>
                                              <select
    required
    name="subtipo_protesis"
    value={
        (formData.tipo_protesis === 'Interna' &&
            ['Cadera', 'Rodilla'].includes(formData.subtipo_protesis)) ||
        (formData.tipo_protesis === 'Externa' &&
            formData.subtipo_protesis === 'Pierna Transfemoral') ||
        formData.subtipo_protesis === ''
            ? formData.subtipo_protesis
            : 'Otra'
    }
    onChange={e => setFormData(prev => ({
        ...prev,
        subtipo_protesis: e.target.value === 'Otra' ? ' ' : e.target.value
    }))}
    className={`w-full bg-[#F8FAFC] border border-slate-200 rounded-2xl p-4 text-sm text-slate-700 cursor-pointer appearance-none ${inputFocusStyles}`}
>
    <option value="" disabled hidden>
        {t('evaluation.select_subtype')}
    </option>

    {formData.tipo_protesis === 'Interna' && (<>
        <option value="Cadera">
            {nombreSubtipoSeleccionado('Cadera', 'evaluation.subtypes.hip')}
        </option>
        <option value="Rodilla">
            {nombreSubtipoSeleccionado('Rodilla', 'evaluation.subtypes.knee')}
        </option>
    </>)}

    {formData.tipo_protesis === 'Externa' && (
        <option value="Pierna Transfemoral">
            {nombreSubtipoSeleccionado('Pierna Transfemoral', 'evaluation.subtypes.transfemoral_leg')}
        </option>
    )}

    <option value="Otra">
        {t('evaluation.subtype_other')}
    </option>
</select>

{formData.lado_afectado === 'Bilateral' &&
    ['Cadera', 'Rodilla', 'Pierna Transfemoral'].includes(formData.subtipo_protesis) && (
        <input
            type="text"
            readOnly
            value={nombreSubtipoSeleccionado(formData.subtipo_protesis, '', 'Derecho')}
            aria-label={nombreSubtipoSeleccionado(formData.subtipo_protesis, '', 'Derecho')}
            className="mt-3 w-full bg-[#F8FAFC] border border-slate-200 rounded-2xl p-4 text-sm text-slate-700"
        />
    )}
                                                {formData.subtipo_protesis !== '' && !((formData.tipo_protesis === 'Interna' && ['Cadera','Rodilla'].includes(formData.subtipo_protesis)) || (formData.tipo_protesis === 'Externa' && ['Pierna Transfemoral'].includes(formData.subtipo_protesis))) && (
                                                    <input required type="text" name="subtipo_protesis" autoFocus value={formData.subtipo_protesis === ' ' ? '' : formData.subtipo_protesis} onChange={handleInputChange} placeholder={t('evaluation.subtype_other_placeholder')} className={`w-full mt-3 bg-white border border-teal-200 rounded-2xl p-4 text-sm text-slate-700 ${inputFocusStyles}`} />
                                                )}
                                            </div>
                                        )}
                                    </div>

                                    <div className="grid grid-cols-1 gap-6">
                                        <div>
                                            <label className="block text-[10px] font-bold text-slate-400 mb-2 uppercase tracking-widest flex items-center gap-1.5"><Clock size={12}/> {t('evaluation.amputation_time')}</label>
                                            <input type="text" name="tiempo_amputacion" placeholder={t('evaluation.amputation_time_placeholder')} value={formData.tiempo_amputacion} onChange={handleInputChange} className={`w-full bg-[#F8FAFC] border border-slate-200 rounded-2xl p-4 text-sm text-slate-700 ${inputFocusStyles}`} />
                                        </div>
                                    </div>

                                    <CamposEvaluacion grupo="diagnostico" value={evaluacionRapida} onChange={cambiarEvaluacion} />

                                   <CamposEvaluacion grupo="zona" value={evaluacionRapida} onChange={cambiarEvaluacion} />

                                </div>
                            </div>

                        </div>
                    </div>

                    {/* PASO 4: Medidas y Finalizar */}
                    <div className={`transition-all duration-500 ${currentStep === 4 ? 'block opacity-100 translate-y-0' : 'hidden opacity-0 translate-y-4'}`}>
                        <div className="bg-white p-8 rounded-[2rem] border border-slate-100 shadow-md shadow-slate-200/40">
                            <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2 mb-6 border-b border-slate-100 pb-4">
                                <Ruler size={20} className="text-blue-500" /> {t('evaluation.anatomical_measures_title')}
                            </h2>
                            <p className="text-sm text-slate-500 mb-6">{t('evaluation.measures_full_help')}</p>
                            
                           <div className="space-y-6"><CamposEvaluacion grupo="medidas" value={evaluacionRapida} onChange={cambiarEvaluacion} /><CamposEvaluacion grupo="componentes" value={evaluacionRapida} onChange={cambiarEvaluacion} /></div>
                        </div>
                    </div>

                </form>

                {/* Floating Navigation Bar */}
                <div className="fixed bottom-0 left-0 w-full bg-white/80 backdrop-blur-md border-t border-slate-200 p-4 z-50 flex justify-center shadow-[0_-10px_40px_rgba(0,0,0,0.05)]">
                    <div className="max-w-5xl w-full flex justify-between items-center px-4 lg:px-10">
                        <button 
                            type="button" 
                            onClick={prevStep} 
                            disabled={currentStep === 1 || isSubmitting}
                            className={`flex items-center gap-2 px-6 py-3 rounded-full font-bold text-sm transition-all duration-300
                                ${currentStep === 1 ? 'opacity-0 pointer-events-none' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:scale-105'}`}
                        >
                            <ChevronLeft size={16} /> {t('evaluation.nav.previous')}
                        </button>
                        
                        {currentStep < steps.length ? (
                            <button 
                                type="button" 
                                onClick={nextStep}
                                className="flex items-center gap-2 px-8 py-3 rounded-full font-bold text-sm bg-slate-800 text-white hover:bg-slate-900 hover:scale-105 hover:shadow-lg hover:shadow-slate-800/20 transition-all duration-300"
                            >
                                {t('evaluation.nav.next')} <ChevronRight size={16} />
                            </button>
                        ) : (
                            <button 
                                type="button" 
                                onClick={handleSubmit}
                                disabled={isSubmitting}
                                className="flex items-center gap-2 px-8 py-3 rounded-full font-bold text-sm bg-gradient-to-r from-teal-500 to-emerald-500 text-white hover:scale-105 hover:shadow-lg hover:shadow-teal-500/30 transition-all duration-300 disabled:opacity-70"
                            >
                                {isSubmitting ? <span className="animate-pulse flex items-center gap-2">{t('evaluation.saving')}</span> : <><Save size={16} /> {pacienteAEditar ? t('evaluation.save_edit') : t('evaluation.save_new_register')}</>}
                            </button>
                        )}
                    </div>
                </div>

            </div>
        </div>
    );
};

export default NuevaEvaluacion;
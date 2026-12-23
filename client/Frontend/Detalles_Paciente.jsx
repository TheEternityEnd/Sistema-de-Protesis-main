import React, { useState } from 'react';
import { Trash2, User, Activity, Stethoscope, MessageSquare, Clock, Edit3, Scale, CheckCircle, Package, Calendar, Download, Loader2, ClipboardList, FilePlus, ChevronLeft, MapPin, Hash, UserCheck, Phone, Ruler, Plus } from 'lucide-react';
import axios from 'axios';
import ManiquiVector from './ManiquiVector';
import ConcluirPacienteModal from './ConcluirPacienteModal';
import PrepararOrdenModal from './PrepararOrdenModal';
import AprobarFabricacionModal from './AprobarFabricacionModal';
import { generarExpedientePDF } from './ExpedientePDF';
import { generarOrdenTrabajoPDF } from './OrdenTrabajoPDF';
import { generarComprobantePaciente } from './ComprobantePacientePDF';
import { generarHojaEvolucionPDF } from './HojaEvolucionPDF';
import { useTranslation } from 'react-i18next';
import Swal from 'sweetalert2';
import { translateGender, translateProsthesisType, translateSide, translateStatus } from '../src/utils/i18nHelpers';
import HistorialModificaciones from './HistorialModificaciones';
import FotosPaciente from './FotosPaciente';
import EdicionProtegida from './EdicionProtegida';
import CamposEvaluacion from './CamposEvaluacion';
import { crearVacio, validarDatos, resumirGrupo, crearDatosPaciente, resumenCompleto } from './evaluacion-opciones';

const DetallePaciente = ({ paciente, onNavigate, forceRefresh }) => {
    const { t, i18n } = useTranslation();
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isPrepararOrdenOpen, setIsPrepararOrdenOpen] = useState(false);
    const [isEditTallerOpen, setIsEditTallerOpen] = useState(false);
    const [isAprobarOpen, setIsAprobarOpen] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isGeneratingPDF,        setIsGeneratingPDF]        = useState(false);
    const [isGeneratingOrden,      setIsGeneratingOrden]      = useState(false);
    const [isGeneratingEvolucion,  setIsGeneratingEvolucion]  = useState(false);
    const [isGeneratingComprobante,setIsGeneratingComprobante]= useState(false);
    const [pacienteLocal, setPacienteLocal] = useState(paciente);
    const [isEvolucionModalOpen, setIsEvolucionModalOpen] = useState(false);
    const [accionEliminar, setAccionEliminar] = useState(null);
    const [seguimientoRapido, setSeguimientoRapido] = useState(() => crearVacio(['seguimiento']));
    const [activeTab, setActiveTab] = useState(paciente?.estado === 'Entregado' ? 'conclusion' : 'technical');
    const [newEvolucion, setNewEvolucion] = useState({
        fecha: new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().split('T')[0],
        notes: '',
        notas: '',
        signature: '',
        firma: ''
    });

    React.useEffect(() => {
        setPacienteLocal(paciente);
        setActiveTab(paciente?.estado === 'Entregado' ? 'conclusion' : 'technical');
    }, [paciente]);

    if (!paciente) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-slate-50">
                <div className="text-center bg-white p-12 rounded-[3rem] shadow-md border border-slate-100">
                    <h2 className="text-2xl font-bold text-slate-800 mb-6">{t('details.not_found')}</h2>
                    <button onClick={() => onNavigate('dashboard')} className="text-white bg-teal-500 hover:bg-teal-600 px-6 py-3 rounded-2xl font-bold transition-all shadow-md">{t('details.back_panel')}</button>
                </div>
            </div>
        );
    }
 
    const textoAccion = (es, en) => i18n.resolvedLanguage?.startsWith('en') ? en : es;

    const idiomaEvaluacion = i18n.resolvedLanguage?.startsWith('en')
    ? 1
    : 0;

const datosResumenVisible =
    pacienteLocal.evaluacion_estructurada?.version === 1
        ? crearDatosPaciente(pacienteLocal)
        : null;

const resumenEvaluacionVisible = (
    datosResumenVisible
        ? resumenCompleto(datosResumenVisible, idiomaEvaluacion)
        : ''
) || pacienteLocal.evaluacion_resumen || '';

const diagnosticoVisible = (
    datosResumenVisible
        ? resumirGrupo(
            datosResumenVisible,
            'diagnostico',
            idiomaEvaluacion
        )
        : ''
) || pacienteLocal.diagnostico || '';

const zonaVisible = (
    datosResumenVisible
        ? resumirGrupo(
            datosResumenVisible,
            'zona',
            idiomaEvaluacion
        )
        : ''
) || pacienteLocal.zona_afectada_directa || '';

const medidasVisibles = (
    datosResumenVisible
        ? [
            resumirGrupo(
                datosResumenVisible,
                'medidas',
                idiomaEvaluacion
            ),
            resumirGrupo(
                datosResumenVisible,
                'componentes',
                idiomaEvaluacion
            )
        ].filter(Boolean).join('\n\n')
        : ''
) || pacienteLocal.medidas || '';

    const normalizarEstado = valor => String(valor || '').normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();

    const refrescarLista = () => {
        Promise.resolve().then(() => forceRefresh?.())
            .catch(error => console.error('Error al actualizar la lista:', error));
    };

    const ejecutarAccionProtegida = async (metodo, sufijo, datos, edicion) => {
        const id = edicion?.paciente?.id || pacienteLocal.id;
        if (!edicion?.tokenEdicion) {
            throw new Error('Cierra la ventana y vuelve a abrirla para obtener permiso.');
        }

        const respuesta = await axios.request({
            method: metodo,
            url: '/api/protesis/pacientes/' + id + sufijo,
            data: datos,
            headers: { 'X-Edicion-Token': edicion.tokenEdicion },
            timeout: 15000
        });

        await edicion?.liberarEdicion?.();
        return respuesta.data;
    };

    const confirmarEliminacion = async (edicion) => {
        if (isSubmitting || !accionEliminar) return;
        setIsSubmitting(true);

        try {
            if (accionEliminar.tipo === 'paciente') {
                await ejecutarAccionProtegida('delete', '', undefined, edicion);
                setAccionEliminar(null);
                refrescarLista();
                onNavigate('dashboard');
                Swal.fire({
                    icon: 'success',
                    title: t('details.swal.deleted_title'),
                    text: t('details.delete_success')
                });
            } else {
                const lista = edicion.paciente.evoluciones || [];
                const tieneId = Boolean(accionEliminar.registro?.id);
                const restantes = lista.filter((item, indice) => tieneId
                    ? item.id !== accionEliminar.registro.id
                    : indice !== accionEliminar.indice);

                const respuesta = tieneId
                    ? await ejecutarAccionProtegida(
                        'delete',
                        '/evoluciones/' + encodeURIComponent(accionEliminar.registro.id),
                        undefined,
                        edicion
                    )
                    : await ejecutarAccionProtegida(
                        'put', '/evoluciones', { evoluciones: restantes }, edicion
                    );

                setPacienteLocal(respuesta?.paciente || {
                    ...edicion.paciente, evoluciones: restantes
                });
                setAccionEliminar(null);
                refrescarLista();
                Swal.fire({
                    icon: 'success',
                    title: t('details.evolution.success_delete'),
                    timer: 1500,
                    showConfirmButton: false
                });
            }
        } catch (error) {
            Swal.fire({
                icon: 'error',
                title: t('common.oops'),
                text: error.response?.data?.error || error.message
            });
        } finally {
            setIsSubmitting(false);
        }
    };

 const handleDelete = () => {
        if (!isSubmitting) setAccionEliminar({ tipo: 'paciente' });
    };

    const showError = (err, title) => {
        console.error(title, err);
        Swal.fire({
            icon: 'error',
            title: title,
            text: t('common.try_again'),
            confirmButtonColor: '#d33'
        });
    };

    const handleDescargarExpediente = async (pacienteData) => {
        setIsGeneratingPDF(true);
        try {
            await generarExpedientePDF(pacienteData);
        } catch (err) {
            showError(err, t('details.errors.expediente_pdf'));
        } finally {
            setIsGeneratingPDF(false);
        }
    };

    const handleOrdenTrabajo = () => {
        setIsPrepararOrdenOpen(true);
    };
/////////////////////////////
const handleAprobarFabricacion = async (data, edicion) => {
        if (isSubmitting) return;
        setIsSubmitting(true);

        try {
            const respuesta = await ejecutarAccionProtegida('put', '/aprobar', {
                fecha_entrega_comprometida: data.fecha_entrega_comprometida,
                notas_taller: data.notas_taller ?? '',
                materiales_sugeridos: data.materiales_sugeridos ?? ''
            }, edicion);

            const actualizado = respuesta?.paciente || {
                ...edicion.paciente, ...data,
                estado: 'En Fabricacion',
                fecha_aprobacion: new Date().toISOString()
            };

            setPacienteLocal(actualizado);
            setIsAprobarOpen(false);
            refrescarLista();

            let pdfCorrecto = true;
            setIsGeneratingOrden(true);
            try {
                await generarOrdenTrabajoPDF(actualizado);
            } catch (errorPDF) {
                pdfCorrecto = false;
                console.error('Error al generar la orden:', errorPDF);
            } finally {
                setIsGeneratingOrden(false);
            }

            Swal.fire({
    icon: pdfCorrecto ? 'success' : 'warning',
    title: pdfCorrecto
        ? textoAccion(
            'Fabricaci\u00f3n aprobada',
            'Fabrication approved'
        )
        : textoAccion(
            'Aprobaci\u00f3n guardada',
            'Approval saved'
        ),
    text: pdfCorrecto
        ? textoAccion(
            'La fabricaci\u00f3n qued\u00f3 aprobada y se gener\u00f3 la orden.',
            'Fabrication was approved and the work order was generated.'
        )
        : textoAccion(
            'La aprobaci\u00f3n se guard\u00f3. Puedes volver a descargar la orden desde sus documentos.',
            'The approval was saved. You can download the work order again from Documents.'
        )
});

        } catch (error) {
            Swal.fire({
                icon: 'error',
                title: t('common.oops'),
                text: error.response?.data?.error || error.message
            });
        } finally {
            setIsSubmitting(false);
        }
    };

const actualizarTaller = async (cambios, edicion) => {
    if (!edicion?.tokenEdicion) {
        throw new Error(
            'Abre nuevamente el formulario para obtener el permiso de edición.'
        );
    }

    const actual = edicion?.paciente || pacienteLocal;

    const respuesta = await axios.put(
        `/api/protesis/pacientes/${actual.id}`,
        cambios,
        {
            headers: { 'X-Edicion-Token': edicion.tokenEdicion },
            timeout: 15000
        }
    );

    const actualizado = respuesta.data?.paciente || {
        ...actual,
        ...cambios
    };

    // Se solicita la liberación después de guardar.
    await edicion?.liberarEdicion?.();

    return actualizado;
};

const handleConfirmarOrden = async (data, edicion) => {
    if (isSubmitting) return;

    setIsSubmitting(true);

    try {
        const updatedPatient = await actualizarTaller({
            notas_taller: data.notas_taller ?? '',
            materiales_sugeridos: data.materiales_sugeridos ?? ''
        }, edicion);

        setPacienteLocal(updatedPatient);
        setIsPrepararOrdenOpen(false);

        if (forceRefresh) forceRefresh();

        let pdfCorrecto = true;
        setIsGeneratingOrden(true);

        try {
            await generarOrdenTrabajoPDF(updatedPatient);
        } catch (errorPDF) {
            pdfCorrecto = false;
            console.error('Error al descargar la orden:', errorPDF);
        } finally {
            setIsGeneratingOrden(false);
        }

        await Swal.fire({
            icon: pdfCorrecto ? 'success' : 'warning',
            title: pdfCorrecto ? 'Orden de Trabajo' : 'Datos guardados',
            text: pdfCorrecto
                ? 'Las especificaciones se guardaron y la orden se generó correctamente.'
                : 'Las especificaciones se guardaron, pero no se pudo generar el PDF. Puedes volver a generar la orden.',
            confirmButtonColor: '#3085d6'
        });
    } catch (error) {
        console.error('Error al guardar la orden de trabajo:', error);

        await Swal.fire({
            icon: 'error',
            title: t('common.error'),
            text: error.response?.data?.error
                || error.message
                || 'No se pudieron guardar las especificaciones.',
            confirmButtonColor: '#d33'
        });
    } finally {
        setIsSubmitting(false);
    }
};

    const handleHojaEvolucion = async () => {
        const result = await Swal.fire({
            title: t('details.evolution.print_modal_title'),
            text: t('details.evolution.print_modal_desc'),
            icon: 'question',
            showCancelButton: true,
            showDenyButton: true,
            confirmButtonColor: '#2B7A8C',
            denyButtonColor: '#4AADA0',
            cancelButtonColor: '#cbd5e1',
            confirmButtonText: t('details.evolution.print_dynamic'),
            denyButtonText: t('details.evolution.print_blank'),
            cancelButtonText: t('common.cancel')
        });

        if (result.isDismissed) return;

        setIsGeneratingEvolucion(true);
        try {
            const includeDigital = result.isConfirmed;
            await generarHojaEvolucionPDF(pacienteLocal, includeDigital);
        } catch (err) {
            showError(err, t('details.errors.evolution_pdf'));
        } finally {
            setIsGeneratingEvolucion(false);
        }
    };

const handleDeleteEvolucion = (indice) => {
        const registro = pacienteLocal.evoluciones?.[indice];
        if (!registro || isSubmitting) return;
        setAccionEliminar({ tipo: 'seguimiento', registro, indice });
    };

const handleAddEvolucion = async (e, edicion) => {
    e.preventDefault();

    if (isSubmitting) return;
    const problemaOpciones = validarDatos(seguimientoRapido, ['seguimiento']);
    if (problemaOpciones) {
        Swal.fire({ icon: 'error', text: problemaOpciones.mensaje });
        return;
    }
    const notasCompletas = [resumirGrupo(seguimientoRapido, 'seguimiento'), newEvolucion.notas.trim()].filter(Boolean).join('\n');
    if (!notasCompletas || !newEvolucion.firma.trim()) {
        Swal.fire({ icon: 'error', text: 'Selecciona un motivo o escribe notas y completa la firma.' });
        return;
    }
    if (notasCompletas.length > 10000) {
        Swal.fire({ icon: 'error', text: 'Reduce las notas: el seguimiento admite hasta 10000 caracteres.' });
        return;
    }

    setIsSubmitting(true);

    try {
        const id = edicion?.paciente?.id || pacienteLocal.id;

        if (!edicion?.tokenEdicion) {
            throw new Error(
                'Cierra el formulario y vuelve a abrirlo para obtener el permiso.'
            );
        }

        const entrada = {
            fecha: newEvolucion.fecha,
            notas: notasCompletas,
            firma: newEvolucion.firma.trim()
        };

        const respuesta = await axios.post(
            `/api/protesis/pacientes/${id}/evoluciones`,
            entrada,
            {
                headers: {
                    'X-Edicion-Token': edicion.tokenEdicion
                },
                timeout: 15000
            }
        );

        const actualizado = respuesta.data.paciente;

        await edicion?.liberarEdicion?.();

        setPacienteLocal(actualizado);
        setIsEvolucionModalOpen(false);
    setSeguimientoRapido(crearVacio(['seguimiento']));

        setNewEvolucion({
            fecha: new Date(
                Date.now() - new Date().getTimezoneOffset() * 60000
            ).toISOString().split('T')[0],
            notes: '',
            notas: '',
            signature: '',
            firma: ''
        });

        Promise.resolve()
            .then(() => forceRefresh?.())
            .catch(error => {
                console.error('Error al actualizar la lista:', error);
            });

        Swal.fire({
            icon: 'success',
            title: t('details.evolution.success_add'),
            showConfirmButton: false,
            timer: 1500
        });
    } catch (err) {
        console.error('Error al agregar evolución:', err);

        Swal.fire({
            icon: 'error',
            title: t('common.oops'),
            text: err.response?.data?.error || err.message,
            confirmButtonColor: '#d33'
        });
    } finally {
        setIsSubmitting(false);
    }
};

   const handleSaveTaller = async (data) => {
    if (isSubmitting) return;
    setIsSubmitting(true);

    try {
        const respuesta = await axios.put(
            `/api/protesis/pacientes/${pacienteLocal.id}/fecha-entrega`,
            {
                fecha_entrega_comprometida: data.fecha_entrega_comprometida
            },
            { timeout: 15000 }
        );

        const actualizado = respuesta.data.paciente;

        setPacienteLocal(actualizado);
        setIsEditTallerOpen(false);

        Promise.resolve()
            .then(() => forceRefresh?.())
            .catch(error => {
                console.error('Error al actualizar la lista:', error);
            });

        Swal.fire({
            icon: 'success',
            title: i18n.resolvedLanguage?.startsWith('en')
                ? 'Delivery date updated'
                : 'Fecha de entrega actualizada',
            showConfirmButton: false,
            timer: 1500
        });
    } catch (error) {
        console.error('Error al actualizar la fecha de entrega:', error);

        Swal.fire({
            icon: 'error',
            title: t('common.oops'),
            text: error.response?.data?.error || error.message,
            confirmButtonColor: '#d33'
        });
    } finally {
        setIsSubmitting(false);
    }
};

//esto no 
    const handleComprobante = async () => {
        setIsGeneratingComprobante(true);
        try {
            await generarComprobantePaciente(pacienteLocal);
        } catch (err) {
            showError(err, t('details.errors.receipt_pdf'));
        } finally {
            setIsGeneratingComprobante(false);
        }
    };

const handleConcluir = async (data, edicion) => {
        if (isSubmitting) return;
        setIsSubmitting(true);

        try {
            const respuesta = await ejecutarAccionProtegida('put', '/concluir', data, edicion);
            const actualizado = respuesta?.paciente || {
                ...edicion.paciente, ...data, estado: 'Entregado'
            };

            setPacienteLocal(actualizado);
            setIsModalOpen(false);
            setActiveTab('conclusion');
            refrescarLista();

            let pdfCorrecto = true;
            setIsGeneratingPDF(true);
            try {
                await generarExpedientePDF(actualizado);
            } catch (errorPDF) {
                pdfCorrecto = false;
                console.error('Error al generar el expediente:', errorPDF);
            } finally {
                setIsGeneratingPDF(false);
            }

            Swal.fire({
                icon: pdfCorrecto ? 'success' : 'warning',
                title: pdfCorrecto
                    ? t('details.conclude_success_title')
                    : textoAccion('Entrega guardada', 'Delivery saved'),
                text: pdfCorrecto
                    ? t('details.conclude_success_text')
                    : textoAccion('La entrega se guardó. Puedes descargar el expediente desde sus documentos.', 'The delivery was saved. You can download the record from Documents.')
            });
        } catch (error) {
            Swal.fire({
                icon: 'error',
                title: t('common.oops'),
                text: error.response?.data?.error || error.message
            });
        } finally {
            setIsSubmitting(false);
        }
    };

    const safeFormatDate = (dateString) => {
        if (!dateString) return 'N/A';
        try {
            const isDateOnly = typeof dateString === 'string' && (dateString.endsWith('T00:00:00.000Z') || !dateString.includes('T'));
            const safeStr = isDateOnly ? dateString.split('T')[0] + 'T12:00:00' : dateString;
            const date = new Date(safeStr);
            if (isNaN(date.getTime())) return 'Fecha inválida';
            return date.toLocaleDateString();
        } catch {
            return 'Fecha inválida';
        }
    };

    const getStatusColor = (status) => {
        const valor = normalizarEstado(status);
        if (valor === 'entregado') return 'bg-emerald-100 text-emerald-700 border-emerald-200';
        if (['en fabricacion', 'en proceso'].includes(valor)) return 'bg-blue-100 text-blue-700 border-blue-200';
        return 'bg-amber-100 text-amber-700 border-amber-200';
    };

    const renderEvolutionCard = () => {
        return (
            <div className="bg-white rounded-[2rem] p-8 border border-slate-100 shadow-md shadow-slate-200/40 space-y-6 mt-0">
                <div className="flex justify-between items-center border-b border-slate-100 pb-4">
                    <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                        <Activity size={18} className="text-teal-500" />
                        {t('details.evolution.title')}
                    </h3>
                    <div className="flex items-center gap-2">
                        <button
                            onClick={handleHojaEvolucion}
                            disabled={isGeneratingEvolucion}
                            className="flex items-center gap-1.5 bg-slate-50 hover:bg-amber-50 border border-slate-200 hover:border-amber-300 text-slate-500 hover:text-amber-600 px-3 py-2 rounded-xl text-xs font-semibold transition-all disabled:opacity-50"
                            title={t('details.doc.evolution_sheet')}
                        >
                            {isGeneratingEvolucion ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
                            {t('details.doc.evolution_sheet')}
                        </button>
                        <button
                            onClick={() => setIsEvolucionModalOpen(true)}
                            className="flex items-center gap-1.5 bg-teal-50 hover:bg-teal-100 text-teal-600 border border-teal-100 hover:border-teal-200 px-4 py-2 rounded-xl text-xs font-bold transition-all"
                        >
                            <Plus size={14} />
                            {t('details.evolution.add_btn')}
                        </button>
                    </div>
                </div>

                {(!pacienteLocal.evoluciones || pacienteLocal.evoluciones.length === 0) ? (
                    <div className="text-center py-8 bg-[#F8FAFC] rounded-2xl border border-slate-100 border-dashed">
                        <ClipboardList size={32} className="mx-auto text-slate-300 mb-2" />
                        <p className="text-xs font-medium text-slate-400">{t('details.evolution.no_records')}</p>
                    </div>
                ) : (
                    <div className="overflow-x-auto border border-slate-100 rounded-2xl">
                        <table className="w-full text-left border-collapse min-w-[500px]">
                            <thead>
                                <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                                    <th className="py-3 px-4 w-28">{t('details.evolution.date')}</th>
                                    <th className="py-3 px-4">{t('details.evolution.notes')}</th>
                                    <th className="py-3 px-4 w-32">{t('details.evolution.signature')}</th>
                                    <th className="py-3 px-4 w-12 text-center"></th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 text-xs">
                                {pacienteLocal.evoluciones.map((entry, idx) => (
                                    <tr key={idx} className="hover:bg-slate-50/50 transition-colors">
                                        <td className="py-3 px-4 font-bold text-slate-500 whitespace-nowrap">{safeFormatDate(entry.fecha)}</td>
                                        <td className="py-3 px-4 text-slate-700 font-medium whitespace-pre-wrap leading-relaxed">{entry.notes || entry.notas}</td>
                                        <td className="py-3 px-4"><span className="inline-block px-2.5 py-1 bg-teal-50 border border-teal-100/50 text-teal-700 rounded-full font-semibold">{entry.signature || entry.firma}</span></td>
                                        <td className="py-3 px-4 text-center">
                                            <button
                                                onClick={() => handleDeleteEvolucion(idx)}
                                                className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all"
                                            >
                                                <Trash2 size={14} />
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        );
    };

    return (
        <div className="min-h-screen bg-[#F8FAFC] font-sans relative pb-6">
            <div className="absolute top-0 inset-x-0 h-96 bg-gradient-to-b from-teal-500/10 via-blue-500/5 to-transparent -z-10"></div>
            
            <div className="max-w-6xl mx-auto p-6 lg:p-10">
                <button
                    onClick={() => onNavigate('dashboard')}
                    className="flex items-center gap-2 text-sm text-slate-500 hover:text-teal-600
                                mb-6 font-semibold transition bg-white border border-slate-200 hover:border-teal-200
                                px-4 py-2.5 rounded-full shadow-sm w-max"
                >
                    <ChevronLeft size={16} /> {t('details.back_directory')}
                </button>

                <div className="bg-white rounded-[2rem] p-8 md:p-10 border border-slate-100 shadow-md shadow-slate-200/40 mb-8 relative overflow-hidden flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
                    <div className="absolute top-0 right-0 w-[30rem] h-[30rem] bg-gradient-to-bl from-teal-400/10 to-transparent rounded-full -translate-y-1/2 translate-x-1/3 pointer-events-none"></div>
                    
                    <div className="relative z-10 space-y-4">
                        <div className="flex flex-wrap items-center gap-3">
                            <span className="px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-widest shadow-sm border bg-slate-100 text-slate-500">
                                ID: #PX-{String(pacienteLocal.id).padStart(4, '0')}
                            </span>
                            <span className={`px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-widest shadow-sm border ${getStatusColor(pacienteLocal.estado)}`}>
                                {translateStatus(pacienteLocal.estado || 'En proceso')}
                            </span>
                        </div>
                        <h1 className="text-4xl md:text-5xl font-extrabold text-slate-800 tracking-tight">{pacienteLocal.nombre_completo}</h1>
                        <div className="flex flex-wrap items-center gap-4 text-slate-500 text-sm font-medium">
                            <span className="flex items-center gap-1.5"><Calendar size={16} className="text-teal-500" /> {t('details.registered_label')} {safeFormatDate(pacienteLocal.fecha_registro)}</span>
                            {pacienteLocal.telefono && <span className="flex items-center gap-1.5"><Phone size={16} className="text-blue-500" /> {pacienteLocal.telefono}</span>}

                            <span className="flex items-center gap-1.5">
                                 <UserCheck size={16} className="text-teal-500" />
                                 {i18n.resolvedLanguage?.startsWith('en')
                                     ? 'Registered by:'
                                     : 'Registrado por:'}
                                 <strong>
                                    
                                     {pacienteLocal.registrado_por?.nombre ||
                                         (i18n.resolvedLanguage?.startsWith('en')
                                            ? 'No information'
                                             : 'Sin información')}

                                 </strong>
                                 {pacienteLocal.registrado_por?.usuario && (
                                    <span>
                                         (@{pacienteLocal.registrado_por.usuario})
                                    </span>
                                )}
                            </span>

                        </div>
                    </div>

                    <div className="relative z-10 flex flex-wrap gap-3 w-full md:w-auto">
                        {['pendiente', 'en proceso'].includes(normalizarEstado(pacienteLocal.estado)) ? (
                            <button onClick={() => setIsAprobarOpen(true)} className="flex-1 md:flex-none flex items-center justify-center gap-2 bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 text-white px-6 py-3.5 rounded-2xl text-sm font-bold shadow-lg shadow-blue-500/30 transition-all hover:scale-105">
                                <CheckCircle size={16} /> {t('approve_fabrication.title')}
                            </button>
                        ) : normalizarEstado(pacienteLocal.estado) === 'en fabricacion' ? (
                            <button onClick={() => setIsModalOpen(true)} className="flex-1 md:flex-none flex items-center justify-center gap-2 bg-gradient-to-r from-emerald-400 to-emerald-500 hover:from-emerald-500 hover:to-emerald-600 text-white px-6 py-3.5 rounded-2xl text-sm font-bold shadow-lg shadow-emerald-500/30 transition-all hover:scale-105">
                                <CheckCircle size={16} /> {t('details.conclude_btn')}
                            </button>
                        ) : null}
                        <button onClick={() => onNavigate('modificar-paciente', pacienteLocal)} className="flex-1 md:flex-none flex items-center justify-center gap-2 bg-white border-2 border-slate-200 hover:border-blue-400 text-slate-600 hover:text-blue-600 px-6 py-3.5 rounded-2xl text-sm font-bold shadow-sm transition-all hover:scale-105">
                            <Edit3 size={16} /> {t('details.modify')}
                        </button>
                    </div>
                </div>

        <FotosPaciente
            pacienteId={pacienteLocal.id}
            categoria="perfil"
        />

        <FotosPaciente
            pacienteId={pacienteLocal.id}
            categoria="procedimiento"
        />

        <HistorialModificaciones pacienteId={pacienteLocal.id} />

                {/* ── Barra de documentos ── */}
                <div className="flex flex-wrap items-center gap-2 mb-8 bg-white border border-slate-200 rounded-2xl px-4 py-3">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mr-2">Documentos</span>

                    <button
                        onClick={handleComprobante}
                        disabled={isGeneratingComprobante}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-300 text-slate-600 hover:text-blue-600 text-xs font-semibold transition-all disabled:opacity-50"
                    >
                        {isGeneratingComprobante ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
                        {t('details.doc.receipt')}
                    </button>

                    <button
                        onClick={handleOrdenTrabajo}
                        disabled={isGeneratingOrden || ['pendiente', 'en proceso'].includes(normalizarEstado(pacienteLocal.estado))}
                        title={['pendiente', 'en proceso'].includes(normalizarEstado(pacienteLocal.estado)) ? t('details.doc.requires_approval') : ''}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-all ${
                            ['pendiente', 'en proceso'].includes(normalizarEstado(pacienteLocal.estado))
                                ? 'bg-slate-50 border-slate-200 text-slate-400 cursor-not-allowed opacity-50'
                                : 'bg-slate-50 hover:bg-teal-50 border-slate-200 hover:border-teal-300 text-slate-600 hover:text-teal-600'
                        }`}
                    >
                        {isGeneratingOrden ? <Loader2 size={13} className="animate-spin" /> : <ClipboardList size={13} />}
                        {t('details.work_order')}
                    </button>

                    {pacienteLocal.estado === 'Entregado' && (
                        <button
                            onClick={() => handleDescargarExpediente(pacienteLocal)}
                            disabled={isGeneratingPDF}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-slate-600 hover:text-emerald-600 text-xs font-semibold transition-all disabled:opacity-50"
                        >
                            {isGeneratingPDF ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle size={13} />}
                            {t('details.doc.final_record')}
                        </button>
                    )}

                    <div className="ml-auto">
                        <button
                            onClick={handleDelete}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 hover:bg-red-50 border border-slate-200 hover:border-red-300 text-slate-400 hover:text-red-500 text-xs font-semibold transition-all"
                        >
                            <Trash2 size={13} />
                            {t('details.delete_record')}
                        </button>
                    </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                    <div className="lg:col-span-5 space-y-6">
                        <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200 flex flex-col relative overflow-hidden h-auto">
                            <div className="relative z-10 flex justify-between items-center mb-4">
                                <h3 className="text-slate-700 font-bold uppercase tracking-wider text-xs flex items-center gap-2">
                                    <Activity size={14} className="text-[var(--c-primary)] animate-pulse" /> {t('details.anatomy_view')}
                                </h3>
                                <span className="bg-slate-100 text-slate-600 border border-slate-200 px-3 py-1 rounded-full text-[10px] font-bold tracking-wider uppercase">
                                    {t('details.anatomy_view')}
                                </span>
                            </div>
                            <div className="flex-1 bg-slate-50/50 rounded-xl border border-slate-100 p-3 relative flex items-center justify-center" style={{ minHeight: '320px' }}>
                                <ManiquiVector 
                                    readOnly 
                                    initialPath={pacienteLocal.trazo_maniqui || ''} 
                                    tipoProtesis={pacienteLocal.tipo_protesis}
                                    subtipoProtesis={pacienteLocal.subtipo_protesis}
                                    ladoAfectado={pacienteLocal.lado_afectado}
                                />
                            </div>
                            <div className="relative z-10 mt-4 flex justify-between items-center px-1">
                                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                                    {t('details.side')}: <span className="text-slate-700 font-black">{translateSide(pacienteLocal.lado_afectado)}</span>
                                </div>
                                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                                    {t('details.type')}: <span className="text-slate-700 font-black">{translateProsthesisType(pacienteLocal.tipo_protesis) || t('common.not_available')}</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="lg:col-span-7 space-y-6">
                        {/* Tab Switcher */}
                        <div className="flex flex-wrap border-b border-slate-200 mb-6 gap-2 pb-1.5">
                            {pacienteLocal.estado === 'Entregado' && (
                                <button
                                    onClick={() => setActiveTab('conclusion')}
                                    className={`flex items-center gap-2 px-5 py-3 rounded-2xl text-xs font-bold transition-all border whitespace-nowrap
                                        ${activeTab === 'conclusion' 
                                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 shadow-sm shadow-emerald-100' 
                                            : 'bg-white text-slate-500 border-transparent hover:text-slate-700 hover:bg-slate-50'}`}
                                >
                                    <CheckCircle size={14} className="text-emerald-500" />
                                    {t('details.tab_conclusion')}
                                </button>
                            )}
                            <button
                                onClick={() => setActiveTab('technical')}
                                className={`flex items-center gap-2 px-5 py-3 rounded-2xl text-xs font-bold transition-all border whitespace-nowrap
                                    ${activeTab === 'technical' 
                                        ? 'bg-blue-50 text-blue-700 border-blue-200 shadow-sm shadow-blue-100' 
                                        : 'bg-white text-slate-500 border-transparent hover:text-slate-700 hover:bg-slate-50'}`}
                            >
                                <ClipboardList size={14} className="text-blue-500" />
                                {t('details.tab_technical')}
                            </button>
                            <button
                                onClick={() => setActiveTab('clinical')}
                                className={`flex items-center gap-2 px-5 py-3 rounded-2xl text-xs font-bold transition-all border whitespace-nowrap
                                    ${activeTab === 'clinical' 
                                        ? 'bg-purple-50 text-purple-700 border-purple-200 shadow-sm shadow-purple-100' 
                                        : 'bg-white text-slate-500 border-transparent hover:text-slate-700 hover:bg-slate-50'}`}
                            >
                                <Stethoscope size={14} className="text-purple-500" />
                                {t('details.tab_clinical', 'Clínica y Contacto')}
                            </button>
                            {!['pendiente', 'en proceso'].includes(normalizarEstado(pacienteLocal.estado)) && (
                                <button
                                    onClick={() => setActiveTab('evolution')}
                                    className={`flex items-center gap-2 px-5 py-3 rounded-2xl text-xs font-bold transition-all border whitespace-nowrap
                                        ${activeTab === 'evolution' 
                                            ? 'bg-amber-50 text-amber-700 border-amber-200 shadow-sm shadow-amber-100' 
                                            : 'bg-white text-slate-500 border-transparent hover:text-slate-700 hover:bg-slate-50'}`}
                                >
                                    <Activity size={14} className="text-amber-500" />
                                    {t('details.tab_evolution')}
                                </button>
                            )}
                        </div>

                        {/* TAB 1: CONCLUIDO */}
                        {activeTab === 'conclusion' && pacienteLocal.estado === 'Entregado' && (
                            <div className="space-y-6 animate-fadeIn">
                                {/* Delivered success banner */}
                                <div className="bg-gradient-to-br from-emerald-500 to-teal-600 p-8 md:p-10 rounded-[2.5rem] shadow-xl shadow-emerald-500/20 relative overflow-hidden text-white">
                                    <div className="absolute top-0 right-0 w-64 h-64 bg-white/10 rounded-full blur-3xl -translate-y-1/2 translate-x-1/3"></div>
                                    
                                    <div className="relative z-10 flex items-center gap-3 mb-8">
                                        <div className="w-12 h-12 bg-white/20 rounded-full flex items-center justify-center backdrop-blur-md border border-white/30">
                                            <CheckCircle size={24} className="text-white" />
                                        </div>
                                        <div>
                                            <h2 className="text-2xl font-bold">{t('details.delivered.title')}</h2>
                                            <p className="text-emerald-100 text-sm font-medium">{t('details.delivered.subtitle')}</p>
                                        </div>
                                    </div>
                                    
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 relative z-10">
                                        <div className="bg-white/10 p-5 rounded-2xl border border-white/20 backdrop-blur-sm">
                                            <p className="flex items-center gap-2 text-[10px] font-bold text-emerald-100 uppercase tracking-widest mb-1"><Calendar size={14} /> {t('details.delivered.design')}</p>
                                            <p className="text-lg font-bold">{pacienteLocal.fecha_diseno ? safeFormatDate(pacienteLocal.fecha_diseno) : t('common.not_available')}</p>
                                        </div>
                                        <div className="bg-white/10 p-5 rounded-2xl border border-white/20 backdrop-blur-sm">
                                            <p className="flex items-center gap-2 text-[10px] font-bold text-emerald-100 uppercase tracking-widest mb-1"><Calendar size={14} /> {t('details.delivered.final_delivery')}</p>
                                            <p className="text-lg font-bold">{pacienteLocal.fecha_entrega ? safeFormatDate(pacienteLocal.fecha_entrega) : t('common.not_available')}</p>
                                        </div>
                                        <div className="bg-white/10 p-5 rounded-2xl border border-white/20 backdrop-blur-sm md:col-span-2 flex flex-col md:flex-row gap-6 justify-between items-start md:items-center">
                                            <div>
                                                <p className="flex items-center gap-2 text-[10px] font-bold text-emerald-100 uppercase tracking-widest mb-1"><Package size={14} /> {t('details.delivered.materials')}</p>
                                                <p className="text-base font-medium">{pacienteLocal.materiales || t('common.not_available')}</p>
                                            </div>
                                            <div className="md:text-right">
                                                <p className="flex items-center gap-2 text-[10px] font-bold text-emerald-100 uppercase tracking-widest mb-1 justify-start md:justify-end"><User size={14} /> {t('details.delivered.socioeconomic')}</p>
                                                <span className="inline-block px-4 py-1 bg-white/20 rounded-full text-sm font-bold border border-white/30">{pacienteLocal.nivel_socioeconomico || t('common.not_available')}</span>
                                            </div>
                                        </div>
                                        <div className="bg-white/10 p-5 rounded-2xl border border-white/20 backdrop-blur-sm md:col-span-2">
                                            <p className="flex items-center gap-2 text-[10px] font-bold text-emerald-100 uppercase tracking-widest mb-2"><MessageSquare size={14} /> {t('details.delivered.final_notes')}</p>
                                            <p className="text-sm font-medium italic text-emerald-50">{pacienteLocal.observaciones || t('details.delivered.no_notes')}</p>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* TAB 2: FICHA TÉCNICA */}
                        {activeTab === 'technical' && (
                            <div className="space-y-6 animate-fadeIn">
                                {/* Basic details widgets */}
                                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                    <div className="bg-white p-5 rounded-[2rem] border border-slate-100 shadow-sm flex flex-col items-center justify-center text-center">
                                        <div className="w-12 h-12 rounded-full bg-blue-50 text-blue-500 flex items-center justify-center mb-3"><User size={20} /></div>
                                        <span className="text-2xl font-bold text-slate-800">{pacienteLocal.edad}</span>
                                        <span className="text-[10px] uppercase tracking-widest font-bold text-slate-400">{t('details.years')}</span>
                                    </div>
                                    <div className="bg-white p-5 rounded-[2rem] border border-slate-100 shadow-sm flex flex-col items-center justify-center text-center">
                                        <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-500 flex items-center justify-center mb-3"><Activity size={20} /></div>
                                        <span className="text-lg font-bold text-slate-800">{translateGender(pacienteLocal.genero) || '-'}</span>
                                        <span className="text-[10px] uppercase tracking-widest font-bold text-slate-400">{t('evaluation.gender')}</span>
                                    </div>
                                    <div className="col-span-2 bg-white p-6 rounded-[2rem] border border-slate-100 shadow-sm flex flex-col justify-center">
                                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2 flex items-center gap-1.5"><Stethoscope size={12}/> {t('details.prosthesis_assigned')}</p>
                                        <p className="text-lg font-bold text-slate-800">{translateProsthesisType(pacienteLocal.tipo_protesis)} <span className="text-slate-400 font-medium text-sm">/ {pacienteLocal.subtipo_protesis || t('common.not_available')}</span></p>
                                    </div>
                                </div>

                                {/* Amputation and Delivery Details */}
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <div className="bg-white p-6 rounded-[2rem] border border-slate-100 shadow-sm">
                                        <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3 flex items-center gap-2"><Clock size={14} className="text-orange-500" /> {t('details.amputation_time')}</h3>
                                        <p className="text-lg font-bold text-slate-800">{pacienteLocal.tiempo_amputacion || t('common.not_specified')}</p>
                                    </div>
                                    <div className="bg-white p-6 rounded-[2rem] border border-slate-100 shadow-sm flex justify-between items-center">
                                        <div>
                                            <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3 flex items-center gap-2"><Calendar size={14} className="text-purple-500" /> {t('details.estimated_delivery')}</h3>
                                            <p className="text-lg font-bold text-slate-800">{pacienteLocal.fecha_entrega_comprometida ? safeFormatDate(pacienteLocal.fecha_entrega_comprometida) : t('details.delivery_not_set')}</p>
                                        </div>
                                        {normalizarEstado(pacienteLocal.estado) !== 'entregado' && (
                                            <button 
                                                onClick={() => setIsEditTallerOpen(true)}
                                                className="p-2 text-slate-400 hover:text-teal-600 hover:bg-teal-50 rounded-xl transition-all"
                                                title={t('details.modify')}
                                            >
                                                <Edit3 size={16} />
                                            </button>
                                        )}
                                    </div>
                                </div>

                                {/* History and Measures Details */}
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <div className="bg-white p-6 rounded-[2rem] border border-slate-100 shadow-sm h-full">
                                        <h3 className="text-xs font-bold text-rose-500 uppercase tracking-widest mb-4 flex items-center gap-2"><Activity size={16} /> {t('details.medical_history')}</h3>
                                        <div className="flex flex-wrap gap-2">
                                            {pacienteLocal.comorbilidades ? pacienteLocal.comorbilidades.split(',').map(c => c.trim()).filter(Boolean).map(cond => {
                                                const isNone = cond === 'Ninguna';
                                                const condKey = cond.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
                                                return (
                                                    <span key={cond} className={`px-3 py-1.5 rounded-xl text-xs font-bold shadow-sm border ${isNone ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 'bg-rose-50 text-rose-600 border-rose-100'}`}>
                                                        {isNone ? t('evaluation.comorbidities.none') : t(`evaluation.comorbidities.${condKey}`, { defaultValue: cond })}
                                                    </span>
                                                );
                                            }) : <span className="text-sm text-slate-400 font-medium">{t('details.history_empty')}</span>}
                                        </div>
                                    </div>
                                    
                                    <div className="bg-white p-6 rounded-[2rem] border border-slate-100 shadow-sm h-full">
                                        <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2"><Ruler size={16} className="text-blue-500" /> {t('details.anatomical_measures')}</h3>
                                        <div className="bg-[#F8FAFC] p-4 rounded-2xl h-[120px] overflow-y-auto custom-scrollbar">
                                            <p className="text-sm text-slate-600 font-medium whitespace-pre-wrap leading-relaxed">{medidasVisibles || t('details.measures_empty')}</p>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* TAB 3: CLÍNICA Y CONTACTO */}
                        {activeTab === 'clinical' && (
                            <div className="space-y-6 animate-fadeIn">
                                {/* Diagnosis and Zone details */}
                                <div className="bg-white p-8 rounded-[2rem] border border-slate-100 shadow-sm space-y-8">
                                    <div>
                                        <h3 className="text-xs font-bold text-teal-600 uppercase tracking-widest mb-3 flex items-center gap-2"><Scale size={16} /> {t('details.diagnosis')}</h3>
                                        <div className="bg-[#F8FAFC] p-5 rounded-2xl border border-slate-100">
                                            <p className="text-slate-700 font-semibold leading-relaxed">{diagnosticoVisible || t('details.diagnosis_empty_short')}</p>
                                        </div>
                                    </div>
                                    
                                    <div>
                                        <h3 className="text-xs font-bold text-blue-600 uppercase tracking-widest mb-3 flex items-center gap-2"><MessageSquare size={16} /> {t('details.zone_condition')}</h3>
                                        <div className="bg-[#F8FAFC] p-5 rounded-2xl border border-slate-100">
                                            <p className="text-slate-600 font-medium italic leading-relaxed">{zonaVisible || t('details.zone_empty_short')}</p>
                                        </div>
                                    </div>
                                </div>

                                {resumenEvaluacionVisible && (
    <section className="rounded-3xl border border-slate-100 bg-white p-6 shadow-sm">
        <h3 className="mb-3 font-bold text-teal-700">{i18n.resolvedLanguage?.startsWith('en') ? 'Detailed evaluation' : 'Evaluación detallada'}</h3>
        <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{resumenEvaluacionVisible}</p>
    </section>
)}

                                {/* Contact Details Card */}
                                <div className="bg-white p-8 rounded-[2rem] border border-slate-100 shadow-sm">
                                    <h3 className="text-xs font-bold text-purple-600 uppercase tracking-widest mb-6 flex items-center gap-2">
                                        <UserCheck size={18} /> {t('evaluation.contact_section')}
                                    </h3>
                                    
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                        <div className="bg-slate-50/50 p-4 rounded-2xl border border-slate-100 flex items-start gap-3">
                                            <div className="w-9 h-9 rounded-xl bg-white shadow-sm flex items-center justify-center text-teal-500 shrink-0"><Phone size={16} /></div>
                                            <div>
                                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">{t('evaluation.phone')}</p>
                                                <p className="text-sm font-bold text-slate-700">{pacienteLocal.telefono || '—'}</p>
                                            </div>
                                        </div>

                                        <div className="bg-slate-50/50 p-4 rounded-2xl border border-slate-100 flex items-start gap-3">
                                            <div className="w-9 h-9 rounded-xl bg-white shadow-sm flex items-center justify-center text-red-500 shrink-0"><MapPin size={16} /></div>
                                            <div>
                                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">{t('evaluation.municipality_city')}</p>
                                                <p className="text-sm font-bold text-slate-700">{pacienteLocal.municipio || '—'}</p>
                                            </div>
                                        </div>

                                        <div className="bg-slate-50/50 p-4 rounded-2xl border border-slate-100 flex items-start gap-3 md:col-span-2">
                                            <div className="w-9 h-9 rounded-xl bg-white shadow-sm flex items-center justify-center text-blue-500 shrink-0"><UserCheck size={16} /></div>
                                            <div className="flex-1">
                                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">{t('evaluation.emergency_contact')}</p>
                                                <p className="text-sm font-bold text-slate-700">{pacienteLocal.contacto_emergencia || '—'}</p>
                                            </div>
                                        </div>

                                        <div className="bg-slate-50/50 p-4 rounded-2xl border border-slate-100 flex items-start gap-3">
                                            <div className="w-9 h-9 rounded-xl bg-white shadow-sm flex items-center justify-center text-purple-500 shrink-0"><User size={16} /></div>
                                            <div>
                                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">{t('evaluation.tutor_if_minor')}</p>
                                                <p className="text-sm font-bold text-slate-700">{pacienteLocal.nombre_tutor || '—'}</p>
                                            </div>
                                        </div>

                                        <div className="bg-slate-50/50 p-4 rounded-2xl border border-slate-100 flex items-start gap-3">
                                            <div className="w-9 h-9 rounded-xl bg-white shadow-sm flex items-center justify-center text-slate-500 shrink-0"><Hash size={16} /></div>
                                            <div>
                                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">{t('evaluation.external_record')}</p>
                                                <p className="text-sm font-bold text-slate-700">{pacienteLocal.no_expediente_externo || '—'}</p>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* TAB 4: EVOLUCIÓN CLÍNICA */}
                        {activeTab === 'evolution' && !['pendiente', 'en proceso'].includes(normalizarEstado(pacienteLocal.estado)) && (
                            <div className="space-y-6 animate-fadeIn">
                                {renderEvolutionCard()}
                            </div>
                        )}
                    </div>
                </div>{/* end grid */}
            </div>{/* end max-w-6xl */}

           {isModalOpen && (
    <EdicionProtegida
        pacienteAEditar={pacienteLocal}
        onNavigate={() => { if (!isSubmitting) setIsModalOpen(false); }}
        renderFormulario={edicion => (
            <ConcluirPacienteModal
                isOpen={true}
                onClose={() => { if (!isSubmitting) setIsModalOpen(false); }}
                onSave={data => handleConcluir(data, edicion)}
                paciente={edicion.paciente}
                isSubmitting={isSubmitting}
            />
        )}
    />
)}

            {isPrepararOrdenOpen && (
    <EdicionProtegida
        pacienteAEditar={pacienteLocal}
        onNavigate={() => {
            if (!isSubmitting) setIsPrepararOrdenOpen(false);
        }}
        renderFormulario={edicion => (
            <PrepararOrdenModal
                isOpen={true}
                onClose={() => {
                    if (!isSubmitting) setIsPrepararOrdenOpen(false);
                }}
                onSave={data => handleConfirmarOrden(data, edicion)}
                isSubmitting={isSubmitting}
                initialNotas={edicion.paciente.notas_taller}
                initialMateriales={edicion.paciente.materiales_sugeridos}
            />
        )}
    />
)}

            <AprobarFabricacionModal 
                isOpen={isEditTallerOpen}
                onClose={() => setIsEditTallerOpen(false)}
                onSave={handleSaveTaller}
                isSubmitting={isSubmitting}
                initialFecha={pacienteLocal.fecha_entrega_comprometida}
                isEditMode={true}
                pacienteData={pacienteLocal}
                onlyFecha={true}
            />

           {isAprobarOpen && (
    <EdicionProtegida
        pacienteAEditar={pacienteLocal}
        onNavigate={() => { if (!isSubmitting) setIsAprobarOpen(false); }}
        renderFormulario={edicion => (
            <AprobarFabricacionModal
                isOpen={true}
                onClose={() => { if (!isSubmitting) setIsAprobarOpen(false); }}
                onSave={data => handleAprobarFabricacion(data, edicion)}
                isSubmitting={isSubmitting}
                initialFecha={edicion.paciente.fecha_entrega_comprometida || ''}
                isEditMode={false}
                pacienteData={edicion.paciente}
                onlyFecha={false}
            />
        )}
    />
)}

{accionEliminar && (
    <EdicionProtegida
        pacienteAEditar={pacienteLocal}
        onNavigate={() => { if (!isSubmitting) setAccionEliminar(null); }}
        renderFormulario={edicion => (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
                <div role="dialog" aria-modal="true"
                    className="w-full max-w-lg rounded-3xl bg-white p-8 shadow-xl">
                    <h2 className="text-xl font-bold text-slate-800">
                        {t('details.swal.delete_confirm_title')}
                    </h2>
                    <p className="mt-4 text-slate-600">
                        {accionEliminar.tipo === 'paciente'
                            ? t('details.confirm_delete')
                            : t('details.evolution.delete_confirm')}
                    </p>
                    <p className="mt-2 font-semibold text-slate-700">
                        {edicion.paciente.nombre_completo}
                    </p>
                    <div className="mt-6 flex justify-end gap-3">
                        <button type="button" disabled={isSubmitting}
                            onClick={() => { if (!isSubmitting) setAccionEliminar(null); }}
                            className="rounded-xl bg-slate-100 px-5 py-3 font-semibold text-slate-600">
                            {t('common.cancel')}
                        </button>
                        <button type="button" disabled={isSubmitting}
                            onClick={() => confirmarEliminacion(edicion)}
                            className="rounded-xl bg-red-600 px-5 py-3 font-semibold text-white disabled:opacity-50">
                            {isSubmitting ? t('common.saving') : t('common.yes_delete')}
                        </button>
                    </div>
                </div>
            </div>
        )}
    />
)}

            {/* Evolution Modal */}
           {isEvolucionModalOpen && (
    <EdicionProtegida
        pacienteAEditar={pacienteLocal}
        onNavigate={() => {
            if (!isSubmitting) setIsEvolucionModalOpen(false);
        }}
        renderFormulario={edicion => (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                <div
                    className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm transition-opacity"
                    onClick={() => {
                        if (!isSubmitting) setIsEvolucionModalOpen(false);
                    }}
                ></div>

                <div className="bg-white rounded-[2.5rem] w-full max-w-lg p-8 md:p-10 border border-slate-100 shadow-2xl relative z-10 max-h-[90vh] overflow-y-auto transform transition-all duration-200">
                    <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-teal-500/10 to-transparent rounded-full pointer-events-none"></div>

                    <h2 className="text-2xl font-extrabold text-slate-800 mb-2">
                        {t('details.evolution.modal_title')}
                    </h2>

                    <p className="text-slate-400 text-xs font-semibold mb-6 uppercase tracking-wider">
                        {edicion.paciente.nombre_completo}
                    </p>

                    <form
                        onSubmit={e => handleAddEvolucion(e, edicion)}
                        className="space-y-5"
                    >
                        <div>
                            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">
                                {t('details.evolution.date')}
                            </label>

                            <input
                                type="date"
                                required
                                value={newEvolucion.fecha}
                                onChange={e => setNewEvolucion({
                                    ...newEvolucion,
                                    fecha: e.target.value
                                })}
                                className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl text-slate-700 font-medium focus:outline-none focus:border-teal-500 focus:bg-white transition-all text-sm"
                            />
                        </div>

                        <div>
                            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">
                                {t('details.evolution.notes')}
                            </label>

                            <textarea
                                required
                                rows={4}
                                maxLength={10000}
                                placeholder={t('details.evolution.modal_notes_placeholder')}
                                value={newEvolucion.notas}
                                onChange={e => setNewEvolucion({
                                    ...newEvolucion,
                                    notas: e.target.value
                                })}
                                className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl text-slate-700 font-medium focus:outline-none focus:border-teal-500 focus:bg-white transition-all text-sm leading-relaxed"
                            />
                            <CamposEvaluacion grupo="seguimiento" value={seguimientoRapido} onChange={setSeguimientoRapido} />
                        </div>

                        <div>
                            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">
                                {t('details.evolution.signature')}
                            </label>

                            <input
                                type="text"
                                required
                                maxLength={120}
                                placeholder={t('details.evolution.modal_signature_placeholder')}
                                value={newEvolucion.firma}
                                onChange={e => setNewEvolucion({
                                    ...newEvolucion,
                                    firma: e.target.value
                                })}
                                className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl text-slate-700 font-medium focus:outline-none focus:border-teal-500 focus:bg-white transition-all text-sm"
                            />
                        </div>

                        <div className="flex gap-3 pt-4">
                            <button
                                type="button"
                                disabled={isSubmitting}
                                onClick={() => {
                                    if (!isSubmitting) setIsEvolucionModalOpen(false);
                                }}
                                className="flex-1 px-6 py-3.5 bg-slate-100 hover:bg-slate-200 text-slate-500 rounded-2xl text-sm font-bold transition-all"
                            >
                                {t('common.cancel')}
                            </button>

                            <button
                                type="submit"
                                disabled={isSubmitting}
                                className="flex-1 px-6 py-3.5 bg-gradient-to-r from-teal-500 to-teal-600 hover:from-teal-600 hover:to-teal-700 text-white rounded-2xl text-sm font-bold shadow-lg shadow-teal-500/20 transition-all flex items-center justify-center gap-2"
                            >
                                {isSubmitting
                                    ? <Loader2 size={16} className="animate-spin" />
                                    : t('common.save')}
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        )}
    />
)}


        </div>
    );
};

export default DetallePaciente;
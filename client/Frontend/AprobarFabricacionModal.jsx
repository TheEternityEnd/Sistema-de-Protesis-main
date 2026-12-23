import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X, CheckCircle, Calendar, FileText, Package } from 'lucide-react';

const AprobarFabricacionModal = ({ isOpen, onClose, onSave, isSubmitting, initialFecha = '', isEditMode = false, pacienteData = {}, onlyFecha = false }) => {
    const { t } = useTranslation();
    const [fechaEntrega, setFechaEntrega] = useState('');
    const [notasTaller, setNotasTaller] = useState('');
    const [materialesSugeridos, setMaterialesSugeridos] = useState('');

    React.useEffect(() => {
        if (isOpen) {
            setFechaEntrega(initialFecha ? initialFecha.split('T')[0] : '');
            setNotasTaller(pacienteData?.notas_taller || '');
            setMaterialesSugeridos(pacienteData?.materiales_sugeridos || '');
        }
    }, [isOpen, initialFecha, pacienteData]);

    if (!isOpen) return null;

    const handleSubmit = (e) => {
        e.preventDefault();
        onSave({ 
            fecha_entrega_comprometida: fechaEntrega,
            notas_taller: onlyFecha ? pacienteData?.notas_taller : notasTaller,
            materiales_sugeridos: onlyFecha ? pacienteData?.materiales_sugeridos : materialesSugeridos
        });
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
            <div className="bg-white rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] overflow-y-auto">
                {/* Header */}
                <div className="bg-gradient-to-r from-[#1e293b] to-[#334155] p-5 flex justify-between items-center text-white shrink-0 sticky top-0">
                    <div>
                        <h2 className="text-lg font-bold">
                            {onlyFecha 
                                ? t('details.evolution.edit_date_title', { defaultValue: 'Editar Fecha de Entrega' }) 
                                : isEditMode 
                                    ? t('details.evolution.edit_workshop_title', { defaultValue: 'Fecha de Entrega y Taller' }) 
                                    : 'Aprobar y Crear Orden de Trabajo'
                            }
                        </h2>
                        <p className="text-slate-300 text-xs font-medium mt-0.5">
                            {onlyFecha 
                                ? t('details.evolution.edit_date_subtitle', { defaultValue: 'Modificar únicamente la fecha de entrega comprometida' }) 
                                : isEditMode 
                                    ? t('details.evolution.edit_workshop_subtitle', { defaultValue: 'Modificar fecha y datos del taller' }) 
                                    : 'Completa los datos para la orden de trabajo'
                            }
                        </p>
                    </div>
                    <button onClick={onClose} className="p-2 hover:bg-white/20 rounded-full transition-colors">
                        <X size={16} />
                    </button>
                </div>

                <div className="p-6 space-y-5">
                    <form id="aprobar-form" onSubmit={handleSubmit} className="space-y-5">
                        {/* Fecha de Entrega */}
                        <div className="bg-slate-50 p-5 rounded-2xl border border-slate-100">
                            <label className="flex items-center gap-2 text-xs font-bold text-slate-500 tracking-widest uppercase mb-4">
                                <Calendar size={16} className="text-blue-500" /> 
                                {t('approve_fabrication.estimated_delivery_date')}
                            </label>
                            <input 
                                type="date" 
                                name="fecha_entrega_comprometida" 
                                value={fechaEntrega} 
                                onChange={(e) => setFechaEntrega(e.target.value)} 
                                min={(() => {
                                    const d = new Date();
                                    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
                                })()}
                                className="w-full bg-white border border-slate-200 rounded-xl p-3 text-sm font-bold focus:border-blue-500 outline-none" 
                                required 
                            />
                            <p className="text-xs text-slate-400 mt-3 leading-relaxed">
                                {t('approve_fabrication.estimated_delivery_help')}
                            </p>
                        </div>

                        {/* Conditionally show Workshop Notes and Suggested Materials if not onlyFecha */}
                        {!onlyFecha && (
                            <>
                                {/* Notas de Taller */}
                                <div className="bg-blue-50 p-5 rounded-2xl border border-blue-100">
                                    <label className="flex items-center gap-2 text-xs font-bold text-blue-600 tracking-widest uppercase mb-3">
                                        <FileText size={16} className="text-blue-500" /> 
                                        Notas Técnicas para el Taller
                                    </label>
                                    <textarea 
                                        name="notas_taller" 
                                        value={notasTaller} 
                                        onChange={(e) => setNotasTaller(e.target.value)} 
                                        placeholder="Especificaciones técnicas, instrucciones especiales, consideraciones del paciente, etc."
                                        className="w-full bg-white border border-blue-200 rounded-xl p-3 text-sm font-medium focus:border-blue-500 outline-none resize-none"
                                        rows="4"
                                    />
                                    <p className="text-xs text-blue-500 mt-2">
                                        Estas notas se incluirán en la orden de trabajo
                                    </p>
                                </div>

                                {/* Materiales Sugeridos */}
                                <div className="bg-amber-50 p-5 rounded-2xl border border-amber-100">
                                    <label className="flex items-center gap-2 text-xs font-bold text-amber-600 tracking-widest uppercase mb-3">
                                        <Package size={16} className="text-amber-500" /> 
                                        Materiales Sugeridos
                                    </label>
                                    <textarea 
                                        name="materiales_sugeridos" 
                                        value={materialesSugeridos} 
                                        onChange={(e) => setMaterialesSugeridos(e.target.value)} 
                                        placeholder="Listado de componentes, materiales, accesorios recomendados, etc."
                                        className="w-full bg-white border border-amber-200 rounded-xl p-3 text-sm font-medium focus:border-amber-500 outline-none resize-none"
                                        rows="3"
                                    />
                                    <p className="text-xs text-amber-600 mt-2">
                                        Estos materiales se incluirán en la orden de trabajo
                                    </p>
                                </div>
                            </>
                        )}
                    </form>
                </div>

                {/* Footer */}
                <div className="bg-slate-50 p-5 border-t border-slate-100 flex justify-end gap-3 shrink-0 sticky bottom-0">
                    <button 
                        type="button" 
                        onClick={onClose} 
                        className="px-5 py-2.5 rounded-xl text-sm font-bold text-slate-500 hover:bg-slate-200 transition-colors"
                    >
                        {t('approve_fabrication.cancel')}
                    </button>
                    <button 
                        type="submit" 
                        form="aprobar-form"
                        disabled={isSubmitting || !fechaEntrega}
                        className="px-5 py-2.5 rounded-xl text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-70 transition-colors flex items-center gap-2 shadow-lg shadow-blue-600/30"
                    >
                        <CheckCircle size={16} />
                        {isSubmitting ? t('common.saving') : (onlyFecha ? t('common.save') : isEditMode ? t('common.save') : 'Aprobar y Descargar Orden')}
                    </button>
                </div>

            </div>
        </div>
    );
};

export default AprobarFabricacionModal;

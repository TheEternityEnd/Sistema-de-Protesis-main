import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X, ClipboardList, Settings, CheckCircle } from 'lucide-react';

const PrepararOrdenModal = ({ isOpen, onClose, onSave, isSubmitting, initialNotas = '', initialMateriales = '' }) => {
    const { t } = useTranslation();
    const [notasTaller, setNotasTaller] = useState('');
    const [materiales, setMateriales] = useState('');

    React.useEffect(() => {
        if (isOpen) {
            setNotasTaller(initialNotas || '');
            setMateriales(initialMateriales || '');
        }
    }, [isOpen, initialNotas, initialMateriales]);

    if (!isOpen) return null;

    const handleSubmit = (e) => {
        e.preventDefault();
        onSave({ 
            notas_taller: notasTaller || null,
            materiales_sugeridos: materiales || null
        });
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
            <div className="bg-white rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
                {/* Header */}
                <div className="bg-gradient-to-r from-[#1e293b] to-[#334155] p-5 flex justify-between items-center text-white shrink-0">
                    <div>
                        <h2 className="text-lg font-bold">Instrucciones y Materiales para Taller</h2>
                        <p className="text-slate-300 text-xs font-medium mt-0.5">Configure los detalles técnicos antes de generar la Orden de Trabajo</p>
                    </div>
                    <button onClick={onClose} className="p-2 hover:bg-white/20 rounded-full transition-colors">
                        <X size={16} />
                    </button>
                </div>

                <div className="p-5 overflow-y-auto no-scrollbar">
                    <form id="preparar-orden-form" onSubmit={handleSubmit} className="space-y-4">
                        <div className="bg-slate-50 p-5 rounded-2xl border border-slate-100 flex flex-col gap-4">
                            <h3 className="text-sm font-bold text-slate-700 flex items-center gap-2 mb-2">
                                <Settings size={16} className="text-[var(--c-primary-lt)]" />
                                Especificaciones Técnicas
                            </h3>
                            
                            <div>
                                <label className="flex items-center gap-2 text-xs font-bold text-slate-500 tracking-widest uppercase mb-2">
                                    <ClipboardList size={14} className="text-slate-400" /> Instrucciones especiales de fabricación
                                </label>
                                <textarea 
                                    rows="3"
                                    value={notasTaller}
                                    onChange={(e) => setNotasTaller(e.target.value)}
                                    placeholder={t('work_order.instructions_placeholder')}
                                    className="w-full bg-white border border-slate-200 rounded-xl p-3 text-sm focus:border-blue-500 outline-none resize-none"
                                />
                            </div>

                            <div>
                                <label className="flex items-center gap-2 text-xs font-bold text-slate-500 tracking-widest uppercase mb-2">
                                    Materiales recomendados
                                </label>
                                <input 
                                    type="text" 
                                    value={materiales}
                                    onChange={(e) => setMateriales(e.target.value)}
                                    placeholder={t('work_order.materials_placeholder')}
                                    className="w-full bg-white border border-slate-200 rounded-xl p-3 text-sm focus:border-blue-500 outline-none" 
                                />
                            </div>
                        </div>
                    </form>
                </div>

                {/* Footer */}
                <div className="bg-slate-50 p-5 border-t border-slate-100 flex justify-end gap-3 shrink-0">
                    <button 
                        type="button" 
                        onClick={onClose} 
                        className="px-5 py-2.5 rounded-xl text-sm font-bold text-slate-500 hover:bg-slate-200 transition-colors"
                    >
                        {t('approve_fabrication.cancel')}
                    </button>
                    <button 
                        type="submit" 
                        form="preparar-orden-form"
                        disabled={isSubmitting}
                        className="px-5 py-2.5 rounded-xl text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 transition-colors flex items-center gap-2 shadow-lg shadow-blue-600/30"
                    >
                        <CheckCircle size={16} />
                        {isSubmitting
                        ? t('common.saving')
                        : t('work_order.generate')}
                    </button>
                </div>

            </div>
        </div>
    );
};

export default PrepararOrdenModal;

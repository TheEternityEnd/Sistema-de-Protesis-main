import React, { useState } from 'react';
import { X, CheckCircle, Calendar, FileText, Package } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import CamposEvaluacion from './CamposEvaluacion';
import { catalogo, crearMateriales, normalizarDatos, validarDatos, valorCampo } from './evaluacion-opciones';

const getLocalYMD = (dateVal) => {
    if (!dateVal) return '';
    if (typeof dateVal === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateVal)) {
        return dateVal;
    }
    const fecha = new Date(dateVal);
    if (Number.isNaN(fecha.getTime())) return '';
    return fecha.getFullYear() + '-' +
        String(fecha.getMonth() + 1).padStart(2, '0') + '-' +
        String(fecha.getDate()).padStart(2, '0');
};

const ConcluirPacienteModal = ({ isOpen, onClose, onSave, paciente, isSubmitting }) => {
    const { t } = useTranslation();
    const [formData, setFormData] = useState({
        materiales: paciente?.materiales || '',
        fecha_diseno: paciente?.fecha_aprobacion 
            ? getLocalYMD(paciente.fecha_aprobacion)
            : paciente?.fecha_diseno 
                ? getLocalYMD(paciente.fecha_diseno)
                : paciente?.fecha_registro
                    ? getLocalYMD(paciente.fecha_registro)
                    : getLocalYMD(new Date()),
        fecha_entrega: paciente?.fecha_entrega 
            ? getLocalYMD(paciente.fecha_entrega)
            : getLocalYMD(new Date()),
        observaciones: paciente?.observaciones || ''
    });

    const [materialesOpciones, setMaterialesOpciones] = useState(() => crearMateriales(paciente?.materiales || ''));
const [errorMateriales, setErrorMateriales] = useState('');

    if (!isOpen) return null;

    const handleInputChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        const problema = validarDatos(materialesOpciones, ['cierre']);
        if (problema) { setErrorMateriales(problema.mensaje); return; }
        const datos = normalizarDatos(materialesOpciones, ['cierre']);
        const campo = catalogo.campos.find(c => c.id === 'materiales_usados');
        const materiales = valorCampo(campo, datos.materiales_usados);
        if (!materiales) { setErrorMateriales('Selecciona o especifica los materiales utilizados.'); return; }
        onSave({ ...formData, materiales });
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
            <div className="bg-white rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
                {/* Header */}
                <div className="bg-gradient-to-r from-teal-500 to-blue-500 p-6 flex justify-between items-center text-white shrink-0">
                    <div>
                        <h2 className="text-2xl font-bold">{t('details.conclude.title', 'Concluir Prótesis')}</h2>
                        <p className="text-teal-50 text-sm font-medium opacity-90">{t('details.conclude.subtitle', 'Finalizar el proceso de entrega')}</p>
                    </div>
                    <button onClick={onClose} className="p-2 hover:bg-white/20 rounded-full transition-colors">
                        <X size={24} />
                    </button>
                </div>

                {/* Body */}
                <div className="p-8 overflow-y-auto">
                    <form id="concluir-form" onSubmit={handleSubmit} className="space-y-6">
                        
                        {/* Materiales */}
                        <div className="space-y-3">
<CamposEvaluacion grupo="cierre" value={materialesOpciones} onChange={datos => { setMaterialesOpciones(datos); setErrorMateriales(''); }} />
{errorMateriales && <p role="alert" className="text-sm text-red-600">{errorMateriales}</p>}
</div>

                        {/* Fechas */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div className="bg-slate-50 p-5 rounded-2xl border border-slate-100">
                                <label className="flex items-center gap-2 text-xs font-bold text-slate-500 tracking-widest uppercase mb-4">
                                    <Calendar size={16} className="text-teal-500" /> 
                                    {t('details.conclude.start_date')}
                                </label>
                                <input 
                                    type="date" 
                                    name="fecha_diseno" 
                                    value={formData.fecha_diseno} 
                                    readOnly
                                    className="w-full bg-slate-100 border border-slate-200 rounded-xl p-3 text-sm font-bold text-slate-500 outline-none cursor-not-allowed" 
                                    required 
                                />
                            </div>
                            <div className="bg-slate-50 p-5 rounded-2xl border border-slate-100">
                                <label className="flex items-center gap-2 text-xs font-bold text-slate-500 tracking-widest uppercase mb-4">
                                    <Calendar size={16} className="text-blue-500" /> 
                                    {t('details.conclude.delivery_date', 'Fecha de Entrega')}
                                </label>
                                <input 
                                    type="date" 
                                    name="fecha_entrega" 
                                    value={formData.fecha_entrega} 
                                    onChange={handleInputChange} 
                                    className="w-full bg-white border border-slate-200 rounded-xl p-3 text-sm font-bold focus:border-blue-500 outline-none" 
                                    required 
                                />
                            </div>
                        </div>

                        {/* Observaciones */}
                        <div className="bg-slate-50 p-5 rounded-2xl border border-slate-100">
                            <label className="flex items-center gap-2 text-xs font-bold text-slate-500 tracking-widest uppercase mb-4">
                                <FileText size={16} className="text-slate-500" /> 
                                {t('details.conclude.observations', 'Observaciones del Especialista')}
                            </label>
                            <textarea 
                                name="observaciones" 
                                value={formData.observaciones} 
                                onChange={handleInputChange} 
                                placeholder={t('details.conclude.observations_placeholder', 'Notas finales sobre la adaptación, uso...')} 
                                className="w-full bg-white border border-slate-200 rounded-xl p-4 text-sm font-bold h-24 resize-none focus:border-teal-500 outline-none" 
                            ></textarea>
                        </div>

                    </form>
                </div>

                {/* Footer */}
                <div className="bg-slate-50 p-6 border-t border-slate-100 flex justify-end gap-3 shrink-0">
                    <button 
                        type="button" 
                        onClick={onClose} 
                        className="px-6 py-3 rounded-xl font-bold text-slate-500 hover:bg-slate-200 transition-colors"
                    >
                        {t('common.cancel', 'Cancelar')}
                    </button>
                    <button 
                        type="submit" 
                        form="concluir-form"
                        disabled={isSubmitting}
                        className="px-6 py-3 rounded-xl font-bold text-white bg-teal-500 hover:bg-teal-600 disabled:opacity-70 transition-colors flex items-center gap-2 shadow-lg shadow-teal-500/30"
                    >
                        <CheckCircle size={18} />
                        {isSubmitting ? t('common.saving', 'Guardando...') : t('details.conclude.save', 'Guardar y Concluir')}
                    </button>
                </div>

            </div>
        </div>
    );
};

export default ConcluirPacienteModal;

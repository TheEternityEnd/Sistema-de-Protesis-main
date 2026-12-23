import { useTranslation } from 'react-i18next';
import { catalogo, camposDe, opcionesDe } from './evaluacion-opciones';

export default function CamposEvaluacion({ grupo, value, onChange }) {
    const { i18n } = useTranslation();
    const idioma = i18n.resolvedLanguage?.startsWith('en') ? 1 : 0;
    const etiqueta = labels => labels[idioma] || labels[0];
    const titulo = catalogo.grupos.find(g => g.id === grupo);
    const estilo = 'w-full rounded-2xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700 focus:border-teal-500 focus:outline-none';

    function actualizar(campo, cambios) {
        const previo = value[campo.id] || { valor: campo.tipo === 'varios' ? [] : '', otro: '' };
        onChange({ ...value, [campo.id]: { ...previo, ...cambios } });
    }

    function marcar(campo, id, activo) {
        let seleccion = value[campo.id]?.valor || [];
        if (activo) {
            seleccion = (campo.exclusivos || []).includes(id)
                ? [id]
                : [...seleccion.filter(v => !(campo.exclusivos || []).includes(v)), id];
        } else {
            seleccion = seleccion.filter(v => v !== id);
        }
        actualizar(campo, { valor: seleccion });
    }

    return (
        <fieldset className="space-y-5 rounded-3xl border border-slate-200 bg-white p-5">
            <legend className="px-2 text-sm font-bold text-teal-700">
                {etiqueta(titulo.titulo)}
            </legend>
            {camposDe([grupo]).map(campo => {
                const id = 'captura-' + campo.id;
                const dato = value[campo.id] || { valor: campo.tipo === 'varios' ? [] : '', otro: '' };
                const tieneOtro = Array.isArray(dato.valor)
                    ? dato.valor.includes('__otro__')
                    : dato.valor === '__otro__';
                
                const opciones = campo.tipo === 'varios' ? opcionesDe(campo) : [];

const seleccionVisible = opciones
    .filter(opcion => (dato.valor || []).includes(opcion[0]))
    .map(opcion => opcion[idioma + 1])
    .join(', ');

const listaOpciones = campo.tipo === 'varios' ? (
    <div
        className="grid gap-2 sm:grid-cols-2"
        role="group"
        aria-label={etiqueta(campo.titulo)}
    >
        {opciones.map(opcion => (
            <label
                key={opcion[0]}
                className="flex cursor-pointer items-start gap-2 rounded-xl border border-slate-200 p-3 text-sm text-slate-700"
            >
                <input
                    type="checkbox"
                    checked={(dato.valor || []).includes(opcion[0])}
                    onChange={e => marcar(campo, opcion[0], e.target.checked)}
                    className="mt-0.5 accent-teal-600"
                />
                {opcion[idioma + 1]}
            </label>
        ))}
    </div>
) : null;    
                
                return (
                    <div key={campo.id} className="space-y-2">
                        <label htmlFor={campo.tipo === 'varios' ? undefined : id}
                            className="block text-xs font-bold text-slate-600">
                            {etiqueta(campo.titulo)}
                        </label>
                       {campo.tipo === 'varios' ? (
    campo.id === 'diagnosticos' ? (
        <details className="rounded-2xl border border-slate-200">
            <summary className="cursor-pointer rounded-2xl bg-slate-50 p-3 text-sm text-slate-700">
                {seleccionVisible || (idioma
                    ? 'Select one or more diagnoses'
                    : 'Selecciona uno o varios diagnósticos')}
            </summary>

            <div className="max-h-64 overflow-y-auto p-3">
                {listaOpciones}
            </div>
        </details>
    ) : listaOpciones
) : campo.tipo === 'uno' ? (
                            <select id={id} className={estilo} value={dato.valor || ''}
                                onChange={e => actualizar(campo, { valor: e.target.value })}>
                                <option value="">{idioma ? 'Select an option' : 'Selecciona una opción'}</option>
                                {opcionesDe(campo).map(opcion => (
                                    <option key={opcion[0]} value={opcion[0]}>{opcion[idioma + 1]}</option>
                                ))}
                            </select>
                        ) : campo.tipo === 'texto' ? (
                            <textarea id={id} className={estilo} rows={3} maxLength={10000}
                                value={dato.valor || ''}
                                onChange={e => actualizar(campo, { valor: e.target.value })} />
                        ) : (
                            <div className="flex gap-2">
                                <input id={id} className={estilo}
                                    type={campo.tipo === 'fecha' ? 'date' : 'number'}
                                    inputMode={campo.tipo === 'numero' ? 'decimal' : undefined}
                                    step={campo.tipo === 'numero' ? 'any' : undefined}
                                    min={campo.tipo === 'numero' ? '0' : undefined}
                                    value={dato.valor || ''}
                                    onChange={e => actualizar(campo, { valor: e.target.value })} />
                                {campo.tipo === 'numero' && (
                                    <select aria-label={idioma ? 'Unit for ' + etiqueta(campo.titulo) : 'Unidad de ' + etiqueta(campo.titulo)}
                                        className="rounded-xl border border-slate-200 bg-white px-3 text-sm"
                                        value={dato.unidad || campo.unidad}
                                        onChange={e => actualizar(campo, { unidad: e.target.value })}>
                                        {campo.unidades.map(unidad => <option key={unidad} value={unidad}>{unidad}</option>)}
                                    </select>
                                )}
                            </div>
                        )}
                        {tieneOtro && (
                            <div>
                                <label htmlFor={id + '-otro'} className="mb-1 block text-xs font-semibold text-teal-700">
                                    {idioma ? 'Specify Other' : 'Otro (especificar)'}
                                </label>
                                <input id={id + '-otro'} className={estilo} maxLength={1000}
                                    value={dato.otro || ''}
                                    onChange={e => actualizar(campo, { otro: e.target.value })} />
                            </div>
                        )}
                    </div>
                );
            })}
        </fieldset>
    );
}
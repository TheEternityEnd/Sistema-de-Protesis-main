import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import axios from 'axios';
import Swal from 'sweetalert2';
import { UserPlus, Edit3, Shield, Mail, MapPin, X } from 'lucide-react';

const FORM_INICIAL = {
    nombre_usuario: '',
    correo: '',
    rol_protesis: 'protesis_ayudante',
    sede: 'Centro Comunitario',
    password: '',
    activo: true
};

export default function Colaboradores({ onNavigate, currentUser = null }) {
    const { i18n } = useTranslation();
    const ingles = i18n.resolvedLanguage?.startsWith('en');
    const texto = (es, en) => (ingles ? en : es);

    const [colaboradores, setColaboradores] = useState([]);
    const [pacientes, setPacientes] = useState([]);
    const [cargando, setCargando] = useState(true);
    const [error, setError] = useState(false);
    const [requierePermisosPublic, setRequierePermisosPublic] = useState(false);
    const [esAdmin, setEsAdmin] = useState(Boolean(currentUser?.es_admin));

    const [modalAbierto, setModalAbierto] = useState(false);
    const [usuarioEditando, setUsuarioEditando] = useState(null);
    const [form, setForm] = useState(FORM_INICIAL);
    const [guardando, setGuardando] = useState(false);
    const [errorForm, setErrorForm] = useState('');

    const cargar = useCallback(async () => {
        try {
            const [cuentas, registros] = await Promise.all([
                axios.get('/api/protesis/colaboradores'),
                axios.get('/api/protesis/pacientes')
            ]);

            const dataCuentas = cuentas.data;
            if (Array.isArray(dataCuentas)) {
                setColaboradores(dataCuentas);
                setRequierePermisosPublic(false);
            } else {
                setColaboradores(Array.isArray(dataCuentas?.colaboradores) ? dataCuentas.colaboradores : []);
                setRequierePermisosPublic(Boolean(dataCuentas?.requiere_permisos_public));
                if (typeof dataCuentas?.es_admin === 'boolean') {
                    setEsAdmin(dataCuentas.es_admin);
                }
            }

            setPacientes(Array.isArray(registros.data) ? registros.data : []);
            setError(false);
        } catch {
            setError(true);
        } finally {
            setCargando(false);
        }
    }, []);

    useEffect(() => {
        let activo = true;
        let consultando = false;

        async function refrescar() {
            if (consultando || modalAbierto || !activo) return;
            consultando = true;
            await cargar();
            consultando = false;
        }

        refrescar();
        const intervalo = setInterval(refrescar, 5000);

        return () => {
            activo = false;
            clearInterval(intervalo);
        };
    }, [cargar, modalAbierto]);

    function abrirCrear() {
        setUsuarioEditando(null);
        setForm(FORM_INICIAL);
        setErrorForm('');
        setModalAbierto(true);
    }

    function abrirEditar(persona) {
        setUsuarioEditando(persona);
        setForm({
            nombre_usuario: persona.nombre_usuario || persona.nombre || '',
            correo: persona.correo || '',
            rol_protesis:
                persona.rol_protesis === 'protesis_administrador' || persona.es_admin_global
                    ? 'protesis_administrador'
                    : 'protesis_ayudante',
            sede: persona.sede || 'Centro Comunitario',
            password: '',
            activo: persona.activo !== false
        });
        setErrorForm('');
        setModalAbierto(true);
    }

    function cerrarModal() {
        if (guardando) return;
        setModalAbierto(false);
        setUsuarioEditando(null);
        setErrorForm('');
    }

    async function guardarUsuario(evento) {
        evento.preventDefault();
        if (guardando) return;
        setErrorForm('');

        const nombre = form.nombre_usuario.trim();
        const correo = form.correo.trim().toLowerCase();
        const sede = form.sede.trim() || 'Centro Comunitario';

        if (nombre.length < 2) {
            setErrorForm(texto('Escribe un nombre de usuario de al menos 2 caracteres.', 'Enter a username of at least 2 characters.'));
            return;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) {
            setErrorForm(texto('Escribe un correo electrónico válido.', 'Enter a valid email address.'));
            return;
        }
        if (!usuarioEditando && form.password && form.password.length < 8) {
            setErrorForm(texto('La contraseña debe tener al menos 8 caracteres.', 'Password must be at least 8 characters.'));
            return;
        }
        if (usuarioEditando && form.password && form.password.length < 8) {
            setErrorForm(texto('La nueva contraseña debe tener al menos 8 caracteres.', 'New password must be at least 8 characters.'));
            return;
        }

        setGuardando(true);
        try {
            const payload = {
                nombre_usuario: nombre,
                correo,
                rol_protesis: form.rol_protesis,
                sede
            };

            if (form.password) {
                payload.password = form.password;
            }
            if (usuarioEditando) {
                payload.activo = form.activo;
            }

            const respuesta = usuarioEditando
                ? await axios.put(`/api/protesis/colaboradores/${usuarioEditando.id}`, payload)
                : await axios.post('/api/protesis/colaboradores', payload);

            setModalAbierto(false);
            setUsuarioEditando(null);
            await cargar();

            Swal.fire({
                icon: 'success',
                title: usuarioEditando
                    ? texto('Usuario actualizado', 'User updated')
                    : texto('Usuario guardado', 'User saved'),
                text: respuesta.data?.message || '',
                timer: 2200,
                showConfirmButton: false
            });
        } catch (err) {
            setErrorForm(
                err.response?.data?.error ||
                err.message ||
                texto('No se pudo guardar el usuario.', 'Could not save the user.')
            );
        } finally {
            setGuardando(false);
        }
    }

    const etiquetaRol = (persona) => {
        if (persona.es_admin_global) {
            return {
                label: texto('Administrador global', 'Global admin'),
                cls: 'bg-indigo-50 text-indigo-700 border-indigo-200'
            };
        }
        if (persona.rol_protesis === 'protesis_administrador') {
            return {
                label: texto('Administrador', 'Administrator'),
                cls: 'bg-teal-50 text-teal-700 border-teal-200'
            };
        }
        if (persona.rol_protesis === 'protesis_ayudante') {
            return {
                label: texto('Usuario normal', 'Regular user'),
                cls: 'bg-slate-100 text-slate-700 border-slate-200'
            };
        }
        return {
            label: persona.rol || texto('Acceso al módulo', 'Module access'),
            cls: 'bg-slate-100 text-slate-600 border-slate-200'
        };
    };

    const coincideAutor = (paciente, persona) => {
        const reg = paciente.registrado_por;
        if (!reg) return false;
        if (persona.id !== null && persona.id !== undefined && reg.id === persona.id) {
            return true;
        }
        if (
            persona.correo &&
            reg.correo &&
            String(reg.correo).toLowerCase() === String(persona.correo).toLowerCase()
        ) {
            return true;
        }
        return Boolean(
            persona.usuario &&
            reg.usuario &&
            String(reg.usuario).toLowerCase() === String(persona.usuario).toLowerCase()
        );
    };

    const esMiCuenta =
        usuarioEditando &&
        currentUser?.id !== null &&
        currentUser?.id !== undefined &&
        Number(usuarioEditando.id) === Number(currentUser.id);

    return (
        <div className="p-6 md:p-8 max-w-6xl mx-auto">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                <div>
                    <h1 className="text-2xl font-bold text-slate-800">
                        {texto('Colaboradores y Accesos', 'Collaborators & Access')}
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        {texto(
                            'Usuarios reales del Sistema Integral con acceso al módulo de Prótesis y pacientes que registró cada uno.',
                            'Sistema Integral users with access to Prosthetics and patients registered by each one.'
                        )}
                    </p>
                </div>

                {esAdmin && !requierePermisosPublic && (
                    <button
                        type="button"
                        onClick={abrirCrear}
                        className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-teal-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
                    >
                        <UserPlus size={16} />
                        {texto('Nuevo usuario', 'New user')}
                    </button>
                )}
            </div>

            {error && (
                <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                    {texto(
                        'No se pudo actualizar la información. Se volverá a intentar.',
                        'Could not update the information. Retrying shortly.'
                    )}
                </p>
            )}

            {cargando ? (
                <div className="grid gap-4 md:grid-cols-2">
                    {[1, 2].map(n => (
                        <div key={n} className="h-44 rounded-2xl border border-slate-200 bg-white animate-pulse" />
                    ))}
                </div>
            ) : colaboradores.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                    {texto(
                        'Todavía no hay colaboradores registrados.',
                        'No collaborators found yet.'
                    )}
                </div>
            ) : (
                <div className="grid gap-4 md:grid-cols-2">
                    {colaboradores.map((persona, indice) => {
                        const registrados = pacientes.filter(paciente => coincideAutor(paciente, persona));
                        const badgeRol = etiquetaRol(persona);

                        return (
                            <section
                                key={persona.id ?? `${persona.correo || persona.usuario}-${indice}`}
                                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col justify-between"
                            >
                                <div>
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <h2 className="text-lg font-bold text-slate-800 truncate">
                                                    {persona.nombre}
                                                </h2>
                                                <span
                                                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                                                        persona.activo === false
                                                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                                                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                                    }`}
                                                >
                                                    {persona.activo === false
                                                        ? texto('Inactivo', 'Inactive')
                                                        : texto('Activo', 'Active')}
                                                </span>
                                            </div>

                                            <div className="mt-1 space-y-0.5 text-xs text-slate-500">
                                                {persona.correo ? (
                                                    <p className="flex items-center gap-1.5 truncate">
                                                        <Mail size={12} className="shrink-0 text-slate-400" />
                                                        {persona.correo}
                                                    </p>
                                                ) : persona.usuario ? (
                                                    <p>@{persona.usuario}</p>
                                                ) : null}

                                                {persona.sede && (
                                                    <p className="flex items-center gap-1.5 truncate">
                                                        <MapPin size={12} className="shrink-0 text-slate-400" />
                                                        {persona.sede}
                                                    </p>
                                                )}
                                            </div>
                                        </div>

                                        {esAdmin && !requierePermisosPublic && (
                                            <button
                                                type="button"
                                                onClick={() => abrirEditar(persona)}
                                                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:border-teal-300 hover:bg-teal-50 hover:text-teal-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
                                            >
                                                <Edit3 size={13} />
                                                {texto('Editar', 'Edit')}
                                            </button>
                                        )}
                                    </div>

                                    <div className="mt-3 flex flex-wrap gap-1.5">
                                        <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badgeRol.cls}`}>
                                            <Shield size={11} />
                                            {badgeRol.label}
                                        </span>

                                        {(persona.otros_roles || []).map(otro => (
                                            <span
                                                key={otro}
                                                className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-500"
                                            >
                                                {otro}
                                            </span>
                                        ))}
                                    </div>

                                    <p className="mt-4 font-semibold text-sm text-teal-700">
                                        {texto('Pacientes registrados', 'Patients registered')}: {registrados.length}
                                    </p>

                                    {registrados.length === 0 ? (
                                        <p className="mt-1.5 text-xs text-slate-400">
                                            {texto('Aún no ha registrado pacientes.', 'Has not registered any patients yet.')}
                                        </p>
                                    ) : (
                                        <ul className="mt-2.5 max-h-52 space-y-2 overflow-y-auto pr-1">
                                            {registrados.map(paciente => (
                                                <li key={paciente.id}>
                                                    <button
                                                        type="button"
                                                        onClick={() => onNavigate('detalle-paciente', paciente)}
                                                        className="w-full rounded-xl bg-slate-50 p-3 text-left hover:bg-teal-50 transition"
                                                    >
                                                        <p className="font-medium text-sm text-slate-800">
                                                            {paciente.nombre_completo}
                                                        </p>
                                                        <p className="text-xs text-slate-500">
                                                            {new Date(paciente.fecha_registro).toLocaleString(
                                                                ingles ? 'en-US' : 'es-MX'
                                                            )}
                                                        </p>
                                                    </button>
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                </div>
                            </section>
                        );
                    })}
                </div>
            )}

            {modalAbierto && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
                    onClick={cerrarModal}
                >
                    <div
                        role="dialog"
                        aria-modal="true"
                        className="w-full max-w-lg rounded-3xl bg-white p-6 md:p-7 shadow-2xl border border-slate-100"
                        onClick={e => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between mb-5">
                            <div>
                                <h2 className="text-xl font-bold text-slate-800">
                                    {usuarioEditando
                                        ? texto('Modificar usuario', 'Edit user')
                                        : texto('Agregar usuario al módulo', 'Add user to module')}
                                </h2>
                                <p className="text-xs text-slate-500 mt-0.5">
                                    {texto(
                                        'Acceso conectado con correo y contraseña del Sistema Integral.',
                                        'Access linked to Sistema Integral email and password.'
                                    )}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={cerrarModal}
                                className="rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                                aria-label={texto('Cerrar', 'Close')}
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <form onSubmit={guardarUsuario} className="space-y-4">
                            <div>
                                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                                    {texto('Nombre de usuario', 'Username')} *
                                </label>
                                <input
                                    type="text"
                                    required
                                    minLength={2}
                                    maxLength={120}
                                    value={form.nombre_usuario}
                                    onChange={e => setForm(prev => ({ ...prev, nombre_usuario: e.target.value }))}
                                    disabled={guardando}
                                    placeholder={texto('Ej. Dra. Laura Pérez', 'e.g. Dr. Laura Perez')}
                                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 focus:border-teal-500 focus:bg-white focus:outline-none"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                                    {texto('Correo electrónico', 'Email')} *
                                </label>
                                <input
                                    type="email"
                                    required
                                    maxLength={150}
                                    value={form.correo}
                                    onChange={e => setForm(prev => ({ ...prev, correo: e.target.value }))}
                                    disabled={guardando}
                                    placeholder="usuario@centrocomunitario.org"
                                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 focus:border-teal-500 focus:bg-white focus:outline-none"
                                />
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                                        {texto('Rol en Prótesis', 'Prosthetics role')} *
                                    </label>
                                    <select
                                        value={form.rol_protesis}
                                        onChange={e => setForm(prev => ({ ...prev, rol_protesis: e.target.value }))}
                                        disabled={guardando}
                                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 focus:border-teal-500 focus:bg-white focus:outline-none"
                                    >
                                        <option value="protesis_ayudante">
                                            {texto('Usuario normal', 'Regular user')}
                                        </option>
                                        <option value="protesis_administrador">
                                            {texto('Administrador', 'Administrator')}
                                        </option>
                                    </select>
                                </div>

                                <div>
                                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                                        {texto('Sede', 'Location')}
                                    </label>
                                    <input
                                        type="text"
                                        maxLength={120}
                                        value={form.sede}
                                        onChange={e => setForm(prev => ({ ...prev, sede: e.target.value }))}
                                        disabled={guardando}
                                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 focus:border-teal-500 focus:bg-white focus:outline-none"
                                    />
                                </div>
                            </div>

                            {(usuarioEditando?.es_admin_global || (usuarioEditando?.otros_roles || []).length > 0) && (
                                <p className="rounded-xl border border-indigo-100 bg-indigo-50 px-3.5 py-2 text-xs text-indigo-800">
                                    {texto(
                                        'Este usuario tiene accesos globales o en otros módulos del Sistema Integral; sus otros permisos se conservarán intactos al guardar.',
                                        'This user has global or other module roles in Sistema Integral; their other permissions will be preserved.'
                                    )}
                                </p>
                            )}

                            <div>
                                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                                    {usuarioEditando
                                        ? texto('Nueva contraseña (opcional)', 'New password (optional)')
                                        : texto('Contraseña (obligatoria solo si el correo es nuevo)', 'Password (required only for new emails)')}
                                </label>
                                <input
                                    type="password"
                                    minLength={8}
                                    maxLength={72}
                                    value={form.password}
                                    onChange={e => setForm(prev => ({ ...prev, password: e.target.value }))}
                                    disabled={guardando}
                                    placeholder={
                                        usuarioEditando
                                            ? texto('Dejar vacío para mantener la actual', 'Leave blank to keep current password')
                                            : texto('Mínimo 8 caracteres (vacío si ya existe en el portal)', 'Min 8 characters (blank if already in portal)')
                                    }
                                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 focus:border-teal-500 focus:bg-white focus:outline-none"
                                />
                            </div>

                            {usuarioEditando && (
                                <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={form.activo}
                                        disabled={guardando || esMiCuenta}
                                        onChange={e => setForm(prev => ({ ...prev, activo: e.target.checked }))}
                                        className="h-4 w-4 rounded accent-teal-600"
                                    />
                                    <span>{texto('Cuenta activa', 'Active account')}</span>
                                    {esMiCuenta && (
                                        <span className="text-xs text-slate-400">
                                            ({texto('no puedes desactivar tu propia sesión', 'cannot disable your own account')})
                                        </span>
                                    )}
                                </label>
                            )}

                            {errorForm && (
                                <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
                                    {errorForm}
                                </p>
                            )}

                            <div className="flex justify-end gap-3 pt-2">
                                <button
                                    type="button"
                                    onClick={cerrarModal}
                                    disabled={guardando}
                                    className="rounded-xl bg-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-200"
                                >
                                    {texto('Cancelar', 'Cancel')}
                                </button>
                                <button
                                    type="submit"
                                    disabled={guardando}
                                    className="rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-700 disabled:opacity-50"
                                >
                                    {guardando
                                        ? texto('Guardando...', 'Saving...')
                                        : usuarioEditando
                                            ? texto('Guardar cambios', 'Save changes')
                                            : texto('Guardar usuario', 'Save user')}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}

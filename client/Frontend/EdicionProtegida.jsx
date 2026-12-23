import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import axios from 'axios';
import NuevaEvaluacion from './NuevaEvaluacion';

export default function EdicionProtegida({
    pacienteAEditar = null,
    onNavigate,
    isModal = false,
    renderFormulario = null
}) {
    const { i18n } = useTranslation();
    const ingles = i18n.resolvedLanguage?.startsWith('en');
    const texto = (es, en) => ingles ? en : es;

    const pacienteId = pacienteAEditar?.id;

    const liberarRef = useRef(async () => {});

    const [permiso, setPermiso] = useState(null);
    const [problema, setProblema] = useState(null);

    useEffect(() => {
        if (!pacienteId) return;

        let activo = true;
        let token = null;
        let intervalo = null;
        let renovando = false;

        const ruta = `/api/protesis/pacientes/${pacienteId}/bloqueo`;

        setPermiso(null);
        setProblema(null);

        async function liberar() {
    // Detiene la renovación automática del permiso.
    clearInterval(intervalo);

    // Si no tenemos permiso, no hay nada que liberar.
    if (!token) return;

    // Conserva la clave que debemos enviar al servidor.
    const tokenAnterior = token;

    // Evita intentar liberar dos veces el mismo permiso.
    token = null;

    // Solicita al servidor liberar el bloqueo y espera su respuesta.
    await axios.delete(ruta, {
        headers: {
            'X-Edicion-Token': tokenAnterior
        },
        timeout: 10000
    }).catch(() => {
        // Si falla la conexión, el bloqueo vencerá solo.
    });
}

// Guarda la función real en la referencia.
liberarRef.current = liberar;

        async function renovar() {
            if (!activo || !token || renovando) return;
            renovando = true;

            try {
                await axios.post(
                    `${ruta}/renovar`,
                    {},
                    {
                        headers: {
                            'X-Edicion-Token': token
                        },
                        timeout: 10000
                    }
                );
            } catch {
                if (activo && token) {
                    clearInterval(intervalo);
                    setPermiso(null);
                    setProblema({ tipo: 'perdido' });
                    liberar();
                }
            } finally {
                renovando = false;
            }
        }

        // Evita solicitudes duplicadas durante el inicio de React.
        const inicio = setTimeout(async () => {
            try {
                const respuesta = await axios.post(ruta, {});

                token = respuesta.data.token;

                if (!activo) {
                    liberar();
                    return;
                }

                setPermiso({
                    token,
                    paciente: respuesta.data.paciente
                });

                intervalo = setInterval(renovar, 20000);
            } catch (error) {
                if (!activo) return;

                if (error.response?.status === 401) {
                    const esLocal = import.meta.env.DEV && ['localhost', '127.0.0.1'].includes(window.location.hostname);
                    window.location.href = esLocal ? '/api/protesis/auto-login' : '/';
                    return;
                }

                setProblema({
                    tipo: error.response?.status === 423
                        ? 'ocupado'
                        : error.response?.status === 401
                            ? 'sesion'
                            : 'conexion',
                    nombre:
                        error.response?.data?.colaborador?.nombre
                });
            }
        }, 0);

        return () => {
            activo = false;
            clearTimeout(inicio);
            clearInterval(intervalo);
            liberar();
        };
    }, [pacienteId]);

    const presentarAviso = contenido => renderFormulario ? (
    <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
        role="dialog"
        aria-modal="true"
        aria-label={texto('Permiso de edición', 'Editing permission')}
    >
        <div className="w-full max-w-lg rounded-3xl bg-white shadow-xl">
            {contenido}
        </div>
    </div>
) : contenido;
    
    if (!pacienteAEditar) {
    if (renderFormulario) {
        return renderFormulario({
            paciente: pacienteAEditar,
            tokenEdicion: null,
            liberarEdicion: async () => {}
        });
    }

    return (
        <NuevaEvaluacion
            onNavigate={onNavigate}
            pacienteAEditar={pacienteAEditar}
            isModal={isModal}
        />
    );
}

    if (problema) {
        return presentarAviso(
            <div role="alert" className="p-8 text-center">
                <h2 className="text-xl font-bold text-slate-800">
                    {texto(
                        'Edición no disponible',
                        'Editing unavailable'
                    )}
                </h2>

                <p className="mt-4 text-slate-600">
                    {problema.tipo === 'ocupado'
                        ? texto(
                            `${problema.nombre || 'Otra persona'} está modificando este paciente. Espera a que termine.`,
                            `${problema.nombre || 'Another person'} is editing this patient. Please wait until they finish.`
                        )
                        : problema.tipo === 'sesion'
                        ? texto(
                            'Tu sesión expiró. Inicia sesión nuevamente para continuar.',
                            'Your session expired. Please sign in again to continue.'
                        )
                        : problema.tipo === 'perdido'
                        ? texto(
                            'Se perdió el permiso de edición. Cierra el formulario y vuelve a pulsar Modificar para cargar los datos actuales.',
                            'Editing permission was lost. Close this form and click Edit again to load the current information.'
                        )
                        : texto(
                            'No se pudo obtener el permiso. Comprueba la conexión, cierra el formulario e inténtalo otra vez.',
                            'Could not obtain editing permission. Check your connection, close this form and try again.'
                        )}
                </p>

                <button
                    type="button"
                    onClick={() => onNavigate('detalle-paciente')}
                    className="mt-6 rounded-xl bg-teal-600 px-5 py-3 font-semibold text-white"
                >
                    {texto('Volver al expediente', 'Back to patient record')}
                </button>
            </div>
        );
    }

    if (!permiso) {
        return presentarAviso(
            <div className="p-8 text-center text-slate-600">
                {texto(
                    'Comprobando si el paciente está disponible...',
                    'Checking whether the patient is available...'
                )}
            </div>
        );
    }

    if (renderFormulario) {
    return renderFormulario({
        paciente: permiso.paciente,
        tokenEdicion: permiso.token,
        liberarEdicion: () => liberarRef.current()
    });
}

    return (
        <NuevaEvaluacion
            onNavigate={onNavigate}
            pacienteAEditar={permiso.paciente}
            tokenEdicion={permiso.token}
            isModal={isModal}
        />
    );
}
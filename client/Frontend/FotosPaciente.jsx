import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import axios from 'axios';

export default function FotosPaciente({
    pacienteId,
    tokenEdicion = null,
    categoria = 'perfil'
}) {
    const { i18n } = useTranslation();
    const ingles = i18n.resolvedLanguage?.startsWith('en');
    const texto = (es, en) => ingles ? en : es;

    const [fotos, setFotos] = useState([]);
    const [descripcion, setDescripcion] = useState('');
    const [guardando, setGuardando] = useState(false);
    const [error, setError] = useState('');
    const [mensaje, setMensaje] = useState('');

    const esPerfil = categoria === 'perfil';

    useEffect(() => {
        if (!pacienteId) return;

        let activo = true;
        let consultando = false;

        setFotos([]);
        setError('');
        setMensaje('');

        async function cargar() {
            if (consultando) return;
            consultando = true;

            try {
                const respuesta = await axios.get(
                    `/api/protesis/pacientes/${pacienteId}/fotos`
                );

                const lista = categoria === 'perfil'
                    ? respuesta.data.perfil
                        ? [respuesta.data.perfil]
                        : []
                    : respuesta.data.procedimiento || [];

                if (activo) setFotos(lista);
            } catch {
                if (activo) setError('carga');
            } finally {
                consultando = false;
            }
        }

        cargar();
        const intervalo = setInterval(cargar, 5000);

        return () => {
            activo = false;
            clearInterval(intervalo);
        };
    }, [pacienteId, categoria]);

    async function adjuntar(evento) {
        const archivo = evento.target.files?.[0];
        evento.target.value = '';

        if (!archivo || guardando || !tokenEdicion) return;

        setError('');
        setMensaje('');

        if (!['image/jpeg', 'image/png', 'image/webp'].includes(archivo.type)) {
            setError('formato');
            return;
        }

        if (archivo.size > 5 * 1024 * 1024) {
            setError('tamano');
            return;
        }

        setGuardando(true);

        try {
            const imagen = await new Promise((resolve, reject) => {
                const lector = new FileReader();

                lector.onload = () => resolve(lector.result);
                lector.onerror = () => reject(
                    new Error('No se pudo leer la fotografía.')
                );

                lector.readAsDataURL(archivo);
            });

            const respuesta = await axios.post(
                `/api/protesis/pacientes/${pacienteId}/fotos`,
                {
                    categoria,
                    imagen,
                    descripcion
                },
                {
                    headers: {
                        'X-Edicion-Token': tokenEdicion
                    }
                }
            );

            const nuevaFoto = respuesta.data.foto;

            setFotos(actuales =>
                esPerfil ? [nuevaFoto] : [...actuales, nuevaFoto]
            );

            setDescripcion('');
            setMensaje('guardada');
        } catch (problema) {
            setError(
                problema.response?.status === 423
                    ? 'bloqueo'
                    : 'guardar'
            );
        } finally {
            setGuardando(false);
        }
    }

    const errores = {
        carga: texto(
            'No se pudieron cargar las fotografías.',
            'Could not load the photos.'
        ),
        formato: texto(
            'Selecciona una fotografía JPG, PNG o WebP.',
            'Choose a JPG, PNG or WebP photo.'
        ),
        tamano: texto(
            'La fotografía debe pesar como máximo 5 MB.',
            'The photo must be 5 MB or smaller.'
        ),
        bloqueo: texto(
            'Se perdió el permiso de edición. Cierra y vuelve a abrir Modificar.',
            'Editing permission was lost. Close this form and click Edit again.'
        ),
        guardar: texto(
            'No se pudo guardar la fotografía. Comprueba la conexión, el tamaño y el espacio disponible.',
            'Could not save the photo. Check the connection, file size and available storage.'
        )
    };

    return (
        <section className="my-5 rounded-2xl border border-slate-200 bg-white p-5">
            <h3 className="text-lg font-bold text-slate-800">
                {esPerfil
                    ? texto('Foto de perfil', 'Profile photo')
                    : texto('Fotos del procedimiento', 'Procedure photos')}
            </h3>

            {!pacienteId ? (
                <p className="mt-3 text-sm text-slate-500">
                    {texto(
                        'Primero registra al paciente. Después abre Modificar para agregar sus fotografías.',
                        'Register the patient first. Then click Edit to add photos.'
                    )}
                </p>
            ) : (
                <>
                    {tokenEdicion && (
                        <div className="mt-4 space-y-3">
                            <textarea
                                value={descripcion}
                                onChange={evento =>
                                    setDescripcion(evento.target.value)
                                }
                                maxLength={500}
                                disabled={guardando}
                                aria-label={texto(
                                    'Descripción de la fotografía',
                                    'Photo description'
                                )}
                                placeholder={texto(
                                    'Descripción opcional, antes de adjuntar la foto',
                                    'Optional description, before attaching the photo'
                                )}
                                className="w-full rounded-xl border border-slate-300 p-3 text-sm"
                            />

                            <div className="flex flex-wrap gap-3">
                                <label className="cursor-pointer rounded-xl bg-teal-600 px-4 py-2 text-white">
                                    {texto('Seleccionar foto', 'Choose photo')}
                                    <input
                                        type="file"
                                        accept="image/jpeg,image/png,image/webp"
                                        disabled={guardando}
                                        onChange={adjuntar}
                                        className="sr-only"
                                    />
                                </label>

                                <label className="cursor-pointer rounded-xl border border-teal-600 px-4 py-2 text-teal-700">
                                    {texto('Tomar foto', 'Take photo')}
                                    <input
                                        type="file"
                                        accept="image/jpeg,image/png,image/webp"
                                        capture="environment"
                                        disabled={guardando}
                                        onChange={adjuntar}
                                        className="sr-only"
                                    />
                                </label>
                            </div>

                            <p className="text-xs text-slate-500">
                                {texto(
                                    'La fotografía se guarda al seleccionarla. Máximo 5 MB. En celulares compatibles, Tomar foto abre la cámara.',
                                    'Photos are saved when selected. Maximum 5 MB. On supported phones, Take photo opens the camera.'
                                )}
                            </p>
                        </div>
                    )}

                    {guardando && (
                        <p className="mt-3 text-sm">
                            {texto('Guardando fotografía...', 'Saving photo...')}
                        </p>
                    )}

                    {error && (
                        <p role="alert" className="mt-3 text-sm text-red-600">
                            {errores[error]}
                        </p>
                    )}

                    {mensaje && (
                        <p role="status" className="mt-3 text-sm text-teal-700">
                            {texto('Fotografía guardada.', 'Photo saved.')}
                        </p>
                    )}

                    <div className="mt-4 grid gap-4 sm:grid-cols-2">
                        {fotos.map(foto => (
                            <figure
                                key={foto.id}
                                className="rounded-xl border border-slate-200 p-3"
                            >
                                <a
                                    href={foto.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                >
                                    <img
                                        src={foto.url}
                                        alt={foto.descripcion || texto(
                                            'Fotografía del paciente',
                                            'Patient photo'
                                        )}
                                        className="h-48 w-full rounded-lg object-contain"
                                    />
                                </a>

                                <figcaption className="mt-2 text-sm text-slate-600">
                                    <p className="whitespace-pre-wrap">
                                        {foto.descripcion}
                                    </p>
                                    <p>{foto.autor?.nombre}</p>
                                    <p className="text-xs">
                                        {new Date(foto.fecha).toLocaleString(
                                            ingles ? 'en-US' : 'es-MX'
                                        )}
                                    </p>
                                </figcaption>
                            </figure>
                        ))}
                    </div>
                </>
            )}
        </section>
    );
}
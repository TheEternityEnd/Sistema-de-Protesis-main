const { randomBytes } = require('node:crypto');

const DURACION_BLOQUEO = 90 * 1000;
const bloqueosEdicion = new Map();

function obtenerBloqueo(id) {
    const key = Number(id);
    const bloqueo = bloqueosEdicion.get(key);

    if (bloqueo && bloqueo.vence <= Date.now()) {
        bloqueosEdicion.delete(key);
        return null;
    }

    return bloqueo || null;
}

function adquirirBloqueo(id, sesionKey, colaborador) {
    const key = Number(id);
    const existente = obtenerBloqueo(key);

    if (existente) {
        return {
            conflicto: true,
            colaborador: existente.colaborador
        };
    }

    const bloqueo = {
        token: randomBytes(32).toString('hex'),
        sesion: sesionKey,
        colaborador,
        vence: Date.now() + DURACION_BLOQUEO
    };

    bloqueosEdicion.set(key, bloqueo);
    return { conflicto: false, bloqueo };
}

function renovarBloqueo(id, sesionKey, token) {
    const bloqueo = obtenerBloqueo(id);

    if (!bloqueo || bloqueo.sesion !== sesionKey || bloqueo.token !== token) {
        return { ok: false, colaborador: bloqueo?.colaborador || null };
    }

    bloqueo.vence = Date.now() + DURACION_BLOQUEO;
    return { ok: true, bloqueo };
}

function liberarBloqueo(id, sesionKey, token) {
    const key = Number(id);
    const bloqueo = obtenerBloqueo(key);

    if (bloqueo && bloqueo.sesion === sesionKey && bloqueo.token === token) {
        bloqueosEdicion.delete(key);
        return true;
    }

    return false;
}

function eliminarBloqueoForzado(id) {
    bloqueosEdicion.delete(Number(id));
}

function exigirBloqueoEdicion(req, res, next) {
    const bloqueo = obtenerBloqueo(req.params.id);
    const token = req.get('X-Edicion-Token');

    if (!bloqueo || bloqueo.sesion !== req.sesionKey || bloqueo.token !== token) {
        return res.status(423).json({
            error: 'Debes obtener el bloqueo antes de modificar.',
            colaborador: bloqueo?.colaborador || null
        });
    }

    next();
}

// Limpiar periódicamente bloqueos vencidos sin mantener vivo el proceso.
setInterval(() => {
    const ahora = Date.now();
    for (const [id, bloqueo] of bloqueosEdicion) {
        if (bloqueo.vence <= ahora) {
            bloqueosEdicion.delete(id);
        }
    }
}, 60 * 1000).unref();

module.exports = {
    DURACION_BLOQUEO,
    obtenerBloqueo,
    adquirirBloqueo,
    renovarBloqueo,
    liberarBloqueo,
    eliminarBloqueoForzado,
    exigirBloqueoEdicion
};

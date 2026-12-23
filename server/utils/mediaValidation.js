const MAX_FOTO_BYTES = 5 * 1024 * 1024;
const MAX_VOZ_BYTES = 12 * 1024 * 1024;

/**
 * Decodifica y valida un archivo en Data URL base64 (fotos o notas de voz)
 * comprobando firma binaria (magic bytes) y tamaño máximo.
 */
function decodeMedia(data, categoria) {
    const categoriasFotos = ['perfil', 'procedimiento', 'evidencia'];
    const categoriasValidas = [...categoriasFotos, 'voz'];

    if (!categoriasValidas.includes(categoria)) {
        throw new Error('Categoría de archivo inválida.');
    }

    const patron = /^data:([a-z0-9/+.-]+);base64,([A-Za-z0-9+/]+={0,2})$/;
    const resultado = typeof data === 'string' ? data.match(patron) : null;

    if (!resultado || resultado[2].length % 4 !== 0) {
        throw new Error(
            categoria === 'voz'
                ? 'Archivo inválido.'
                : 'Usa una fotografía JPG, PNG o WebP válida.'
        );
    }

    const mime = resultado[1];
    const contenidoBase64 = resultado[2];
    const esFoto = categoriasFotos.includes(categoria);
    const maxBytes = esFoto ? MAX_FOTO_BYTES : MAX_VOZ_BYTES;

    if (contenidoBase64.length > Math.ceil(maxBytes / 3) * 4) {
        throw new Error(
            esFoto
                ? 'La fotografía debe pesar como máximo 5 MB.'
                : 'El archivo debe pesar como máximo 12 MB.'
        );
    }

    const bytes = Buffer.from(contenidoBase64, 'base64');

    if (!bytes.length || bytes.length > maxBytes) {
        throw new Error(
            esFoto
                ? 'La fotografía debe pesar como máximo 5 MB.'
                : 'El archivo debe pesar como máximo 12 MB.'
        );
    }

    if (bytes.toString('base64') !== contenidoBase64) {
        throw new Error('El contenido del archivo está incompleto o dañado.');
    }

    const inicio = bytes.subarray(0, 32);
    let extension = null;

    if (esFoto) {
        if (
            mime === 'image/jpeg' &&
            inicio.length >= 3 &&
            inicio[0] === 0xff &&
            inicio[1] === 0xd8 &&
            inicio[2] === 0xff
        ) {
            extension = 'jpg';
        } else if (
            mime === 'image/png' &&
            inicio.length >= 8 &&
            inicio.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
        ) {
            extension = 'png';
        } else if (
            mime === 'image/webp' &&
            inicio.length >= 12 &&
            inicio.toString('ascii', 0, 4) === 'RIFF' &&
            inicio.toString('ascii', 8, 12) === 'WEBP'
        ) {
            extension = 'webp';
        }
    } else {
        if (
            mime === 'audio/webm' &&
            inicio.length >= 4 &&
            inicio.subarray(0, 4).equals(Buffer.from([26, 69, 223, 163]))
        ) {
            extension = 'webm';
        } else if (
            mime === 'audio/ogg' &&
            inicio.length >= 4 &&
            inicio.toString('ascii', 0, 4) === 'OggS'
        ) {
            extension = 'ogg';
        } else if (
            ['audio/mp4', 'audio/x-m4a'].includes(mime) &&
            inicio.length >= 8 &&
            inicio.toString('ascii', 4, 8) === 'ftyp'
        ) {
            extension = 'm4a';
        } else if (
            ['audio/wav', 'audio/x-wav'].includes(mime) &&
            inicio.length >= 12 &&
            inicio.toString('ascii', 0, 4) === 'RIFF' &&
            inicio.toString('ascii', 8, 12) === 'WAVE'
        ) {
            extension = 'wav';
        } else if (
            mime === 'audio/mpeg' &&
            (
                inicio.toString('ascii', 0, 3) === 'ID3' ||
                (inicio[0] === 255 && (inicio[1] & 224) === 224)
            )
        ) {
            extension = 'mp3';
        }
    }

    if (!extension) {
        throw new Error(
            categoria === 'voz'
                ? 'Usa un audio WebM, OGG, M4A, WAV o MP3 válido.'
                : 'Usa una fotografía JPG, PNG o WebP válida.'
        );
    }

    return {
        bytes,
        mime,
        ext: extension
    };
}

/**
 * Compatibilidad directa para validar imágenes JPG/PNG/WebP de hasta 5 MB.
 */
function validarFoto(imagen) {
    if (typeof imagen !== 'string') {
        throw new Error('Selecciona una fotografía.');
    }
    const { bytes, mime, ext } = decodeMedia(imagen, 'procedimiento');
    return { archivo: bytes, mime, ext };
}

module.exports = {
    decodeMedia,
    validarFoto,
    MAX_FOTO_BYTES,
    MAX_VOZ_BYTES,
    MAX_BYTES: MAX_VOZ_BYTES
};

const ROLES_PROTESIS = ['protesis_administrador', 'protesis_ayudante'];

function parseRoles(rolStr) {
    if (!rolStr) return [];
    const tokens = String(rolStr)
        .toLowerCase()
        .split(',')
        .map(r => r.trim())
        .filter(Boolean);
    return [...new Set(tokens)];
}

function esAdminGlobal(rolStr) {
    const roles = parseRoles(rolStr);
    return roles.includes('administrador') || roles.includes('superadmin');
}

function esAdminProtesis(rolStr) {
    const roles = parseRoles(rolStr);
    return (
        roles.includes('administrador') ||
        roles.includes('superadmin') ||
        roles.includes('protesis_administrador') ||
        roles.includes('admin')
    );
}

function obtenerRolProtesis(rolStr) {
    const roles = parseRoles(rolStr);
    if (roles.includes('protesis_administrador')) return 'protesis_administrador';
    if (roles.includes('protesis_ayudante')) return 'protesis_ayudante';
    if (esAdminGlobal(rolStr)) return 'administrador';
    return null;
}

function obtenerOtrosRoles(rolStr) {
    return parseRoles(rolStr).filter(r => !r.startsWith('protesis'));
}

function combinarRolesProtesis(rolActual, nuevoRolProtesis) {
    if (!ROLES_PROTESIS.includes(nuevoRolProtesis)) {
        throw new Error('Rol de prótesis inválido.');
    }
    const otros = obtenerOtrosRoles(rolActual);
    return [...new Set([...otros, nuevoRolProtesis])].join(',');
}

function requerirAdminProtesis(req, res, next) {
    if (!esAdminProtesis(req.usuario?.rol)) {
        return res.status(403).json({
            error: 'Solo los administradores pueden crear o modificar usuarios.'
        });
    }
    next();
}

module.exports = {
    ROLES_PROTESIS,
    parseRoles,
    esAdminGlobal,
    esAdminProtesis,
    obtenerRolProtesis,
    obtenerOtrosRoles,
    combinarRolesProtesis,
    requerirAdminProtesis
};

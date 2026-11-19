const HttpError = require("../shared/httpError");
const { prisma, tokens } = require("../modules/auth/runtime");

async function authenticate(req, res, next) {
    const match = /^Bearer ([A-Za-z0-9._~-]+)$/.exec(req.get("Authorization") || "");
    if (!match) return next(new HttpError(401, "UNAUTHENTICATED", "Se requiere autenticación válida."));
    try {
        const claims = tokens.verifyAccessToken(match[1]);
        const session = await prisma.sesion.findUnique({ where: { id: claims.sid }, include: { usuario: true } });
        if (!session || session.revocadoEn || session.expiraEn <= new Date() || !session.usuario?.activo
            || session.usuario.id !== claims.sub) {
            throw new HttpError(401, "UNAUTHENTICATED", "Se requiere autenticación válida.");
        }
        req.auth = {
            userId: session.usuario.id,
            role: session.usuario.rol,
            convenioId: session.usuario.convenioId,
            user: session.usuario,
            sessionId: session.id,
            familyId: session.familiaId,
        };
        next();
    } catch (error) {
        next(error instanceof HttpError ? error : new HttpError(401, "UNAUTHENTICATED", "Se requiere autenticación válida."));
    }
}

module.exports = authenticate;

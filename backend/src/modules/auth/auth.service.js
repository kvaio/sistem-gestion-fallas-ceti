const { randomBytes } = require("crypto");
const HttpError = require("../../shared/httpError");
const config = require("../../config/env");
const passwords = require("./passwords");
const tokens = require("./tokens");

const INVALID_CREDENTIALS = "Email o contraseña incorrectos.";
const refreshTtlMs = config.refreshTokenDays * 24 * 60 * 60 * 1000;

function publicUser(user) {
    return { id: user.id, nombre: user.nombre, email: user.email, rol: user.rol, activo: user.activo, convenioId: user.convenioId };
}

function createAuthService(prisma, dependencies = {}) {
    const hashPassword = dependencies.hashPassword || passwords.hashPassword;
    const verifyPassword = dependencies.verifyPassword || passwords.verifyPassword;
    const createRefreshToken = dependencies.createRefreshToken || tokens.createRefreshToken;
    const hashRefreshToken = dependencies.hashRefreshToken || tokens.hashRefreshToken;
    const accessToken = dependencies.createAccessToken || tokens.createAccessToken;
    const now = dependencies.now || (() => new Date());
    let dummyHash;

    async function getDummyHash() {
        if (!dummyHash) dummyHash = hashPassword(randomBytes(32).toString("hex"));
        return dummyHash;
    }

    async function login({ email, password }) {
        const user = await prisma.usuario.findUnique({ where: { email: email.trim().toLowerCase() } });
        const valid = await verifyPassword(user?.passwordHash || await getDummyHash(), password);
        if (!user || !user.activo || !valid) throw new HttpError(401, "INVALID_CREDENTIALS", INVALID_CREDENTIALS);

        const refreshToken = createRefreshToken();
        const timestamp = now();
        const created = await prisma.$transaction(async (tx) => {
            const current = await tx.usuario.findUnique({ where: { id: user.id } });
            if (!current?.activo || current.passwordHash !== user.passwordHash) {
                throw new HttpError(401, "INVALID_CREDENTIALS", INVALID_CREDENTIALS);
            }
            const session = await tx.sesion.create({
                data: {
                    usuarioId: current.id,
                    tokenHash: hashRefreshToken(refreshToken),
                    creadoEn: timestamp,
                    expiraEn: new Date(timestamp.getTime() + refreshTtlMs),
                },
            });
            return { user: current, session };
        }, { isolationLevel: "Serializable" });

        return {
            user: publicUser(created.user),
            accessToken: accessToken(created.user, created.session),
            refreshToken,
            expiresIn: config.accessTokenSeconds,
        };
    }

    async function revokeFamily(tx, familyId, timestamp) {
        await tx.sesion.updateMany({ where: { familiaId: familyId, revocadoEn: null }, data: { revocadoEn: timestamp } });
    }

    async function refresh(rawToken) {
        if (typeof rawToken !== "string" || rawToken.length < 32) {
            throw new HttpError(401, "INVALID_REFRESH_TOKEN", "La sesión no es válida o expiró.");
        }
        const timestamp = now();
        const nextToken = createRefreshToken();
        let result;
        try {
            result = await prisma.$transaction(async (tx) => {
                const current = await tx.sesion.findUnique({ where: { tokenHash: hashRefreshToken(rawToken) }, include: { usuario: true } });
                if (!current) return { kind: "invalid" };
                if (current.revocadoEn) {
                    await revokeFamily(tx, current.familiaId, timestamp);
                    return { kind: "replay" };
                }
                if (current.expiraEn <= timestamp || !current.usuario?.activo) {
                    await revokeFamily(tx, current.familiaId, timestamp);
                    return { kind: "invalid" };
                }
                const claimed = await tx.sesion.updateMany({
                    where: { id: current.id, revocadoEn: null, expiraEn: { gt: timestamp } },
                    data: { revocadoEn: timestamp, ultimoUsoEn: timestamp },
                });
                if (claimed.count !== 1) {
                    await revokeFamily(tx, current.familiaId, timestamp);
                    return { kind: "replay" };
                }
                const session = await tx.sesion.create({
                    data: {
                        usuarioId: current.usuarioId,
                        familiaId: current.familiaId,
                        tokenHash: hashRefreshToken(nextToken),
                        creadoEn: timestamp,
                        expiraEn: new Date(timestamp.getTime() + refreshTtlMs),
                        reemplazoDeId: current.id,
                    },
                });
                return { kind: "ok", user: current.usuario, session };
            }, { isolationLevel: "Serializable" });
        } catch (error) {
            if (error?.code === "P2034") {
                // Concurrent use of one predecessor is treated as replay: revoke the family.
                const conflicted = await prisma.sesion.findUnique({ where: { tokenHash: hashRefreshToken(rawToken) } });
                if (conflicted) await prisma.$transaction((tx) => revokeFamily(tx, conflicted.familiaId, timestamp));
                throw new HttpError(401, "INVALID_REFRESH_TOKEN", "La sesión no es válida o expiró.");
            }
            throw error;
        }
        if (result.kind !== "ok") throw new HttpError(401, "INVALID_REFRESH_TOKEN", "La sesión no es válida o expiró.");
        return {
            user: publicUser(result.user),
            accessToken: accessToken(result.user, result.session),
            refreshToken: nextToken,
            expiresIn: config.accessTokenSeconds,
        };
    }

    async function logout(rawToken) {
        if (typeof rawToken !== "string") return;
        const session = await prisma.sesion.findUnique({ where: { tokenHash: hashRefreshToken(rawToken) } });
        if (!session) return;
        await prisma.$transaction((tx) => revokeFamily(tx, session.familiaId, now()), { isolationLevel: "Serializable" });
    }

    async function changePassword(userId, input) {
        const user = await prisma.usuario.findUnique({ where: { id: userId } });
        if (!user?.activo || !(await verifyPassword(user.passwordHash, input.currentPassword))) {
            throw new HttpError(400, "CURRENT_PASSWORD_INVALID", "La contraseña actual no es válida.");
        }
        if (await verifyPassword(user.passwordHash, input.newPassword)) {
            throw new HttpError(400, "PASSWORD_UNCHANGED", "La nueva contraseña debe ser diferente.");
        }
        const passwordHash = await hashPassword(input.newPassword);
        await prisma.$transaction(async (tx) => {
            await tx.usuario.update({ where: { id: userId }, data: { passwordHash } });
            await tx.sesion.updateMany({ where: { usuarioId: userId, revocadoEn: null }, data: { revocadoEn: now() } });
        }, { isolationLevel: "Serializable" });
    }

    return Object.freeze({ changePassword, login, logout, refresh });
}

async function revokeAllUserSessions(prisma, userId, tx = prisma, timestamp = new Date()) {
    return tx.sesion.updateMany({ where: { usuarioId: userId, revocadoEn: null }, data: { revocadoEn: timestamp } });
}

module.exports = { createAuthService, publicUser, revokeAllUserSessions };

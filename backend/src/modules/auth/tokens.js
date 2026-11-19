const { createHash, randomBytes, randomUUID } = require("crypto");
const jwt = require("jsonwebtoken");
const HttpError = require("../../shared/httpError");
const config = require("../../config/env");

function createAccessToken(user, session) {
    return jwt.sign({ role: user.rol, sid: session.id }, config.jwtSecret, {
        algorithm: "HS256",
        subject: user.id,
        issuer: config.jwtIssuer,
        audience: config.jwtAudience,
        expiresIn: config.accessTokenSeconds,
        jwtid: randomUUID(),
    });
}

function verifyAccessToken(token) {
    try {
        const claims = jwt.verify(token, config.jwtSecret, {
            algorithms: ["HS256"], issuer: config.jwtIssuer, audience: config.jwtAudience,
        });
        if (!claims || typeof claims !== "object" || typeof claims.sub !== "string"
            || typeof claims.role !== "string" || typeof claims.sid !== "string" || typeof claims.jti !== "string"
            || typeof claims.iat !== "number" || typeof claims.exp !== "number") {
            throw new Error("Invalid access token claims");
        }
        return claims;
    } catch {
        throw new HttpError(401, "INVALID_ACCESS_TOKEN", "La sesión no es válida o expiró.");
    }
}

function createRefreshToken() { return randomBytes(32).toString("base64url"); }
function hashRefreshToken(token) { return createHash("sha256").update(token, "utf8").digest("hex"); }

module.exports = { createAccessToken, createRefreshToken, hashRefreshToken, verifyAccessToken };

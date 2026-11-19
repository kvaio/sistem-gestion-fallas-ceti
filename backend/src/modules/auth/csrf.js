const { createHmac, randomBytes, timingSafeEqual } = require("crypto");
const { hkdfSync } = require("crypto");
const config = require("../../config/env");
const HttpError = require("../../shared/httpError");

const csrfSecret = Buffer.from(hkdfSync("sha256", config.jwtSecret, Buffer.alloc(0), "sgfc:csrf-double-submit:v1", 32));

function sign(nonce) { return createHmac("sha256", csrfSecret).update(`csrf-v1:${nonce}`).digest("base64url"); }
function createCsrfToken() {
    const nonce = randomBytes(32).toString("base64url");
    return `${nonce}.${sign(nonce)}`;
}
function isValidCsrfToken(token) {
    if (typeof token !== "string") return false;
    const [nonce, signature, extra] = token.split(".");
    if (extra !== undefined || !/^[A-Za-z0-9_-]{43}$/.test(nonce || "")) return false;
    const expected = Buffer.from(sign(nonce));
    const supplied = Buffer.from(signature || "");
    return expected.length === supplied.length && timingSafeEqual(expected, supplied);
}

function requireTrustedOrigin(req, res, next) {
    const origin = req.get("Origin");
    if (!origin || !config.corsOrigins.includes(origin)) {
        return next(new HttpError(403, "ORIGIN_NOT_ALLOWED", "El origen de la solicitud no está permitido."));
    }
    next();
}

function requireCsrf(req, res, next) {
    const cookie = req.cookies?.csrfToken;
    const header = req.get("X-CSRF-Token");
    if (!cookie || !header || cookie !== header || !isValidCsrfToken(cookie)) {
        return next(new HttpError(403, "CSRF_INVALID", "La protección CSRF rechazó la solicitud."));
    }
    next();
}

module.exports = { createCsrfToken, isValidCsrfToken, requireCsrf, requireTrustedOrigin };

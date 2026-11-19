const dotenv = require("dotenv");
const path = require("path");

dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const placeholders = ["cambiar", "change_me", "replace_me", "your_secret", "example"];
const isPlaceholder = (value) => placeholders.some((token) => value.toLowerCase().includes(token));

function parseDatabaseUrl(value) {
    if (!value) throw new Error("DATABASE_URL es obligatoria.");
    let url;
    try { url = new URL(value); } catch { throw new Error("DATABASE_URL debe ser una URL PostgreSQL válida."); }
    if (!["postgres:", "postgresql:"].includes(url.protocol) || !url.hostname || !url.pathname.slice(1)) {
        throw new Error("DATABASE_URL debe apuntar a una base PostgreSQL.");
    }
    if (isPlaceholder(decodeURIComponent(url.password || ""))) throw new Error("DATABASE_URL contiene una contraseña de ejemplo.");
    return value;
}

function parseOrigins() {
    const values = (process.env.CORS_ORIGINS || process.env.FRONTEND_URL || "http://localhost:5173").split(",");
    const origins = values.map((value) => {
        const origin = value.trim();
        let parsed;
        try { parsed = new URL(origin); } catch { throw new Error("CORS_ORIGINS debe contener orígenes HTTP(S) válidos."); }
        if (!origin || !["http:", "https:"].includes(parsed.protocol) || parsed.origin !== origin) {
            throw new Error("CORS_ORIGINS solo acepta orígenes exactos, sin rutas.");
        }
        if (process.env.NODE_ENV === "production" && parsed.protocol !== "https:") {
            throw new Error("Los orígenes de producción deben usar HTTPS.");
        }
        return origin;
    });
    if (!origins.length) throw new Error("CORS_ORIGINS es obligatoria.");
    return Object.freeze([...new Set(origins)]);
}

const nodeEnv = process.env.NODE_ENV || "development";
if (!["development", "test", "production"].includes(nodeEnv)) throw new Error("NODE_ENV no es válido.");

const port = Number(process.env.PORT || 3001);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("PORT debe estar entre 1 y 65535.");

const jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret || Buffer.byteLength(jwtSecret, "utf8") < 32 || isPlaceholder(jwtSecret)
    || /^(.{1,4})\1+$/s.test(jwtSecret) || new Set(jwtSecret).size < 8) {
    throw new Error("JWT_SECRET debe ser un secreto fuerte de al menos 32 bytes.");
}

module.exports = Object.freeze({
    nodeEnv,
    port,
    databaseUrl: parseDatabaseUrl(process.env.DATABASE_URL),
    jwtSecret,
    jwtIssuer: process.env.JWT_ISSUER || "sistema-gestion-fallas-ceti",
    jwtAudience: process.env.JWT_AUDIENCE || "sistema-gestion-fallas-web",
    accessTokenSeconds: 15 * 60,
    refreshTokenDays: 7,
    corsOrigins: parseOrigins(),
});

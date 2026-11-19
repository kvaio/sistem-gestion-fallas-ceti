const cors = require("cors");
const config = require("./env");
const HttpError = require("../shared/httpError");
const allowedOrigins = new Set(config.corsOrigins);

function validateOrigin(req, res, next) {
    const origin = req.get("Origin");
    if (origin && !allowedOrigins.has(origin)) {
        return next(new HttpError(403, "ORIGIN_NOT_ALLOWED", "El origen de la solicitud no está permitido."));
    }
    next();
}

const corsMiddleware = cors({
    origin(origin, callback) { callback(null, !origin || allowedOrigins.has(origin)); },
    credentials: true,
    methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-CSRF-Token"],
    maxAge: 600,
});

module.exports = { corsMiddleware, validateOrigin };

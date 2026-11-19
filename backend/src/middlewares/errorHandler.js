const { randomUUID } = require("crypto");
const HttpError = require("../shared/httpError");

function requestId(req, res, next) {
    req.requestId = randomUUID();
    res.setHeader("X-Request-Id", req.requestId);
    next();
}

function notFoundHandler(req, res, next) {
    next(new HttpError(404, "ROUTE_NOT_FOUND", "Ruta no encontrada."));
}

function errorHandler(error, req, res, next) {
    if (res.headersSent) return next(error);
    const status = Number.isInteger(error.status) && error.status >= 400 && error.status < 600
        ? error.status
        : error.type === "entity.parse.failed" ? 400 : 500;
    const code = error.type === "entity.parse.failed" ? "INVALID_JSON" : error.code || "INTERNAL_SERVER_ERROR";
    if (status >= 500) console.error(`Error HTTP interno [${req.requestId || "sin-id"}].`);
    return res.status(status).json({
        success: false,
        error: {
            code,
            message: status >= 500 ? "Ocurrió un error interno." : error.publicMessage || "La solicitud no pudo completarse.",
            ...(status < 500 && Array.isArray(error.details) ? { details: error.details } : {}),
            requestId: req.requestId || null,
        },
    });
}

module.exports = { errorHandler, notFoundHandler, requestId };

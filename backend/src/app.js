const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");
const cookieParser = require("cookie-parser");
const { corsMiddleware, validateOrigin } = require("./config/cors");
const { errorHandler, notFoundHandler, requestId } = require("./middlewares/errorHandler");
const authRoutes = require("./modules/auth/auth.routes");
const userRoutes = require("./modules/users/users.routes");
const convenioRoutes = require("./modules/convenios/convenios.routes");
const tarifaRoutes = require("./modules/tarifas/tarifas.routes");
const auditRoutes = require("./modules/auditoria/auditoria.routes");

const app = express();

app.use(helmet());
app.use(requestId);
app.use(validateOrigin);
app.use(corsMiddleware);
app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());
app.use(morgan((tokens, req, res) => `${tokens.method(req, res)} ${req.path} ${tokens.status(req, res)}`));

app.get("/api/health", (req, res) => {
    res.status(200).json({
        success: true,
        message: "Sistema de Gestión de Fallas API funcionando",
        timestamp: new Date().toISOString()
    });
});

app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/users", userRoutes);
app.use("/api/v1/convenios", convenioRoutes);
app.use("/api/v1/tarifas", tarifaRoutes);
app.use("/api/v1/auditoria", auditRoutes);
app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;

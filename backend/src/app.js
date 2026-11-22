const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");

const convenioRoutes = require("./routes/convenio.routes");
const authRoutes = require("./routes/auth.routes");

const app = express();

app.use(helmet());
app.use(cors({
    origin: true,
    credentials: true
}));

app.use(express.json());
app.use(morgan("dev"));

app.get("/api/health", (req, res) => {
    res.status(200).json({
        success: true,
        message: "Sistema de Gestión de Fallas API funcionando",
        timestamp: new Date().toISOString()
    });
});

// Rutas de Autenticación y Convenios
app.use("/api/auth", authRoutes);
app.use("/api/convenios", convenioRoutes);

app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: "Ruta no encontrada"
    });
});

module.exports = app;
const config = require("./config/env");
const app = require("./app");

const server = app.listen(config.port, () => {
    console.log(`API disponible en http://localhost:${config.port}`);
});

server.on("error", (error) => {
    console.error(error.code === "EADDRINUSE"
        ? `No se pudo iniciar la API: puerto ${config.port} en uso.`
        : "No se pudo iniciar la API.");
    process.exitCode = 1;
});

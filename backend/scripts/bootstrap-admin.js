const readline = require("readline/promises");
const { stdin, stdout } = require("process");
const { timingSafeEqual } = require("crypto");
const prisma = require("../src/config/database");
const { initialAdminSchema } = require("../src/modules/auth/auth.schemas");
const { hashPassword } = require("../src/modules/auth/passwords");

function readHidden(prompt) {
    return new Promise((resolve, reject) => {
        if (!stdin.isTTY || typeof stdin.setRawMode !== "function") {
            reject(new Error("El alta inicial requiere una terminal interactiva para ocultar la contraseña."));
            return;
        }
        stdout.write(prompt);
        let value = "";
        const finish = (error) => {
            stdin.off("data", onData);
            stdin.setRawMode(false);
            stdout.write("\n");
            error ? reject(error) : resolve(value);
        };
        const onData = (chunk) => {
            for (const char of chunk.toString("utf8")) {
                if (char === "\u0003") return finish(new Error("Operación cancelada."));
                if (char === "\r" || char === "\n") return finish();
                if (char === "\u0008" || char === "\u007f") value = Array.from(value).slice(0, -1).join("");
                else if (char >= " ") value += char;
            }
        };
        stdin.setRawMode(true);
        stdin.resume();
        stdin.on("data", onData);
    });
}

function equalConstantTime(left, right) {
    const a = Buffer.from(left, "utf8");
    const b = Buffer.from(right, "utf8");
    return a.length === b.length && timingSafeEqual(a, b);
}

async function main() {
    if (await prisma.usuario.count() !== 0) throw new Error("El alta inicial solo está disponible si no existen usuarios.");
    const prompt = readline.createInterface({ input: stdin, output: stdout });
    const nombre = await prompt.question("Nombre del administrador inicial: ");
    const email = await prompt.question("Email del administrador inicial: ");
    prompt.close();
    const password = await readHidden("Contraseña nueva (mínimo 14 caracteres): ");
    const confirmation = await readHidden("Confirma la contraseña: ");
    if (!equalConstantTime(password, confirmation)) throw new Error("Las contraseñas no coinciden.");
    const parsed = initialAdminSchema.safeParse({ nombre, email, password });
    if (!parsed.success) throw new Error("Los datos no cumplen los requisitos para el administrador inicial.");
    const passwordHash = await hashPassword(parsed.data.password);
    await prisma.$transaction(async (tx) => {
        if (await tx.usuario.count() !== 0) throw new Error("La inicialización ya no está disponible.");
        const user = await tx.usuario.create({ data: {
            nombre: parsed.data.nombre, email: parsed.data.email, passwordHash, rol: "ADMIN", activo: true,
        } });
        await tx.auditoriaCambio.create({ data: {
            origen: "AUTOMATICO", entidad: "Usuario", entidadId: user.id, operacion: "ALTA_ADMIN_INICIAL",
            valoresNuevos: { id: user.id, nombre: user.nombre, email: user.email, rol: user.rol, activo: true },
        } });
    }, { isolationLevel: "Serializable" });
    stdout.write("Administrador inicial creado; no se mostró ni registró la contraseña.\n");
}

main().catch((error) => {
    console.error(error.message || "No se pudo crear el administrador inicial.");
    process.exitCode = 1;
}).finally(() => prisma.$disconnect());

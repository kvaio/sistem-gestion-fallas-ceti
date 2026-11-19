const HttpError = require("../../shared/httpError");
const { hashPassword } = require("../auth/passwords");
const { recordAudit } = require("../auditoria/auditoria.service");

const selectPublic = { id: true, nombre: true, email: true, rol: true, activo: true, convenioId: true, creadoEn: true, actualizadoEn: true };
const publicUser = (user) => ({
    id: user.id, nombre: user.nombre, email: user.email, rol: user.rol, activo: user.activo,
    convenioId: user.convenioId, creadoEn: user.creadoEn, actualizadoEn: user.actualizadoEn,
});

function createUsersService(prisma, dependencies = {}) {
    const hash = dependencies.hashPassword || hashPassword;
    const now = dependencies.now || (() => new Date());

    function requireAdmin(actor) {
        if (actor.role !== "ADMIN") throw new HttpError(403, "USER_MANAGEMENT_FORBIDDEN", "Solo ADMIN puede administrar usuarios.");
    }

    async function validateAgreement(tx, role, convenioId) {
        if (role !== "CLIENTE_B2B") {
            if (convenioId) throw new HttpError(400, "CONVENIO_ROLE_MISMATCH", "Solo CLIENTE_B2B puede asociarse a un convenio.");
            return null;
        }
        if (!convenioId) throw new HttpError(400, "CONVENIO_REQUIRED", "CLIENTE_B2B requiere un convenio activo.");
        const agreement = await tx.convenio.findUnique({ where: { id: convenioId }, select: { id: true, activo: true } });
        if (!agreement?.activo) throw new HttpError(400, "CONVENIO_INVALID", "El convenio no existe o está inactivo.");
        return convenioId;
    }

    async function assertNotLastAdmin(tx) {
        if (await tx.usuario.count({ where: { rol: "ADMIN", activo: true } }) <= 1) {
            throw new HttpError(409, "LAST_ACTIVE_ADMIN", "No se puede desactivar ni degradar al último ADMIN activo.");
        }
    }

    async function list(actor, query) {
        requireAdmin(actor);
        const where = {
            ...(query.rol ? { rol: query.rol } : {}),
            ...(query.activo === undefined ? {} : { activo: query.activo }),
            ...(query.q ? { OR: [
                { nombre: { contains: query.q, mode: "insensitive" } },
                { email: { contains: query.q, mode: "insensitive" } },
            ] } : {}),
        };
        const [total, rows] = await prisma.$transaction([
            prisma.usuario.count({ where }),
            prisma.usuario.findMany({ where, select: selectPublic, orderBy: [{ nombre: "asc" }, { id: "asc" }], skip: (query.page - 1) * query.pageSize, take: query.pageSize }),
        ]);
        return { data: rows.map(publicUser), pagination: { page: query.page, pageSize: query.pageSize, total, totalPages: Math.ceil(total / query.pageSize) } };
    }

    async function get(actor, id) {
        requireAdmin(actor);
        const user = await prisma.usuario.findUnique({ where: { id }, select: selectPublic });
        if (!user) throw new HttpError(404, "USER_NOT_FOUND", "Usuario no encontrado.");
        return publicUser(user);
    }

    async function create(actor, input, requestId) {
        requireAdmin(actor);
        const passwordHash = await hash(input.password);
        try {
            return await prisma.$transaction(async (tx) => {
                const convenioId = await validateAgreement(tx, input.rol, input.convenioId || null);
                const user = await tx.usuario.create({ data: {
                    nombre: input.nombre, email: input.email, passwordHash, rol: input.rol, convenioId,
                } });
                await recordAudit(tx, { actorId: actor.userId, entity: "Usuario", entityId: user.id, operation: "CREAR", after: user, requestId });
                return publicUser(user);
            }, { isolationLevel: "Serializable" });
        } catch (error) {
            if (error?.code === "P2002") throw new HttpError(409, "EMAIL_ALREADY_EXISTS", "Ya existe una cuenta con ese correo.");
            throw error;
        }
    }

    async function update(actor, id, input, requestId) {
        requireAdmin(actor);
        if (actor.userId === id && input.rol && input.rol !== actor.role) {
            throw new HttpError(403, "SELF_ROLE_CHANGE_FORBIDDEN", "No puedes cambiar tu propio rol.");
        }
        try {
            return await prisma.$transaction(async (tx) => {
                const before = await tx.usuario.findUnique({ where: { id } });
                if (!before) throw new HttpError(404, "USER_NOT_FOUND", "Usuario no encontrado.");
                const role = input.rol || before.rol;
                if (role !== "CLIENTE_B2B" && input.convenioId) {
                    throw new HttpError(400, "CONVENIO_ROLE_MISMATCH", "Solo CLIENTE_B2B puede asociarse a un convenio.");
                }
                if (before.rol === "ADMIN" && before.activo && role !== "ADMIN") await assertNotLastAdmin(tx);
                const convenioId = await validateAgreement(tx, role,
                    role === "CLIENTE_B2B" ? (Object.hasOwn(input, "convenioId") ? input.convenioId : before.convenioId) : null);
                const data = {
                    ...(input.nombre !== undefined ? { nombre: input.nombre } : {}),
                    ...(input.email !== undefined ? { email: input.email } : {}),
                    ...(input.rol !== undefined ? { rol } : {}),
                    ...(role === "CLIENTE_B2B" && (input.rol || Object.hasOwn(input, "convenioId")) ? { convenioId } : {}),
                    ...(role !== "CLIENTE_B2B" && before.convenioId ? { convenioId: null } : {}),
                };
                if (input.password !== undefined) {
                    data.passwordHash = await hash(input.password);
                    await tx.sesion.updateMany({ where: { usuarioId: id, revocadoEn: null }, data: { revocadoEn: now() } });
                }
                const updated = await tx.usuario.update({ where: { id }, data });
                await recordAudit(tx, { actorId: actor.userId, entity: "Usuario", entityId: id, operation: "ACTUALIZAR", before, after: updated, requestId });
                return publicUser(updated);
            }, { isolationLevel: "Serializable" });
        } catch (error) {
            if (error?.code === "P2002") throw new HttpError(409, "EMAIL_ALREADY_EXISTS", "Ya existe una cuenta con ese correo.");
            if (error?.code === "P2034") throw new HttpError(409, "CONCURRENT_USER_CHANGE", "El usuario cambió durante la operación. Vuelve a intentarlo.");
            throw error;
        }
    }

    async function setActive(actor, id, active, requestId) {
        requireAdmin(actor);
        if (actor.userId === id && !active) throw new HttpError(403, "SELF_DEACTIVATION_FORBIDDEN", "No puedes desactivar tu propia cuenta.");
        try {
            return await prisma.$transaction(async (tx) => {
                const before = await tx.usuario.findUnique({ where: { id } });
                if (!before) throw new HttpError(404, "USER_NOT_FOUND", "Usuario no encontrado.");
                if (before.activo === active) return publicUser(before);
                if (!active && before.rol === "ADMIN") await assertNotLastAdmin(tx);
                const updated = await tx.usuario.update({ where: { id }, data: { activo: active } });
                if (!active) await tx.sesion.updateMany({ where: { usuarioId: id, revocadoEn: null }, data: { revocadoEn: now() } });
                await recordAudit(tx, { actorId: actor.userId, entity: "Usuario", entityId: id, operation: active ? "ACTIVAR" : "DESACTIVAR", before, after: updated, requestId });
                return publicUser(updated);
            }, { isolationLevel: "Serializable" });
        } catch (error) {
            if (error?.code === "P2034") throw new HttpError(409, "CONCURRENT_USER_CHANGE", "El usuario cambió durante la operación. Vuelve a intentarlo.");
            throw error;
        }
    }

    return Object.freeze({ create, get, list, setActive, update });
}

module.exports = { createUsersService, publicUser };

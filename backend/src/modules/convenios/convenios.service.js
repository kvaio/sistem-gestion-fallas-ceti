const HttpError = require("../../shared/httpError");
const { recordAudit } = require("../auditoria/auditoria.service");

const fields = ["id", "nombreEmpresa", "razonSocial", "rfc", "contacto", "email", "telefono", "descuentoPorcentaje", "comisionPorcentaje", "condicionesGarantia", "activo", "creadoEn", "actualizadoEn"];
function publicConvenio(convenio, includeCommission = true) {
    const result = Object.fromEntries(fields.map((field) => [field, convenio[field]]));
    result.descuentoPorcentaje = convenio.descuentoPorcentaje?.toString() ?? "0.00";
    if (includeCommission) result.comisionPorcentaje = convenio.comisionPorcentaje?.toString() ?? "0.00";
    else delete result.comisionPorcentaje;
    return result;
}

function createConveniosService(prisma) {
    function assertAdminOrManager(actor) {
        if (!["ADMIN", "GERENTE"].includes(actor.role)) throw new HttpError(403, "CONVENIO_FORBIDDEN", "No tienes permiso para gestionar convenios.");
    }
    async function list(actor, query) {
        const tenantOnly = actor.role === "CLIENTE_B2B";
        if (!tenantOnly) assertAdminOrManager(actor);
        if (tenantOnly && !actor.convenioId) return { data: [], pagination: { page: query.page, pageSize: query.pageSize, total: 0, totalPages: 0 } };
        const where = {
            ...(tenantOnly ? { id: actor.convenioId } : {}),
            ...(query.activo === undefined || tenantOnly ? {} : { activo: query.activo }),
            ...(!tenantOnly && query.q ? { OR: [
                { nombreEmpresa: { contains: query.q, mode: "insensitive" } },
                { razonSocial: { contains: query.q, mode: "insensitive" } },
                { rfc: { contains: query.q, mode: "insensitive" } },
            ] } : {}),
        };
        const [total, rows] = await prisma.$transaction([
            prisma.convenio.count({ where }),
            prisma.convenio.findMany({ where, select: Object.fromEntries(fields.map((key) => [key, true])), orderBy: [{ nombreEmpresa: "asc" }, { id: "asc" }], skip: (query.page - 1) * query.pageSize, take: query.pageSize }),
        ]);
        return { data: rows.map((row) => publicConvenio(row, !tenantOnly)), pagination: { page: query.page, pageSize: query.pageSize, total, totalPages: Math.ceil(total / query.pageSize) } };
    }
    async function get(actor, id) {
        if (actor.role === "CLIENTE_B2B") {
            if (!actor.convenioId || actor.convenioId !== id) throw new HttpError(404, "CONVENIO_NOT_FOUND", "Convenio no encontrado.");
        } else assertAdminOrManager(actor);
        const convenio = await prisma.convenio.findUnique({ where: { id }, select: Object.fromEntries(fields.map((key) => [key, true])) });
        if (!convenio) throw new HttpError(404, "CONVENIO_NOT_FOUND", "Convenio no encontrado.");
        return publicConvenio(convenio, actor.role !== "CLIENTE_B2B");
    }
    async function create(actor, input, requestId) {
        assertAdminOrManager(actor);
        try {
            return await prisma.$transaction(async (tx) => {
                const convenio = await tx.convenio.create({ data: {
                    nombreEmpresa: input.nombreEmpresa,
                    razonSocial: input.razonSocial ?? null,
                    rfc: input.rfc ?? null,
                    contacto: input.contacto ?? null,
                    email: input.email ?? null,
                    telefono: input.telefono ?? null,
                    descuentoPorcentaje: input.descuentoPorcentaje ?? "0",
                    comisionPorcentaje: input.comisionPorcentaje ?? "0",
                    condicionesGarantia: input.condicionesGarantia ?? null,
                } });
                await recordAudit(tx, { actorId: actor.userId, entity: "Convenio", entityId: convenio.id, operation: "CREAR", after: convenio, requestId });
                return publicConvenio(convenio);
            }, { isolationLevel: "Serializable" });
        } catch (error) {
            if (error?.code === "P2002") throw new HttpError(409, "RFC_ALREADY_EXISTS", "Ya existe un convenio con ese RFC.");
            throw error;
        }
    }
    async function update(actor, id, input, requestId) {
        assertAdminOrManager(actor);
        try {
            return await prisma.$transaction(async (tx) => {
                const before = await tx.convenio.findUnique({ where: { id } });
                if (!before) throw new HttpError(404, "CONVENIO_NOT_FOUND", "Convenio no encontrado.");
                const updated = await tx.convenio.update({ where: { id }, data: input });
                await recordAudit(tx, { actorId: actor.userId, entity: "Convenio", entityId: id, operation: "ACTUALIZAR", before, after: updated, requestId });
                return publicConvenio(updated);
            }, { isolationLevel: "Serializable" });
        } catch (error) {
            if (error?.code === "P2002") throw new HttpError(409, "RFC_ALREADY_EXISTS", "Ya existe un convenio con ese RFC.");
            if (error?.code === "P2034") throw new HttpError(409, "CONCURRENT_CHANGE", "El convenio cambió durante la operación. Vuelve a intentarlo.");
            throw error;
        }
    }
    async function setActive(actor, id, active, requestId) {
        assertAdminOrManager(actor);
        return prisma.$transaction(async (tx) => {
            const before = await tx.convenio.findUnique({ where: { id } });
            if (!before) throw new HttpError(404, "CONVENIO_NOT_FOUND", "Convenio no encontrado.");
            if (before.activo === active) return publicConvenio(before);
            const updated = await tx.convenio.update({ where: { id }, data: { activo: active } });
            await recordAudit(tx, { actorId: actor.userId, entity: "Convenio", entityId: id, operation: active ? "ACTIVAR" : "DESACTIVAR", before, after: updated, requestId });
            return publicConvenio(updated);
        }, { isolationLevel: "Serializable" });
    }
    return Object.freeze({ create, get, list, setActive, update });
}

module.exports = { createConveniosService, publicConvenio };

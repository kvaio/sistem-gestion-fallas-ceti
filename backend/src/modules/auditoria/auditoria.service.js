const HttpError = require("../../shared/httpError");

const secretKey = /password|contrase(?:n|ñ)a|credential|token|secret|hash|authorization|cookie/i;

function clean(value) {
    if (value === null || value === undefined || typeof value === "string" || typeof value === "number" || typeof value === "boolean") return value;
    if (value instanceof Date) return value.toISOString();
    if (typeof value?.toFixed === "function" && typeof value?.toString === "function") return value.toString();
    if (Array.isArray(value)) return value.map(clean);
    if (typeof value === "object") {
        return Object.fromEntries(Object.entries(value)
            .filter(([key]) => !secretKey.test(key))
            .filter(([, item]) => item !== undefined)
            .map(([key, item]) => [key, clean(item)]));
    }
    return undefined;
}

async function recordAudit(tx, { actorId = null, origin = "ADMINISTRATIVO", entity, entityId, operation, before, after, requestId }) {
    return tx.auditoriaCambio.create({ data: {
        actorUsuarioId: actorId,
        origen: origin,
        entidad: entity,
        entidadId: entityId,
        operacion: operation,
        ...(before === undefined ? {} : { valoresAnteriores: clean(before) }),
        ...(after === undefined ? {} : { valoresNuevos: clean(after) }),
        ...(requestId ? { requestId: String(requestId).slice(0, 100) } : {}),
    } });
}

function createAuditService(prisma) {
    async function list(actor, { page, pageSize, entidad, entidadId, operacion }) {
        if (!["ADMIN", "GERENTE"].includes(actor.role)) {
            throw new HttpError(403, "AUDIT_FORBIDDEN", "No tienes permiso para consultar auditoría.");
        }
        const where = {
            ...(entidad ? { entidad } : {}),
            ...(entidadId ? { entidadId } : {}),
            ...(operacion ? { operacion } : {}),
        };
        const [total, rows] = await prisma.$transaction([
            prisma.auditoriaCambio.count({ where }),
            prisma.auditoriaCambio.findMany({
                where,
                select: {
                    id: true, actorUsuarioId: true, origen: true, entidad: true, entidadId: true,
                    operacion: true, fecha: true, valoresAnteriores: true, valoresNuevos: true, requestId: true,
                    actor: { select: { id: true, nombre: true, email: true, rol: true } },
                },
                orderBy: [{ fecha: "desc" }, { id: "desc" }],
                skip: (page - 1) * pageSize,
                take: pageSize,
            }),
        ]);
        return { data: rows, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } };
    }
    return Object.freeze({ list });
}

module.exports = { clean, createAuditService, recordAudit };

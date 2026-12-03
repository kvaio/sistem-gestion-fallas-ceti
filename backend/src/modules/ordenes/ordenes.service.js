const { randomUUID } = require("crypto");
const HttpError = require("../../shared/httpError");

const statuses = ["RECEPCION", "DIAGNOSTICO", "REPARACION", "CONTROL_CALIDAD", "ENTREGA"];
const equipoSelect = { id: true, tipo: true, marca: true, modelo: true, numeroSerie: true, descripcion: true, convenioId: true };
const ordenSelect = {
    id: true, folio: true, equipoId: true, tecnicoId: true, recepcionistaId: true,
    estatus: true, prioridad: true, diagnostico: true, reparacionRealizada: true,
    costo: true, comision: true, fechaRecepcion: true, fechaEntrega: true, creadoEn: true, actualizadoEn: true,
    equipo: { select: equipoSelect },
};

function assertRole(actor, roles) {
    if (!roles.includes(actor.role)) throw new HttpError(403, "ORDEN_FORBIDDEN", "No tienes permiso para consultar o administrar órdenes.");
}

function createOrdenesService(prisma, dependencies = {}) {
    const now = dependencies.now || (() => new Date());

    async function list(actor, query) {
        assertRole(actor, ["ADMIN", "GERENTE", "RECEPCIONISTA", "TECNICO"]);
        const where = {
            ...(actor.role === "TECNICO" ? { tecnicoId: actor.userId } : {}),
            ...(query.estatus ? { estatus: query.estatus } : {}),
            ...(query.q ? { OR: [
                { folio: { contains: query.q, mode: "insensitive" } },
                { equipo: { is: { numeroSerie: { contains: query.q, mode: "insensitive" } } } },
                { equipo: { is: { tipo: { contains: query.q, mode: "insensitive" } } } },
            ] } : {}),
        };
        const [total, ordenes] = await prisma.$transaction([
            prisma.ordenServicio.count({ where }),
            prisma.ordenServicio.findMany({ where, select: ordenSelect, orderBy: [{ fechaRecepcion: "desc" }, { id: "desc" }], skip: (query.page - 1) * query.pageSize, take: query.pageSize }),
        ]);
        return { ordenes, pagination: { page: query.page, pageSize: query.pageSize, total, totalPages: Math.ceil(total / query.pageSize) } };
    }

    async function create(actor, input) {
        assertRole(actor, ["ADMIN", "GERENTE", "RECEPCIONISTA"]);
        const convenioId = input.equipo.convenioId ?? null;
        if (convenioId) {
            const convenio = await prisma.convenio.findUnique({ where: { id: convenioId }, select: { id: true, activo: true } });
            if (!convenio?.activo) throw new HttpError(400, "CONVENIO_INVALID", "El convenio no existe o está inactivo.");
        }
        const folio = `OS-${now().toISOString().slice(0, 10).replaceAll("-", "")}-${randomUUID().slice(0, 8).toUpperCase()}`;
        return prisma.$transaction(async (tx) => {
            const equipo = await tx.equipo.create({ data: {
                tipo: input.equipo.tipo,
                marca: input.equipo.marca ?? null,
                modelo: input.equipo.modelo ?? null,
                numeroSerie: input.equipo.numeroSerie ?? null,
                descripcion: input.equipo.descripcion ?? null,
                convenioId,
            }, select: equipoSelect });
            const orden = await tx.ordenServicio.create({ data: {
                folio, equipoId: equipo.id, recepcionistaId: actor.userId,
                estatus: "RECEPCION", prioridad: input.prioridad ?? "MEDIA",
                diagnostico: input.diagnostico ?? null,
                bitacora: { create: { estatusAnterior: null, estatusNuevo: "RECEPCION", nota: "Orden recibida" } },
            }, select: ordenSelect });
            return orden;
        }, { isolationLevel: "Serializable" });
    }

    async function setStatus(actor, id, input) {
        assertRole(actor, ["ADMIN", "GERENTE", "RECEPCIONISTA", "TECNICO"]);
        return prisma.$transaction(async (tx) => {
            const before = await tx.ordenServicio.findUnique({ where: { id }, select: { id: true, estatus: true, tecnicoId: true } });
            if (!before) throw new HttpError(404, "ORDEN_NOT_FOUND", "Orden no encontrada.");
            if (actor.role === "TECNICO" && before.tecnicoId !== actor.userId) throw new HttpError(404, "ORDEN_NOT_FOUND", "Orden no encontrada.");
            const currentIndex = statuses.indexOf(before.estatus);
            if (statuses[currentIndex + 1] !== input.estatus) {
                throw new HttpError(409, "INVALID_STATUS_TRANSITION", "El estatus debe avanzar al siguiente paso del flujo.");
            }
            const updated = await tx.ordenServicio.update({
                where: { id }, data: { estatus: input.estatus, ...(input.estatus === "ENTREGA" ? { fechaEntrega: now() } : {}) }, select: ordenSelect,
            });
            await tx.bitacoraOrden.create({ data: { ordenId: id, estatusAnterior: before.estatus, estatusNuevo: input.estatus, nota: input.nota ?? null } });
            return updated;
        }, { isolationLevel: "Serializable" });
    }

    return Object.freeze({ create, list, setStatus });
}

module.exports = { createOrdenesService };

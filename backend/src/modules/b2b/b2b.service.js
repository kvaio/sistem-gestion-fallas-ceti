const HttpError = require("../../shared/httpError");

function createB2bService(prisma) {
    async function listMisEquipos(actor, query) {
        if (actor.role !== "CLIENTE_B2B") throw new HttpError(403, "B2B_FORBIDDEN", "Esta consulta está disponible únicamente para clientes B2B.");
        if (!actor.convenioId) return { equipos: [], pagination: { page: query.page, pageSize: query.pageSize, total: 0, totalPages: 0 } };
        const where = { convenioId: actor.convenioId };
        const [total, equipos] = await prisma.$transaction([
            prisma.equipo.count({ where }),
            prisma.equipo.findMany({
                where,
                select: {
                    id: true, tipo: true, marca: true, modelo: true, numeroSerie: true, descripcion: true, creadoEn: true,
                    ordenes: { select: { id: true, folio: true, estatus: true, prioridad: true, fechaRecepcion: true, fechaEntrega: true }, orderBy: [{ fechaRecepcion: "desc" }, { id: "desc" }] },
                },
                orderBy: [{ creadoEn: "desc" }, { id: "desc" }],
                skip: (query.page - 1) * query.pageSize,
                take: query.pageSize,
            }),
        ]);
        return { equipos, pagination: { page: query.page, pageSize: query.pageSize, total, totalPages: Math.ceil(total / query.pageSize) } };
    }

    return Object.freeze({ listMisEquipos });
}

module.exports = { createB2bService };

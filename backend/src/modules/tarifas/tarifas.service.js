const HttpError = require("../../shared/httpError");
const { recordAudit } = require("../auditoria/auditoria.service");

const selectPublic = {
    id: true, convenioId: true, claveServicio: true, modalidad: true, valor: true, moneda: true,
    activo: true, vigenteDesde: true, vigenteHasta: true, creadaEn: true, creadaPorId: true,
};
const publicTarifa = (tarifa) => ({ ...tarifa, valor: tarifa.valor.toString() });

function isOverlapError(error) {
    return error?.code === "P2004" || error?.meta?.database_error?.includes("TarifaConvenio_vigencias_no_se_solapan_excl");
}

function createTarifasService(prisma, dependencies = {}) {
    const now = dependencies.now || (() => new Date());

    function isAdmin(actor) { return ["ADMIN", "GERENTE"].includes(actor.role); }
    function requireAdmin(actor) {
        if (!isAdmin(actor)) throw new HttpError(403, "TARIFF_FORBIDDEN", "No tienes permiso para administrar tarifas.");
    }

    async function list(actor, query) {
        const b2b = actor.role === "CLIENTE_B2B";
        if (!b2b) requireAdmin(actor);
        if (b2b && !actor.convenioId) return { data: [], pagination: { page: query.page, pageSize: query.pageSize, total: 0, totalPages: 0 } };
        const timestamp = now();
        const where = b2b ? {
            convenioId: actor.convenioId,
            activo: true,
            vigenteDesde: { lte: timestamp },
            OR: [{ vigenteHasta: null }, { vigenteHasta: { gt: timestamp } }],
        } : {
            ...(query.convenioId ? { convenioId: query.convenioId } : {}),
            ...(query.modalidad ? { modalidad: query.modalidad } : {}),
            ...(query.activo === undefined ? {} : { activo: query.activo }),
            ...(query.q ? { claveServicio: { contains: query.q, mode: "insensitive" } } : {}),
        };
        const [total, rows] = await prisma.$transaction([
            prisma.tarifaConvenio.count({ where }),
            prisma.tarifaConvenio.findMany({
                where, select: selectPublic, orderBy: [{ vigenteDesde: "desc" }, { id: "desc" }],
                skip: (query.page - 1) * query.pageSize, take: query.pageSize,
            }),
        ]);
        return { data: rows.map(publicTarifa), pagination: { page: query.page, pageSize: query.pageSize, total, totalPages: Math.ceil(total / query.pageSize) } };
    }

    async function get(actor, id) {
        const tarifa = await prisma.tarifaConvenio.findUnique({ where: { id }, select: selectPublic });
        if (!tarifa) throw new HttpError(404, "TARIFF_NOT_FOUND", "Tarifa no encontrada.");
        if (actor.role === "CLIENTE_B2B") {
            const timestamp = now();
            if (tarifa.convenioId !== actor.convenioId || !tarifa.activo || tarifa.vigenteDesde > timestamp
                || (tarifa.vigenteHasta && tarifa.vigenteHasta <= timestamp)) {
                throw new HttpError(404, "TARIFF_NOT_FOUND", "Tarifa no encontrada.");
            }
        } else requireAdmin(actor);
        return publicTarifa(tarifa);
    }

    async function create(actor, input, requestId) {
        requireAdmin(actor);
        try {
            return await prisma.$transaction(async (tx) => {
                const convenio = await tx.convenio.findUnique({ where: { id: input.convenioId }, select: { id: true, activo: true } });
                if (!convenio?.activo) throw new HttpError(400, "CONVENIO_INVALID", "El convenio no existe o está inactivo.");
                const tarifa = await tx.tarifaConvenio.create({ data: {
                    convenioId: input.convenioId,
                    claveServicio: input.claveServicio,
                    modalidad: input.modalidad,
                    valor: input.valor,
                    moneda: input.moneda,
                    vigenteDesde: new Date(input.vigenteDesde),
                    vigenteHasta: input.vigenteHasta ? new Date(input.vigenteHasta) : null,
                    creadaPorId: actor.userId,
                }, select: selectPublic });
                await recordAudit(tx, { actorId: actor.userId, entity: "TarifaConvenio", entityId: tarifa.id, operation: "CREAR", after: tarifa, requestId });
                return publicTarifa(tarifa);
            }, { isolationLevel: "Serializable" });
        } catch (error) {
            if (isOverlapError(error)) throw new HttpError(409, "TARIFF_PERIOD_CONFLICT", "La vigencia se solapa con otra tarifa del mismo servicio y convenio.");
            throw error;
        }
    }

    async function update(actor, id, input, requestId) {
        requireAdmin(actor);
        try {
            return await prisma.$transaction(async (tx) => {
                const before = await tx.tarifaConvenio.findUnique({ where: { id }, select: selectPublic });
                if (!before) throw new HttpError(404, "TARIFF_NOT_FOUND", "Tarifa no encontrada.");
                const modalidad = input.modalidad || before.modalidad;
                const valor = input.valor ?? before.valor;
                if (modalidad === "DESCUENTO_PORCENTUAL" && Number(valor) > 100) {
                    throw new HttpError(400, "INVALID_TARIFF_PERCENTAGE", "El descuento porcentual debe estar entre 0 y 100.");
                }
                const startsAt = new Date(input.vigenteDesde);
                if (startsAt <= before.vigenteDesde) {
                    throw new HttpError(409, "TARIFF_VERSION_DATE_INVALID", "La nueva versión debe iniciar después de la versión existente.");
                }
                const convenio = await tx.convenio.findUnique({ where: { id: before.convenioId }, select: { activo: true } });
                if (!convenio?.activo) throw new HttpError(409, "CONVENIO_INACTIVE", "No se puede versionar una tarifa para un convenio inactivo.");

                if (before.vigenteHasta === null || before.vigenteHasta > startsAt) {
                    await tx.tarifaConvenio.update({ where: { id }, data: { vigenteHasta: startsAt } });
                }
                const successor = await tx.tarifaConvenio.create({
                    data: {
                        convenioId: before.convenioId,
                        claveServicio: before.claveServicio,
                        modalidad,
                        valor,
                        moneda: input.moneda || before.moneda,
                        vigenteDesde: startsAt,
                        vigenteHasta: input.vigenteHasta === undefined || input.vigenteHasta === null ? null : new Date(input.vigenteHasta),
                        creadaPorId: actor.userId,
                        activo: true,
                    },
                    select: selectPublic,
                });
                await recordAudit(tx, { actorId: actor.userId, entity: "TarifaConvenio", entityId: id, operation: "VERSIONAR", before, after: successor, requestId });
                return publicTarifa(successor);
            }, { isolationLevel: "Serializable" });
        } catch (error) {
            if (isOverlapError(error)) throw new HttpError(409, "TARIFF_PERIOD_CONFLICT", "La vigencia se solapa con otra tarifa del mismo servicio y convenio.");
            if (error?.code === "P2034") throw new HttpError(409, "CONCURRENT_TARIFF_CHANGE", "La tarifa cambió durante la operación. Vuelve a intentarlo.");
            throw error;
        }
    }

    async function setActive(actor, id, active, requestId) {
        requireAdmin(actor);
        return prisma.$transaction(async (tx) => {
            const before = await tx.tarifaConvenio.findUnique({ where: { id }, select: selectPublic });
            if (!before) throw new HttpError(404, "TARIFF_NOT_FOUND", "Tarifa no encontrada.");
            if (before.activo === active) return publicTarifa(before);
            const after = await tx.tarifaConvenio.update({ where: { id }, data: { activo: active }, select: selectPublic });
            await recordAudit(tx, { actorId: actor.userId, entity: "TarifaConvenio", entityId: id, operation: active ? "ACTIVAR" : "DESACTIVAR", before, after, requestId });
            return publicTarifa(after);
        }, { isolationLevel: "Serializable" });
    }

    return Object.freeze({ create, get, list, setActive, update });
}

module.exports = { createTarifasService, publicTarifa };

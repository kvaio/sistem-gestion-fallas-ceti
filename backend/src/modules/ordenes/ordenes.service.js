const { randomUUID } = require("crypto");
const HttpError = require("../../shared/httpError");

const statuses = ["RECEPCION", "DIAGNOSTICO", "REPARACION", "CONTROL_CALIDAD", "ENTREGA"];
const equipoSelect = { id: true, tipo: true, marca: true, modelo: true, numeroSerie: true, descripcion: true, convenioId: true };
const ordenSelect = {
    id: true, folio: true, equipoId: true, tecnicoId: true, recepcionistaId: true,
    estatus: true, prioridad: true, diagnostico: true, reparacionRealizada: true,
    costo: true, comision: true, convenioIdAplicado: true, tarifaConvenioIdAplicada: true,
    tarifaModalidadAplicada: true, tarifaValorAplicado: true, precioListaServicio: true,
    importeDescuento: true, servicioNeto: true, refaccionesMaterialesImporte: true,
    comisionPorcentajeAplicado: true, monedaSnapshot: true, condicionesComercialesSnapshot: true,
    fechaRecepcion: true, fechaEntrega: true, creadoEn: true, actualizadoEn: true,
    equipo: { select: equipoSelect },
};

const isFinanceRole = (actor) => ["ADMIN", "GERENTE"].includes(actor.role);
function publicOrder(order, actor) {
    const result = { ...order, comisionCalculada: order.servicioNeto !== null && order.servicioNeto !== undefined };
    for (const key of ["costo", "comision", "convenioIdAplicado", "tarifaConvenioIdAplicada", "tarifaModalidadAplicada", "tarifaValorAplicado", "precioListaServicio", "importeDescuento", "servicioNeto", "refaccionesMaterialesImporte", "comisionPorcentajeAplicado", "monedaSnapshot", "condicionesComercialesSnapshot"]) {
        if (result[key] && typeof result[key].toString === "function" && !["condicionesComercialesSnapshot"].includes(key)) result[key] = result[key].toString();
        if (!isFinanceRole(actor)) delete result[key];
    }
    return result;
}

function moneyCents(value) {
    const [whole, fraction = ""] = String(value).split(".");
    return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
}
function percentageUnits(value) {
    const [whole, fraction = ""] = String(value ?? "0").split(".");
    return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
}
function centsString(cents) { return `${cents / 100n}.${String(cents % 100n).padStart(2, "0")}`; }
function applyPercent(cents, percent) { return (cents * percent + 5000n) / 10000n; }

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
        return { ordenes: ordenes.map((orden) => publicOrder(orden, actor)), pagination: { page: query.page, pageSize: query.pageSize, total, totalPages: Math.ceil(total / query.pageSize) } };
    }

    async function create(actor, input) {
        assertRole(actor, ["ADMIN", "GERENTE", "RECEPCIONISTA"]);
        const convenioId = input.equipo.convenioId ?? null;
        const folio = `OS-${now().toISOString().slice(0, 10).replaceAll("-", "")}-${randomUUID().slice(0, 8).toUpperCase()}`;
        return prisma.$transaction(async (tx) => {
            const convenio = convenioId ? await tx.convenio.findUnique({ where: { id: convenioId }, select: { id: true, activo: true, descuentoPorcentaje: true, comisionPorcentaje: true, condicionesGarantia: true } }) : null;
            if (convenioId && !convenio?.activo) throw new HttpError(400, "CONVENIO_INVALID", "El convenio no existe o está inactivo.");
            let tarifa = null;
            if (convenio && input.claveServicio && input.precioListaServicio !== undefined) {
                const timestamp = now();
                tarifa = await tx.tarifaConvenio.findFirst({
                    where: { convenioId, claveServicio: input.claveServicio, activo: true, vigenteDesde: { lte: timestamp }, OR: [{ vigenteHasta: null }, { vigenteHasta: { gt: timestamp } }] },
                    orderBy: { vigenteDesde: "desc" },
                });
            }
            const commercial = {};
            if (convenio) {
                commercial.convenioIdAplicado = convenio.id;
                commercial.comisionPorcentajeAplicado = convenio.comisionPorcentaje;
                commercial.condicionesComercialesSnapshot = { convenioId: convenio.id, descuentoGeneralPorcentaje: convenio.descuentoPorcentaje.toString(), comisionPorcentaje: convenio.comisionPorcentaje.toString(), condicionesGarantia: convenio.condicionesGarantia };
            }
            if (input.precioListaServicio !== undefined) {
                const lista = moneyCents(input.precioListaServicio);
                const materiales = moneyCents(input.refaccionesMaterialesImporte ?? "0");
                const porcentajeConvenio = convenio ? percentageUnits(convenio.descuentoPorcentaje) : 0n;
                const porcentajeTarifa = tarifa?.modalidad === "DESCUENTO_PORCENTUAL" ? percentageUnits(tarifa.valor) : null;
                const discount = tarifa
                    ? (porcentajeTarifa !== null ? applyPercent(lista, porcentajeTarifa) : (lista > moneyCents(tarifa.valor) ? lista - moneyCents(tarifa.valor) : 0n))
                    : applyPercent(lista, porcentajeConvenio);
                const net = tarifa?.modalidad === "PRECIO_FIJO" ? moneyCents(tarifa.valor) : lista - discount;
                const commissionRate = convenio ? percentageUnits(convenio.comisionPorcentaje) : 0n;
                const commission = applyPercent(net, commissionRate);
                Object.assign(commercial, {
                    precioListaServicio: centsString(lista), importeDescuento: centsString(discount), servicioNeto: centsString(net),
                    refaccionesMaterialesImporte: centsString(materiales), comision: centsString(commission),
                    comisionPorcentajeAplicado: convenio?.comisionPorcentaje ?? "0.00", monedaSnapshot: "MXN",
                    tarifaConvenioIdAplicada: tarifa?.id ?? null,
                    tarifaModalidadAplicada: tarifa?.modalidad ?? null,
                    tarifaValorAplicado: tarifa?.valor ?? null,
                    condicionesComercialesSnapshot: {
                        ...(commercial.condicionesComercialesSnapshot || {}), claveServicio: input.claveServicio,
                        origenDescuento: tarifa ? "TARIFA_CONVENIO" : convenio ? "DESCUENTO_GENERAL_CONVENIO" : "SIN_CONVENIO",
                        modalidadTarifa: tarifa?.modalidad ?? null, valorAplicado: tarifa?.valor?.toString() ?? (convenio ? convenio.descuentoPorcentaje.toString() : "0.00"),
                        precioListaServicio: centsString(lista), importeDescuento: centsString(discount), servicioNeto: centsString(net),
                        refaccionesMaterialesImporte: centsString(materiales), porcentajeComision: convenio?.comisionPorcentaje.toString() ?? "0.00", comision: centsString(commission),
                    },
                });
            }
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
                ...commercial,
                bitacora: { create: { estatusAnterior: null, estatusNuevo: "RECEPCION", nota: "Orden recibida" } },
            }, select: ordenSelect });
            return publicOrder(orden, actor);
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
            return publicOrder(updated, actor);
        }, { isolationLevel: "Serializable" });
    }

    return Object.freeze({ create, list, setStatus });
}

module.exports = { createOrdenesService };

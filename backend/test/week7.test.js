const test = require("node:test");
const assert = require("node:assert/strict");
const { createOrdenesService } = require("../src/modules/ordenes/ordenes.service");
const { createB2bService } = require("../src/modules/b2b/b2b.service");
const { createConveniosService } = require("../src/modules/convenios/convenios.service");

const actor = (role, userId = `${role.toLowerCase()}-1`, convenioId = null) => ({ role, userId, convenioId });
const query = { page: 1, pageSize: 20, q: "", estatus: undefined };

function orderHarness({ tariff = { id: "tarifa-1", modalidad: "DESCUENTO_PORCENTUAL", valor: "20.00" } } = {}) {
  let order;
  const bitacora = [];
  const convenio = { id: "convenio-1", activo: true, descuentoPorcentaje: "10.00", comisionPorcentaje: "5.50", condicionesGarantia: "Garantía demo" };
  const equipo = { id: "equipo-1", tipo: "Laptop", marca: "Demo", modelo: "M1", numeroSerie: "SERIE-1", descripcion: null, convenioId: convenio.id };
  const db = {
    convenio: { findUnique: async () => convenio },
    tarifaConvenio: { findFirst: async () => tariff },
    equipo: { create: async ({ data }) => ({ ...equipo, ...data }) },
    ordenServicio: {
      create: async ({ data }) => {
        const { bitacora: initialLog, ...fields } = data;
        order = { id: "orden-1", ...fields, costo: "0.00", fechaRecepcion: new Date("2026-12-01T10:00:00Z"), fechaEntrega: null, creadoEn: new Date("2026-12-01T10:00:00Z"), actualizadoEn: new Date("2026-12-01T10:00:00Z"), equipo };
        if (initialLog?.create) bitacora.push({ ordenId: order.id, ...initialLog.create });
        return order;
      },
      findUnique: async () => order && ({ id: order.id, estatus: order.estatus, tecnicoId: order.tecnicoId }),
      update: async ({ data }) => { Object.assign(order, data); return order; },
      count: async () => 1,
      findMany: async () => order ? [order] : [],
    },
    bitacoraOrden: { create: async ({ data }) => { bitacora.push(data); return data; } },
    $transaction: async (operation) => typeof operation === "function" ? operation(db) : Promise.all(operation),
  };
  return { db, bitacora, getOrder: () => order };
}

test("reception creates a folio and snapshots tariff commission, then traverses all five statuses", async () => {
  const harness = orderHarness();
  const service = createOrdenesService(harness.db, { now: () => new Date("2026-12-01T10:00:00Z") });
  const receipt = await service.create(actor("RECEPCIONISTA"), {
    equipo: { tipo: "Laptop", convenioId: "convenio-1" },
    claveServicio: "DIAGNOSTICO", precioListaServicio: "1000.00", refaccionesMaterialesImporte: "200.00",
  });
  assert.match(receipt.folio, /^OS-20261201-[A-F0-9]{8}$/);
  assert.equal(receipt.estatus, "RECEPCION");
  assert.equal(receipt.comision, undefined, "reception cannot see commission");
  assert.equal(harness.getOrder().servicioNeto, "800.00", "specific tariff overrides the agreement discount");
  assert.equal(harness.getOrder().comision, "44.00", "commission is based on net service, excluding 200.00 materials");
  assert.equal(harness.getOrder().comisionPorcentajeAplicado, "5.50");
  assert.equal(harness.getOrder().tarifaConvenioIdAplicada, "tarifa-1");
  assert.deepEqual(harness.bitacora.map((entry) => entry.estatusNuevo), ["RECEPCION"]);

  const expected = ["DIAGNOSTICO", "REPARACION", "CONTROL_CALIDAD", "ENTREGA"];
  for (const estatus of expected) await service.setStatus(actor("ADMIN"), receipt.id, { estatus });
  assert.equal(harness.getOrder().estatus, "ENTREGA");
  assert.deepEqual(harness.bitacora.map((entry) => entry.estatusNuevo), ["RECEPCION", ...expected]);
  assert.equal(harness.getOrder().fechaEntrega.toISOString(), "2026-12-01T10:00:00.000Z");
});

test("order list scopes technicians to assigned work and hides commission from non-finance roles", async () => {
  const harness = orderHarness();
  const service = createOrdenesService(harness.db);
  await service.create(actor("ADMIN"), { equipo: { tipo: "Laptop", convenioId: "convenio-1" }, claveServicio: "DIAG", precioListaServicio: "100.00" });
  let technicianWhere;
  harness.db.ordenServicio.findMany = async ({ where }) => { technicianWhere = where; return [harness.getOrder()]; };
  const technicianRows = await service.list(actor("TECNICO", "tech-1"), query);
  assert.equal(technicianWhere.tecnicoId, "tech-1");
  assert.equal(technicianRows.ordenes[0].comision, undefined);
  const adminRows = await service.list(actor("ADMIN"), query);
  assert.equal(adminRows.ordenes[0].comision, "4.40");
  await assert.rejects(() => service.create(actor("TECNICO"), { equipo: { tipo: "Laptop" } }), { code: "ORDEN_FORBIDDEN" });
});

test("commission calculation uses the agreement discount when no current tariff exists and fixed tariff price when present", async () => {
  for (const { tariff, expectedNet, expectedCommission } of [
    { tariff: null, expectedNet: "900.00", expectedCommission: "49.50" },
    { tariff: { id: "fixed-1", modalidad: "PRECIO_FIJO", valor: "700.00" }, expectedNet: "700.00", expectedCommission: "38.50" },
  ]) {
    const harness = orderHarness({ tariff });
    const service = createOrdenesService(harness.db);
    await service.create(actor("ADMIN"), {
      equipo: { tipo: "Laptop", convenioId: "convenio-1" }, claveServicio: "REPARACION", precioListaServicio: "1000.00", refaccionesMaterialesImporte: "300.00",
    });
    assert.equal(harness.getOrder().servicioNeto, expectedNet);
    assert.equal(harness.getOrder().comision, expectedCommission);
  }
});

test("B2B equipment query uses only the authenticated agreement and rejects other roles", async () => {
  let whereSeen;
  const db = {
    equipo: {
      count: async ({ where }) => { whereSeen = where; return 1; },
      findMany: async ({ where }) => { whereSeen = where; return [{ id: "equipo-b2b", convenioId: where.convenioId, ordenes: [{ folio: "OS-1", estatus: "REPARACION" }] }]; },
    },
    $transaction: async (operations) => Promise.all(operations),
  };
  const service = createB2bService(db);
  const data = await service.listMisEquipos(actor("CLIENTE_B2B", "b2b-1", "convenio-propio"), { page: 1, pageSize: 20 });
  assert.deepEqual(whereSeen, { convenioId: "convenio-propio" });
  assert.equal(data.equipos[0].ordenes[0].estatus, "REPARACION");
  await assert.rejects(() => service.listMisEquipos(actor("ADMIN"), { page: 1, pageSize: 20 }), { code: "B2B_FORBIDDEN" });
});

test("B2B agreement responses omit commission values", async () => {
  const db = { convenio: { findUnique: async () => ({ id: "convenio-1", nombreEmpresa: "Empresa", descuentoPorcentaje: "10.00", comisionPorcentaje: "5.50", activo: true }) } };
  const service = createConveniosService(db);
  const result = await service.get(actor("CLIENTE_B2B", "b2b-1", "convenio-1"), "convenio-1");
  assert.equal(result.descuentoPorcentaje, "10.00");
  assert.equal(result.comisionPorcentaje, undefined);
});

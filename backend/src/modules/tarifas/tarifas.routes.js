const express = require("express");
const authenticate = require("../../middlewares/authenticate");
const validate = require("../../middlewares/validate");
const HttpError = require("../../shared/httpError");
const { requireCsrf, requireTrustedOrigin } = require("../auth/csrf");
const { prisma } = require("../auth/runtime");
const { createTarifasService } = require("./tarifas.service");
const { createTarifaSchema, idParamsSchema, listTarifasQuerySchema, statusSchema, updateTarifaSchema } = require("./tarifas.schemas");

const router = express.Router();
const tarifas = createTarifasService(prisma);
router.use(authenticate);

router.get("/", validate(listTarifasQuerySchema, "query"), async (req, res) => {
    const result = await tarifas.list(req.auth, req.validatedQuery);
    return res.status(200).json({ success: true, data: { tarifas: result.data, pagination: result.pagination } });
});

router.get("/:id", validate(idParamsSchema, "params"), async (req, res) => {
    const tarifa = await tarifas.get(req.auth, req.validatedParams.id);
    return res.status(200).json({ success: true, data: { tarifa } });
});

router.post("/", requireTrustedOrigin, requireCsrf, validate(createTarifaSchema), async (req, res) => {
    const tarifa = await tarifas.create(req.auth, req.body, req.requestId);
    return res.status(201).json({ success: true, data: { tarifa } });
});

router.patch("/:id/status", requireTrustedOrigin, requireCsrf, validate(idParamsSchema, "params"), validate(statusSchema), async (req, res) => {
    if (!["ADMIN", "GERENTE"].includes(req.auth.role)) throw new HttpError(403, "TARIFF_FORBIDDEN", "No tienes permiso para administrar tarifas.");
    const tarifa = await tarifas.setActive(req.auth, req.validatedParams.id, req.body.activo, req.requestId);
    return res.status(200).json({ success: true, data: { tarifa } });
});

router.patch("/:id", requireTrustedOrigin, requireCsrf, validate(idParamsSchema, "params"), validate(updateTarifaSchema), async (req, res) => {
    const tarifa = await tarifas.update(req.auth, req.validatedParams.id, req.body, req.requestId);
    return res.status(201).json({ success: true, data: { tarifa } });
});

module.exports = router;

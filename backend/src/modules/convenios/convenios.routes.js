const express = require("express");
const authenticate = require("../../middlewares/authenticate");
const validate = require("../../middlewares/validate");
const HttpError = require("../../shared/httpError");
const { prisma } = require("../auth/runtime");
const { requireCsrf, requireTrustedOrigin } = require("../auth/csrf");
const { createConveniosService } = require("./convenios.service");
const { createTarifasService } = require("../tarifas/tarifas.service");
const { createConvenioSchema, idParamsSchema, listConveniosQuerySchema, statusSchema, updateConvenioSchema } = require("./convenios.schemas");
const { listTarifasQuerySchema } = require("../tarifas/tarifas.schemas");

const router = express.Router();
const convenios = createConveniosService(prisma);
const tarifas = createTarifasService(prisma);
router.use(authenticate);

router.get("/", validate(listConveniosQuerySchema, "query"), async (req, res) => {
    const result = await convenios.list(req.auth, req.validatedQuery);
    return res.status(200).json({ success: true, data: { convenios: result.data, pagination: result.pagination } });
});

router.get("/me", async (req, res) => {
    if (req.auth.role !== "CLIENTE_B2B" || !req.auth.convenioId) {
        throw new HttpError(404, "CONVENIO_NOT_FOUND", "Convenio no encontrado.");
    }
    const convenio = await convenios.get(req.auth, req.auth.convenioId);
    return res.status(200).json({ success: true, data: { convenio } });
});

router.post("/", requireTrustedOrigin, requireCsrf, validate(createConvenioSchema), async (req, res) => {
    const convenio = await convenios.create(req.auth, req.body, req.requestId);
    return res.status(201).json({ success: true, data: { convenio } });
});

router.get("/:id/tarifas", validate(idParamsSchema, "params"), validate(listTarifasQuerySchema, "query"), async (req, res) => {
    const convenioId = req.validatedParams.id;
    if (req.auth.role === "CLIENTE_B2B" && req.auth.convenioId !== convenioId) {
        throw new HttpError(404, "CONVENIO_NOT_FOUND", "Convenio no encontrado.");
    }
    await convenios.get(req.auth, convenioId);
    const result = await tarifas.list(req.auth, { ...req.validatedQuery, convenioId });
    return res.status(200).json({ success: true, data: { tarifas: result.data, pagination: result.pagination } });
});

router.get("/:id", validate(idParamsSchema, "params"), async (req, res) => {
    const convenio = await convenios.get(req.auth, req.validatedParams.id);
    return res.status(200).json({ success: true, data: { convenio } });
});

router.patch("/:id", requireTrustedOrigin, requireCsrf, validate(idParamsSchema, "params"), validate(updateConvenioSchema), async (req, res) => {
    const convenio = await convenios.update(req.auth, req.validatedParams.id, req.body, req.requestId);
    return res.status(200).json({ success: true, data: { convenio } });
});

router.patch("/:id/status", requireTrustedOrigin, requireCsrf, validate(idParamsSchema, "params"), validate(statusSchema), async (req, res) => {
    const convenio = await convenios.setActive(req.auth, req.validatedParams.id, req.body.activo, req.requestId);
    return res.status(200).json({ success: true, data: { convenio } });
});

module.exports = router;

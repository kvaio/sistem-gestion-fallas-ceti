const express = require("express");
const authenticate = require("../../middlewares/authenticate");
const validate = require("../../middlewares/validate");
const HttpError = require("../../shared/httpError");
const { requireCsrf, requireTrustedOrigin } = require("../auth/csrf");
const { prisma } = require("../auth/runtime");
const { createOrdenesService } = require("./ordenes.service");
const { createOrdenSchema, idParamsSchema, listOrdenesQuerySchema, updateEstatusSchema } = require("./ordenes.schemas");

const router = express.Router();
const ordenes = createOrdenesService(prisma);
router.use(authenticate);

router.get("/", validate(listOrdenesQuerySchema, "query"), async (req, res) => {
    const result = await ordenes.list(req.auth, req.validatedQuery);
    return res.status(200).json({ success: true, data: result });
});

router.post("/", requireTrustedOrigin, requireCsrf, validate(createOrdenSchema), async (req, res) => {
    const orden = await ordenes.create(req.auth, req.body);
    return res.status(201).json({ success: true, data: { orden } });
});

router.put("/:id/estatus", requireTrustedOrigin, requireCsrf, validate(idParamsSchema, "params"), validate(updateEstatusSchema), async (req, res) => {
    const orden = await ordenes.setStatus(req.auth, req.validatedParams.id, req.body);
    return res.status(200).json({ success: true, data: { orden } });
});

module.exports = router;

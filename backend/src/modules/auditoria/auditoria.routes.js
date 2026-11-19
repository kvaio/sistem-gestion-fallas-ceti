const express = require("express");
const authenticate = require("../../middlewares/authenticate");
const validate = require("../../middlewares/validate");
const { prisma } = require("../auth/runtime");
const { createAuditService } = require("./auditoria.service");
const { z } = require("zod");

const router = express.Router();
const audit = createAuditService(prisma);
const querySchema = z.object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
    entidad: z.string().trim().min(1).max(80).optional(),
    entidadId: z.string().trim().min(1).max(36).optional(),
    operacion: z.string().trim().min(1).max(50).optional(),
}).strict();

router.use(authenticate);
router.get("/", validate(querySchema, "query"), async (req, res) => {
    const result = await audit.list(req.auth, req.validatedQuery);
    return res.status(200).json({ success: true, data: { changes: result.data, pagination: result.pagination } });
});

module.exports = router;

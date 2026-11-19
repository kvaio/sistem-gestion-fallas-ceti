const express = require("express");
const authenticate = require("../../middlewares/authenticate");
const validate = require("../../middlewares/validate");
const HttpError = require("../../shared/httpError");
const { createUsersService } = require("./users.service");
const { createUserSchema, idParamsSchema, listUsersQuerySchema, statusSchema, updateUserSchema } = require("./users.schemas");
const { prisma } = require("../auth/runtime");
const { requireCsrf, requireTrustedOrigin } = require("../auth/csrf");

const router = express.Router();
const users = createUsersService(prisma);

function requireAdmin(req, res, next) {
    if (req.auth.role !== "ADMIN") return next(new HttpError(403, "USER_MANAGEMENT_FORBIDDEN", "Solo ADMIN puede administrar usuarios."));
    next();
}

router.use(authenticate, requireAdmin);

router.get("/", validate(listUsersQuerySchema, "query"), async (req, res) => {
    const result = await users.list(req.auth, req.validatedQuery);
    return res.status(200).json({ success: true, data: { users: result.data, pagination: result.pagination } });
});

router.post("/", requireTrustedOrigin, requireCsrf, validate(createUserSchema), async (req, res) => {
    const user = await users.create(req.auth, req.body, req.requestId);
    return res.status(201).json({ success: true, data: { user } });
});

router.get("/:id", validate(idParamsSchema, "params"), async (req, res) => {
    const user = await users.get(req.auth, req.validatedParams.id);
    return res.status(200).json({ success: true, data: { user } });
});

router.patch("/:id", requireTrustedOrigin, requireCsrf, validate(idParamsSchema, "params"), validate(updateUserSchema), async (req, res) => {
    const user = await users.update(req.auth, req.validatedParams.id, req.body, req.requestId);
    return res.status(200).json({ success: true, data: { user } });
});

router.patch("/:id/status", requireTrustedOrigin, requireCsrf, validate(idParamsSchema, "params"), validate(statusSchema), async (req, res) => {
    const user = await users.setActive(req.auth, req.validatedParams.id, req.body.activo, req.requestId);
    return res.status(200).json({ success: true, data: { user } });
});

module.exports = router;

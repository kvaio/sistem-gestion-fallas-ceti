const express = require("express");
const authenticate = require("../../middlewares/authenticate");
const validate = require("../../middlewares/validate");
const { prisma } = require("../auth/runtime");
const { createB2bService } = require("./b2b.service");
const { listMisEquiposQuerySchema } = require("./b2b.schemas");

const router = express.Router();
const b2b = createB2bService(prisma);
router.use(authenticate);

router.get("/mis-equipos", validate(listMisEquiposQuerySchema, "query"), async (req, res) => {
    const result = await b2b.listMisEquipos(req.auth, req.validatedQuery);
    return res.status(200).json({ success: true, data: result });
});

module.exports = router;

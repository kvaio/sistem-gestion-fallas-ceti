const express = require("express");
const { rateLimit } = require("express-rate-limit");
const authenticate = require("../../middlewares/authenticate");
const validate = require("../../middlewares/validate");
const HttpError = require("../../shared/httpError");
const config = require("../../config/env");
const { changePasswordSchema, loginSchema } = require("./auth.schemas");
const { authService, clearAuthCookies, setAuthCookies } = require("./runtime");
const { requireCsrf, requireTrustedOrigin } = require("./csrf");

const router = express.Router();
const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    handler(req, res, next, options) {
        next(new HttpError(options.statusCode, "LOGIN_RATE_LIMITED", "Demasiados intentos. Intenta más tarde."));
    },
});

function sendSession(res, session) {
    setAuthCookies(res, session.refreshToken);
    return res.status(200).json({
        success: true,
        data: { user: session.user, accessToken: session.accessToken, expiresIn: config.accessTokenSeconds },
    });
}

router.post("/login", requireTrustedOrigin, loginLimiter, validate(loginSchema), async (req, res) => {
    return sendSession(res, await authService.login(req.body));
});

router.post("/refresh", requireTrustedOrigin, requireCsrf, async (req, res, next) => {
    try { return sendSession(res, await authService.refresh(req.cookies?.refreshToken)); }
    catch (error) { clearAuthCookies(res); return next(error); }
});

router.post("/logout", requireTrustedOrigin, requireCsrf, async (req, res, next) => {
    try {
        await authService.logout(req.cookies?.refreshToken);
        clearAuthCookies(res);
        return res.status(204).end();
    } catch (error) { return next(error); }
});

router.get("/me", authenticate, (req, res) => res.status(200).json({ success: true, data: { user: {
    id: req.auth.user.id,
    nombre: req.auth.user.nombre,
    email: req.auth.user.email,
    rol: req.auth.role,
    activo: req.auth.user.activo,
    convenioId: req.auth.convenioId,
} } }));

router.patch("/password", requireTrustedOrigin, requireCsrf, authenticate, validate(changePasswordSchema), async (req, res) => {
    await authService.changePassword(req.auth.userId, req.body);
    clearAuthCookies(res);
    return res.status(204).end();
});

module.exports = router;

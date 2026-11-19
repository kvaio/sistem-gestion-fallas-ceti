const config = require("../../config/env");
const prisma = require("../../config/database");
const { createCsrfToken } = require("./csrf");
const { createAuthService } = require("./auth.service");
const tokens = require("./tokens");

const authService = createAuthService(prisma);
const cookiePath = "/api/v1/auth";
const maxAge = config.refreshTokenDays * 24 * 60 * 60 * 1000;

function setAuthCookies(res, refreshToken) {
    const common = { secure: config.nodeEnv === "production", sameSite: "lax", maxAge };
    res.cookie("refreshToken", refreshToken, { ...common, httpOnly: true, path: cookiePath });
    res.cookie("csrfToken", createCsrfToken(), { ...common, httpOnly: false, path: "/" });
}

function clearAuthCookies(res) {
    const common = { secure: config.nodeEnv === "production", sameSite: "lax" };
    res.clearCookie("refreshToken", { ...common, httpOnly: true, path: cookiePath });
    res.clearCookie("csrfToken", { ...common, httpOnly: false, path: "/" });
}

module.exports = { authService, clearAuthCookies, cookiePath, prisma, setAuthCookies, tokens };

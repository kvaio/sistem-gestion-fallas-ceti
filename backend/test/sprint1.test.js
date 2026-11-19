const test = require("node:test");
const assert = require("node:assert/strict");
const HttpError = require("../src/shared/httpError");
const { createAuthService } = require("../src/modules/auth/auth.service");
const { createUsersService } = require("../src/modules/users/users.service");
const { createConveniosService } = require("../src/modules/convenios/convenios.service");
const { createTarifasService } = require("../src/modules/tarifas/tarifas.service");
const { clean } = require("../src/modules/auditoria/auditoria.service");
const { createCsrfToken, isValidCsrfToken, requireCsrf, requireTrustedOrigin } = require("../src/modules/auth/csrf");
const { loginSchema } = require("../src/modules/auth/auth.schemas");

const actor = (role, userId = "admin-1") => ({ role, userId, convenioId: null });
const captureError = async (promise) => { try { await promise; assert.fail("Expected operation to fail"); } catch (error) { return error; } };

test("Argon2id authentication service accepts correct credentials and creates hashed refresh session", async () => {
  const user = { id: "u-1", nombre: "Admin", email: "admin@example.test", rol: "ADMIN", activo: true, convenioId: null, passwordHash: "argon-hash" };
  let createdSession;
  const db = {
    usuario: { findUnique: async () => user },
    sesion: { create: async ({ data }) => { createdSession = { id: "s-1", familiaId: "f-1", ...data }; return createdSession; } },
    $transaction: async (fn) => fn(db),
  };
  const auth = createAuthService(db, {
    verifyPassword: async (hash, pass) => hash === "argon-hash" && pass === "correct-password",
    createRefreshToken: () => "opaque-refresh-token-value-123456789",
    hashRefreshToken: () => "a".repeat(64),
    createAccessToken: () => "signed-access-token",
    now: () => new Date("2026-11-06T12:00:00Z"),
  });
  const result = await auth.login({ email: " ADMIN@EXAMPLE.TEST ", password: "correct-password" });
  assert.equal(result.user.rol, "ADMIN");
  assert.equal(result.accessToken, "signed-access-token");
  assert.equal(createdSession.tokenHash, "a".repeat(64));
  assert.equal(JSON.stringify(result).includes("passwordHash"), false);
});

test("wrong password, missing user, and inactive user return the same generic login error", async () => {
  for (const { currentUser, password } of [
    { currentUser: { id: "u-1", passwordHash: "h", activo: true }, password: "wrong" },
    { currentUser: null, password: "wrong" },
    { currentUser: { id: "u-1", passwordHash: "h", activo: false }, password: "correct-password" },
  ]) {
    const db = { usuario: { findUnique: async () => currentUser }, $transaction: async (fn) => fn(db) };
    const auth = createAuthService(db, { verifyPassword: async (hash, pass) => hash === "h" && pass === "correct-password", hashPassword: async () => "dummy" });
    const error = await captureError(auth.login({ email: "a@example.test", password }));
    assert.equal(error.status, 401);
    assert.equal(error.code, "INVALID_CREDENTIALS");
    assert.equal(error.message, "Email o contraseña incorrectos.");
  }
});

test("refresh rotates once and replay revokes the full session family", async () => {
  const baseTime = new Date("2026-11-06T12:00:00Z");
  const rows = new Map([[
    "old-hash", { id: "old", usuarioId: "u1", familiaId: "family", tokenHash: "old-hash", revocadoEn: null, expiraEn: new Date(baseTime.getTime() + 3600000), usuario: { id: "u1", nombre: "A", email: "a@b.test", rol: "ADMIN", activo: true } },
  ]]);
  let count = 0;
  const session = {
    findUnique: async ({ where }) => [...rows.values()].find((row) => row.tokenHash === where.tokenHash) || null,
    updateMany: async ({ where, data }) => { let updated = 0; for (const row of rows.values()) if ((!where.id || row.id === where.id) && (!where.familiaId || row.familiaId === where.familiaId) && (!where.revocadoEn || row.revocadoEn === where.revocadoEn)) { Object.assign(row, data); updated++; } return { count: updated }; },
    create: async ({ data }) => { const row = { id: `s${++count}`, familiaId: data.familiaId || "family", ...data }; rows.set(row.id, row); return row; },
  };
  const db = { sesion: session, $transaction: async (fn) => fn(db) };
  const oldToken = "old-refresh-token-value-that-is-over-32-bytes";
  const nextToken = "next-refresh-token-value-that-is-over-32-bytes";
  const auth = createAuthService(db, { hashRefreshToken: (token) => token === oldToken ? "old-hash" : `${token}-hash`, createRefreshToken: () => nextToken, createAccessToken: () => "access", now: () => baseTime });
  const rotated = await auth.refresh(oldToken);
  assert.equal(rotated.refreshToken, nextToken);
  assert.ok(rows.get("old-hash").revocadoEn);
  const replay = await captureError(auth.refresh(oldToken));
  assert.equal(replay.code, "INVALID_REFRESH_TOKEN");
  assert.ok([...rows.values()].every((row) => row.revocadoEn));
});

test("expired refresh sessions are rejected and revoked", async () => {
  let revokedFamily = false;
  const expiredToken = "expired-refresh-token-that-is-longer-than-32-bytes";
  const db = {
    sesion: {
      findUnique: async () => ({ familiaId: "f-expired", revocadoEn: null, expiraEn: new Date("2020-01-01"), usuario: { activo: true } }),
      updateMany: async ({ where }) => { revokedFamily = where.familiaId === "f-expired"; return { count: 1 }; },
    },
    $transaction: async (fn) => fn(db),
  };
  const auth = createAuthService(db, { hashRefreshToken: () => "hash", now: () => new Date("2026-11-06") });
  const error = await captureError(auth.refresh(expiredToken));
  assert.equal(error.status, 401);
  assert.equal(revokedFamily, true);
});

test("logout revokes all sessions in a refresh family", async () => {
  let familyRevoked = false;
  const db = {
    sesion: { findUnique: async () => ({ familiaId: "fam" }) },
    $transaction: async (fn) => fn(db),
  };
  db.sesion.updateMany = async ({ where }) => { familyRevoked = where.familiaId === "fam"; return { count: 2 }; };
  const auth = createAuthService(db, { hashRefreshToken: () => "hash", now: () => new Date() });
  await auth.logout("token");
  assert.equal(familyRevoked, true);
});

test("only ADMIN can manage users; last active ADMIN cannot be deactivated", async () => {
  const service = createUsersService({});
  assert.equal((await captureError(service.list(actor("GERENTE"), { page: 1, pageSize: 20, q: "" }))).status, 403);
  const user = { id: "admin-1", rol: "ADMIN", activo: true };
  const tx = { usuario: { findUnique: async () => user, count: async () => 1 } };
  const db = { $transaction: async (fn) => fn(tx) };
  const protectedUsers = createUsersService(db);
  const error = await captureError(protectedUsers.setActive(actor("ADMIN", "admin-2"), "admin-1", false));
  assert.equal(error.code, "LAST_ACTIVE_ADMIN");
});

test("user mutation persists hash only, writes sanitized audit, and deactivation is logical", async () => {
  const user = { id: "u-2", nombre: "Tecnico", email: "t@example.test", rol: "TECNICO", activo: true, convenioId: null, passwordHash: "old-hash" };
  const auditRows = [];
  let sessionRevoked = false;
  const tx = {
    usuario: { findUnique: async () => ({ ...user }), update: async ({ data }) => { Object.assign(user, data); return { ...user }; }, count: async () => 3 },
    sesion: { updateMany: async () => { sessionRevoked = true; } },
    convenio: { findUnique: async () => null },
    auditoriaCambio: { create: async ({ data }) => { auditRows.push(data); return data; } },
  };
  const db = { $transaction: async (fn) => fn(tx) };
  const service = createUsersService(db, { hashPassword: async () => "new-hash", now: () => new Date() });
  await service.update(actor("ADMIN"), "u-2", { password: "another-secure-password" }, "req-1");
  assert.equal(user.passwordHash, "new-hash");
  assert.equal(sessionRevoked, true);
  assert.equal(JSON.stringify(auditRows).includes("new-hash"), false);
  await service.setActive(actor("ADMIN"), "u-2", false, "req-2");
  assert.equal(user.activo, false);
  assert.ok(auditRows.some((row) => row.operacion === "DESACTIVAR"));
});

test("unknown fields and weak login input are rejected by request schemas", () => {
  assert.equal(loginSchema.safeParse({ email: "x@example.com", password: "x", role: "ADMIN" }).success, false);
  assert.equal(loginSchema.safeParse({ email: "bad", password: "long-password" }).success, false);
});

test("ADMIN and GERENTE can create audited agreements; other roles are forbidden", async () => {
  const audits = [];
  const tx = {
    convenio: { create: async ({ data }) => ({ id: "c1", activo: true, descuentoPorcentaje: "0.00", comisionPorcentaje: "0.00", ...data }) },
    auditoriaCambio: { create: async ({ data }) => { audits.push(data); return data; } },
  };
  const service = createConveniosService({ $transaction: async (fn) => fn(tx) });
  const input = { nombreEmpresa: "Empresa Uno", descuentoPorcentaje: "10", comisionPorcentaje: "5" };
  await service.create(actor("GERENTE", "g1"), input, "req1");
  assert.equal(audits[0].actorUsuarioId, "g1");
  assert.equal(audits[0].entidad, "Convenio");
  assert.equal((await captureError(service.create(actor("TECNICO"), input))).status, 403);
});

test("agreement updates and status changes write before/after audit records", async () => {
  const row = { id: "c1", nombreEmpresa: "Empresa Uno", activo: true, descuentoPorcentaje: "2.00", comisionPorcentaje: "3.00" };
  const audit = [];
  const tx = {
    convenio: { findUnique: async () => ({ ...row }), update: async ({ data }) => { Object.assign(row, data); return { ...row }; } },
    auditoriaCambio: { create: async ({ data }) => { audit.push(data); return data; } },
  };
  const service = createConveniosService({ $transaction: async (fn) => fn(tx) });
  await service.update(actor("ADMIN"), "c1", { nombreEmpresa: "Empresa Dos" }, "r1");
  await service.setActive(actor("GERENTE", "g1"), "c1", false, "r2");
  assert.equal(row.nombreEmpresa, "Empresa Dos");
  assert.equal(row.activo, false);
  assert.equal(audit[0].valoresAnteriores.nombreEmpresa, "Empresa Uno");
  assert.equal(audit[1].operacion, "DESACTIVAR");
});

test("tariff create, versioning and deactivation preserve history and audit", async () => {
  const current = { id: "t1", convenioId: "c1", claveServicio: "diagnostico", modalidad: "DESCUENTO_PORCENTUAL", valor: { toString: () => "10.00" }, moneda: "MXN", activo: true, vigenteDesde: new Date("2026-01-01"), vigenteHasta: null, creadaEn: new Date("2026-01-01"), creadaPorId: "u1" };
  const rows = [current]; const audit = [];
  const tx = {
    convenio: { findUnique: async () => ({ id: "c1", activo: true }) },
    tarifaConvenio: {
      findUnique: async ({ where }) => { const row = rows.find((item) => item.id === where.id); return row ? { ...row } : null; },
      create: async ({ data }) => { const row = { ...data, id: `t${rows.length + 1}`, valor: { toString: () => String(data.valor) }, creadaEn: new Date(), creadaPorId: "admin" }; rows.push(row); return row; },
      update: async ({ where, data }) => { const row = rows.find((item) => item.id === where.id); Object.assign(row, data); return row; },
    },
    auditoriaCambio: { create: async ({ data }) => { audit.push(data); return data; } },
  };
  const service = createTarifasService({ $transaction: async (fn) => fn(tx) });
  await service.create(actor("ADMIN"), { convenioId: "c1", claveServicio: "diagnostico", modalidad: "DESCUENTO_PORCENTUAL", valor: "10", moneda: "MXN", vigenteDesde: "2026-01-01T00:00:00Z" }, "r1");
  const next = await service.update(actor("GERENTE", "g1"), "t1", { vigenteDesde: "2027-01-01T00:00:00Z", valor: "12" }, "r2");
  await service.setActive(actor("ADMIN"), next.id, false, "r3");
  assert.equal(rows.length, 3);
  assert.equal(current.vigenteHasta.toISOString(), "2027-01-01T00:00:00.000Z");
  assert.equal(next.id, "t3");
  assert.equal(audit[1].operacion, "VERSIONAR");
  assert.equal(audit[2].operacion, "DESACTIVAR");
});

test("B2B tariff listing is always scoped to the authenticated agreement", async () => {
  let where;
  const prisma = {
    tarifaConvenio: { count: async (args) => { where = args.where; return 0; }, findMany: async () => [] },
    $transaction: async (ops) => Promise.all(ops),
  };
  const service = createTarifasService(prisma, { now: () => new Date("2026-11-06T12:00:00Z") });
  await service.list({ role: "CLIENTE_B2B", convenioId: "company-a" }, { page: 1, pageSize: 20, q: "", convenioId: "company-b" });
  assert.equal(where.convenioId, "company-a");
  assert.equal(where.activo, true);
});

test("audit sanitizer removes passwords, tokens and hashes", () => {
  const safe = clean({ passwordHash: "secret", refreshToken: "token", nested: { Authorization: "bearer", role: "ADMIN" } });
  assert.deepEqual(safe, { nested: { role: "ADMIN" } });
});

test("CSRF tokens are signed and tampering is rejected", () => {
  const token = createCsrfToken();
  assert.equal(isValidCsrfToken(token), true);
  assert.equal(isValidCsrfToken(`${token}x`), false);
});

test("cookie-backed mutations reject CSRF mismatch and untrusted origins", () => {
  const run = (middleware, req) => new Promise((resolve) => middleware(req, {}, (error) => resolve(error)));
  const baseReq = { get: (name) => name === "Origin" ? "https://not-trusted.invalid" : undefined, cookies: {}, headers: {} };
  return Promise.all([
    run(requireTrustedOrigin, baseReq).then((error) => assert.equal(error.code, "ORIGIN_NOT_ALLOWED")),
    run(requireCsrf, { ...baseReq, get: () => "bad", cookies: { csrfToken: "csrf" } }).then((error) => assert.equal(error.code, "CSRF_INVALID")),
  ]);
});

test("JWT verification rejects invalid and expired tokens", async () => {
  const jwt = require("jsonwebtoken");
  const config = require("../src/config/env");
  const { verifyAccessToken } = require("../src/modules/auth/tokens");
  assert.equal((await captureError(Promise.resolve().then(() => verifyAccessToken("invalid.token.value")))).status, 401);
  const expired = jwt.sign({ role: "ADMIN", sid: "s1" }, config.jwtSecret, { algorithm: "HS256", subject: "u1", issuer: config.jwtIssuer, audience: config.jwtAudience, expiresIn: -1, jwtid: "j1" });
  assert.equal((await captureError(Promise.resolve().then(() => verifyAccessToken(expired)))).status, 401);
});

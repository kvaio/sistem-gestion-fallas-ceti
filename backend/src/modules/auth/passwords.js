const argon2 = require("argon2");

const options = Object.freeze({ type: argon2.argon2id, memoryCost: 19 * 1024, timeCost: 2, parallelism: 1 });

async function hashPassword(password) {
    return argon2.hash(password, options);
}

async function verifyPassword(hash, password) {
    try { return await argon2.verify(hash, password, { type: argon2.argon2id }); }
    catch { return false; }
}

module.exports = { hashPassword, verifyPassword };

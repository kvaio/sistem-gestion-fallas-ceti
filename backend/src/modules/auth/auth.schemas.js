const { z } = require("zod");

const loginSchema = z.object({
    email: z.email().max(254).transform((value) => value.trim().toLowerCase()),
    password: z.string().min(1).max(1024),
}).strict();

const changePasswordSchema = z.object({
    currentPassword: z.string().min(1).max(1024),
    newPassword: z.string().min(12).max(1024),
}).strict();

const initialAdminSchema = z.object({
    nombre: z.string().trim().min(2).max(120),
    email: z.email().max(254).transform((value) => value.trim().toLowerCase()),
    password: z.string().min(14).max(1024),
}).strict();

module.exports = { changePasswordSchema, initialAdminSchema, loginSchema };

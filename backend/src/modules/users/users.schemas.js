const { z } = require("zod");

const roles = ["ADMIN", "GERENTE", "TECNICO", "RECEPCIONISTA", "CLIENTE_B2B"];
const roleSchema = z.enum(roles);
const createUserSchema = z.object({
    nombre: z.string().trim().min(2).max(120),
    email: z.email().max(254).transform((value) => value.trim().toLowerCase()),
    password: z.string().min(12).max(1024),
    rol: roleSchema,
    convenioId: z.uuid().nullable().optional(),
}).strict();

const updateUserSchema = z.object({
    nombre: z.string().trim().min(2).max(120).optional(),
    email: z.email().max(254).transform((value) => value.trim().toLowerCase()).optional(),
    password: z.string().min(12).max(1024).optional(),
    rol: roleSchema.optional(),
    convenioId: z.uuid().nullable().optional(),
}).strict().refine((value) => Object.keys(value).length > 0, "Debe enviarse al menos un campo.");

const statusSchema = z.object({ activo: z.boolean() }).strict();
const listUsersQuerySchema = z.object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
    q: z.string().trim().max(120).default(""),
    rol: roleSchema.optional(),
    activo: z.enum(["true", "false"]).transform((value) => value === "true").optional(),
}).strict();
const idParamsSchema = z.object({ id: z.uuid() }).strict();

module.exports = { createUserSchema, idParamsSchema, listUsersQuerySchema, roles, statusSchema, updateUserSchema };

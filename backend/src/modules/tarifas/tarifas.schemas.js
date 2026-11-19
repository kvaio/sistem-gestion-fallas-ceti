const { z } = require("zod");

const amount = z.union([z.string(), z.number()])
    .transform((value) => String(value).trim())
    .refine((value) => /^\d{1,10}(?:\.\d{1,2})?$/.test(value), "Importe inválido; usa hasta dos decimales.");
const percentValue = amount.refine((value) => Number(value) <= 100, "El descuento porcentual debe estar entre 0 y 100.");
const isoDate = z.iso.datetime({ offset: true });

const base = {
    convenioId: z.uuid(),
    claveServicio: z.string().trim().min(1).max(100),
    modalidad: z.enum(["PRECIO_FIJO", "DESCUENTO_PORCENTUAL"]),
    valor: amount,
    moneda: z.literal("MXN").default("MXN"),
    vigenteDesde: isoDate,
    vigenteHasta: isoDate.nullable().optional(),
};

const createTarifaSchema = z.object(base).strict().superRefine((value, ctx) => {
    if (value.modalidad === "DESCUENTO_PORCENTUAL" && Number(value.valor) > 100) {
        ctx.addIssue({ code: "custom", path: ["valor"], message: "El descuento porcentual no puede exceder 100." });
    }
    if (value.vigenteHasta && new Date(value.vigenteHasta) <= new Date(value.vigenteDesde)) {
        ctx.addIssue({ code: "custom", path: ["vigenteHasta"], message: "La fecha final debe ser posterior a la inicial." });
    }
});

const updateTarifaSchema = z.object({
    modalidad: base.modalidad.optional(),
    valor: amount.optional(),
    moneda: z.literal("MXN").optional(),
    vigenteDesde: isoDate,
    vigenteHasta: isoDate.nullable().optional(),
}).strict().superRefine((value, ctx) => {
    if (value.modalidad === "DESCUENTO_PORCENTUAL" && value.valor !== undefined && Number(value.valor) > 100) {
        ctx.addIssue({ code: "custom", path: ["valor"], message: "El descuento porcentual no puede exceder 100." });
    }
    if (value.vigenteHasta && new Date(value.vigenteHasta) <= new Date(value.vigenteDesde)) {
        ctx.addIssue({ code: "custom", path: ["vigenteHasta"], message: "La fecha final debe ser posterior a la inicial." });
    }
});

const listTarifasQuerySchema = z.object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
    q: z.string().trim().max(100).default(""),
    convenioId: z.uuid().optional(),
    modalidad: z.enum(["PRECIO_FIJO", "DESCUENTO_PORCENTUAL"]).optional(),
    activo: z.enum(["true", "false"]).transform((value) => value === "true").optional(),
}).strict();

const idParamsSchema = z.object({ id: z.uuid() }).strict();
const statusSchema = z.object({ activo: z.boolean() }).strict();

module.exports = { createTarifaSchema, idParamsSchema, listTarifasQuerySchema, statusSchema, updateTarifaSchema };

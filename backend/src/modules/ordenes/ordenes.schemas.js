const { z } = require("zod");

const optionalText = (max) => z.string().trim().max(max).nullable().optional();
const equipoSchema = z.object({
    tipo: z.string().trim().min(1).max(100),
    marca: optionalText(100),
    modelo: optionalText(100),
    numeroSerie: optionalText(120),
    descripcion: optionalText(1000),
    convenioId: z.uuid().nullable().optional(),
}).strict();

const createOrdenSchema = z.object({
    equipo: equipoSchema,
    prioridad: z.enum(["BAJA", "MEDIA", "ALTA", "URGENTE"]).optional(),
    diagnostico: optionalText(4000),
    claveServicio: z.string().trim().min(1).max(100).optional(),
    precioListaServicio: z.union([z.string(), z.number()]).transform((value) => String(value).trim()).refine((value) => /^\d{1,10}(?:\.\d{1,2})?$/.test(value), "Precio de lista inválido; usa hasta dos decimales.").optional(),
    refaccionesMaterialesImporte: z.union([z.string(), z.number()]).transform((value) => String(value).trim()).refine((value) => /^\d{1,10}(?:\.\d{1,2})?$/.test(value), "Importe de materiales inválido; usa hasta dos decimales.").optional(),
}).strict().superRefine((value, ctx) => {
    if ((value.claveServicio === undefined) !== (value.precioListaServicio === undefined)) {
        ctx.addIssue({ code: "custom", path: ["claveServicio"], message: "Clave de servicio y precio de lista deben enviarse juntos." });
    }
    if (value.refaccionesMaterialesImporte !== undefined && value.precioListaServicio === undefined) {
        ctx.addIssue({ code: "custom", path: ["refaccionesMaterialesImporte"], message: "Los materiales requieren el precio de lista del servicio." });
    }
});

const listOrdenesQuerySchema = z.object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
    q: z.string().trim().max(120).default(""),
    estatus: z.enum(["RECEPCION", "DIAGNOSTICO", "REPARACION", "CONTROL_CALIDAD", "ENTREGA"]).optional(),
}).strict();

const idParamsSchema = z.object({ id: z.uuid() }).strict();
const updateEstatusSchema = z.object({
    estatus: z.enum(["RECEPCION", "DIAGNOSTICO", "REPARACION", "CONTROL_CALIDAD", "ENTREGA"]),
    nota: optionalText(1000),
}).strict();

module.exports = { createOrdenSchema, idParamsSchema, listOrdenesQuerySchema, updateEstatusSchema };

const { z } = require("zod");

const percentage = z.union([z.string(), z.number()])
    .transform((value) => String(value).trim())
    .refine((value) => /^\d{1,3}(?:\.\d{1,2})?$/.test(value) && Number(value) <= 100, "El porcentaje debe estar entre 0 y 100, con máximo dos decimales.");
const optionalText = (max) => z.string().trim().max(max).nullable().optional();
const email = z.email().max(254).transform((value) => value.trim().toLowerCase()).nullable().optional();
const rfc = z.string().trim().toUpperCase().regex(/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/, "RFC inválido.").nullable().optional();

const fields = {
    nombreEmpresa: z.string().trim().min(2).max(160),
    razonSocial: optionalText(180),
    rfc,
    contacto: optionalText(120),
    email,
    telefono: z.string().trim().max(30).regex(/^[+\d\s().-]*$/).nullable().optional(),
    descuentoPorcentaje: percentage,
    comisionPorcentaje: percentage,
    condicionesGarantia: optionalText(2000),
};

const createConvenioSchema = z.object(fields).extend({
    descuentoPorcentaje: percentage.optional(),
    comisionPorcentaje: percentage.optional(),
}).strict();

const updateConvenioSchema = z.object({
    nombreEmpresa: fields.nombreEmpresa.optional(),
    razonSocial: fields.razonSocial,
    rfc: fields.rfc,
    contacto: fields.contacto,
    email: fields.email,
    telefono: fields.telefono,
    descuentoPorcentaje: percentage.optional(),
    comisionPorcentaje: percentage.optional(),
    condicionesGarantia: fields.condicionesGarantia,
}).strict().refine((value) => Object.keys(value).length > 0, "Debe enviarse al menos un campo.");

const listConveniosQuerySchema = z.object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
    q: z.string().trim().max(120).default(""),
    activo: z.enum(["true", "false"]).transform((value) => value === "true").optional(),
}).strict();
const idParamsSchema = z.object({ id: z.uuid() }).strict();
const statusSchema = z.object({ activo: z.boolean() }).strict();

module.exports = { createConvenioSchema, idParamsSchema, listConveniosQuerySchema, statusSchema, updateConvenioSchema };

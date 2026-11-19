-- CreateEnum
CREATE TYPE "ModalidadTarifa" AS ENUM ('PRECIO_FIJO', 'DESCUENTO_PORCENTUAL');

-- CreateEnum
CREATE TYPE "OrigenAuditoria" AS ENUM ('ADMINISTRATIVO', 'AUTOMATICO');

-- AlterTable
ALTER TABLE "OrdenServicio" ADD COLUMN     "comisionPorcentajeAplicado" DECIMAL(5,2),
ADD COLUMN     "condicionesComercialesSnapshot" JSONB,
ADD COLUMN     "convenioIdAplicado" TEXT,
ADD COLUMN     "importeDescuento" DECIMAL(12,2),
ADD COLUMN     "monedaSnapshot" CHAR(3),
ADD COLUMN     "precioListaServicio" DECIMAL(12,2),
ADD COLUMN     "refaccionesMaterialesImporte" DECIMAL(12,2),
ADD COLUMN     "servicioNeto" DECIMAL(12,2),
ADD COLUMN     "tarifaConvenioIdAplicada" TEXT,
ADD COLUMN     "tarifaModalidadAplicada" "ModalidadTarifa",
ADD COLUMN     "tarifaValorAplicado" DECIMAL(12,2);

-- CreateTable
CREATE TABLE "Sesion" (
    "id" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "familiaId" TEXT NOT NULL,
    "tokenHash" CHAR(64) NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiraEn" TIMESTAMP(3) NOT NULL,
    "revocadoEn" TIMESTAMP(3),
    "ultimoUsoEn" TIMESTAMP(3),
    "reemplazoDeId" TEXT,

    CONSTRAINT "Sesion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TarifaConvenio" (
    "id" TEXT NOT NULL,
    "convenioId" TEXT NOT NULL,
    "claveServicio" VARCHAR(100) NOT NULL,
    "modalidad" "ModalidadTarifa" NOT NULL,
    "valor" DECIMAL(12,2) NOT NULL,
    "moneda" CHAR(3) NOT NULL DEFAULT 'MXN',
    "vigenteDesde" TIMESTAMP(3) NOT NULL,
    "vigenteHasta" TIMESTAMP(3),
    "creadaEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "creadaPorId" TEXT NOT NULL,

    CONSTRAINT "TarifaConvenio_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditoriaCambio" (
    "id" TEXT NOT NULL,
    "actorUsuarioId" TEXT,
    "origen" "OrigenAuditoria" NOT NULL DEFAULT 'ADMINISTRATIVO',
    "entidad" VARCHAR(80) NOT NULL,
    "entidadId" VARCHAR(36) NOT NULL,
    "operacion" VARCHAR(50) NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "valoresAnteriores" JSONB,
    "valoresNuevos" JSONB,
    "requestId" VARCHAR(100),

    CONSTRAINT "AuditoriaCambio_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Sesion_tokenHash_key" ON "Sesion"("tokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "Sesion_reemplazoDeId_key" ON "Sesion"("reemplazoDeId");

-- CreateIndex
CREATE INDEX "Sesion_usuarioId_revocadoEn_idx" ON "Sesion"("usuarioId", "revocadoEn");

-- CreateIndex
CREATE INDEX "Sesion_familiaId_idx" ON "Sesion"("familiaId");

-- CreateIndex
CREATE INDEX "Sesion_expiraEn_idx" ON "Sesion"("expiraEn");

-- CreateIndex
CREATE INDEX "TarifaConvenio_convenioId_claveServicio_vigenteHasta_idx" ON "TarifaConvenio"("convenioId", "claveServicio", "vigenteHasta");

-- CreateIndex
CREATE INDEX "TarifaConvenio_creadaPorId_creadaEn_idx" ON "TarifaConvenio"("creadaPorId", "creadaEn");

-- CreateIndex
CREATE UNIQUE INDEX "TarifaConvenio_convenioId_claveServicio_vigenteDesde_key" ON "TarifaConvenio"("convenioId", "claveServicio", "vigenteDesde");

-- CreateIndex
CREATE INDEX "AuditoriaCambio_actorUsuarioId_fecha_idx" ON "AuditoriaCambio"("actorUsuarioId", "fecha");

-- CreateIndex
CREATE INDEX "AuditoriaCambio_entidad_entidadId_fecha_idx" ON "AuditoriaCambio"("entidad", "entidadId", "fecha");

-- CreateIndex
CREATE INDEX "AuditoriaCambio_fecha_idx" ON "AuditoriaCambio"("fecha");

-- CreateIndex
CREATE INDEX "OrdenServicio_convenioIdAplicado_idx" ON "OrdenServicio"("convenioIdAplicado");

-- CreateIndex
CREATE INDEX "OrdenServicio_tarifaConvenioIdAplicada_idx" ON "OrdenServicio"("tarifaConvenioIdAplicada");

-- AddForeignKey
ALTER TABLE "Sesion" ADD CONSTRAINT "Sesion_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Sesion" ADD CONSTRAINT "Sesion_reemplazoDeId_fkey" FOREIGN KEY ("reemplazoDeId") REFERENCES "Sesion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TarifaConvenio" ADD CONSTRAINT "TarifaConvenio_convenioId_fkey" FOREIGN KEY ("convenioId") REFERENCES "Convenio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TarifaConvenio" ADD CONSTRAINT "TarifaConvenio_creadaPorId_fkey" FOREIGN KEY ("creadaPorId") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditoriaCambio" ADD CONSTRAINT "AuditoriaCambio_actorUsuarioId_fkey" FOREIGN KEY ("actorUsuarioId") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrdenServicio" ADD CONSTRAINT "OrdenServicio_convenioIdAplicado_fkey" FOREIGN KEY ("convenioIdAplicado") REFERENCES "Convenio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrdenServicio" ADD CONSTRAINT "OrdenServicio_tarifaConvenioIdAplicada_fkey" FOREIGN KEY ("tarifaConvenioIdAplicada") REFERENCES "TarifaConvenio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Integrity CHECKs not expressible in Prisma Schema.
ALTER TABLE "Sesion"
    ADD CONSTRAINT "Sesion_expira_despues_de_creacion_check"
        CHECK ("expiraEn" > "creadoEn"),
    ADD CONSTRAINT "Sesion_revocacion_no_anterior_a_creacion_check"
        CHECK ("revocadoEn" IS NULL OR "revocadoEn" >= "creadoEn"),
    ADD CONSTRAINT "Sesion_hash_sha256_hex_check"
        CHECK ("tokenHash" ~ '^[0-9a-f]{64}$'),
    ADD CONSTRAINT "Sesion_no_auto_reemplazo_check"
        CHECK ("reemplazoDeId" IS NULL OR "reemplazoDeId" <> "id");

ALTER TABLE "Convenio"
    ADD CONSTRAINT "Convenio_descuento_porcentaje_rango_check"
        CHECK ("descuentoPorcentaje" BETWEEN 0 AND 100),
    ADD CONSTRAINT "Convenio_comision_porcentaje_rango_check"
        CHECK ("comisionPorcentaje" BETWEEN 0 AND 100);

ALTER TABLE "TarifaConvenio"
    ADD CONSTRAINT "TarifaConvenio_valor_por_modalidad_check"
        CHECK (
            ("modalidad" = 'PRECIO_FIJO' AND "valor" >= 0)
            OR ("modalidad" = 'DESCUENTO_PORCENTUAL' AND "valor" BETWEEN 0 AND 100)
        ),
    ADD CONSTRAINT "TarifaConvenio_vigencia_valida_check"
        CHECK ("vigenteHasta" IS NULL OR "vigenteHasta" > "vigenteDesde"),
    ADD CONSTRAINT "TarifaConvenio_clave_servicio_no_vacia_check"
        CHECK (length(btrim("claveServicio")) > 0);

ALTER TABLE "AuditoriaCambio"
    ADD CONSTRAINT "AuditoriaCambio_actor_administrativo_obligatorio_check"
        CHECK ("origen" = 'AUTOMATICO' OR "actorUsuarioId" IS NOT NULL);

ALTER TABLE "OrdenServicio"
    ADD CONSTRAINT "OrdenServicio_importes_snapshot_no_negativos_check"
        CHECK (
            ("tarifaValorAplicado" IS NULL OR "tarifaValorAplicado" >= 0)
            AND ("precioListaServicio" IS NULL OR "precioListaServicio" >= 0)
            AND ("importeDescuento" IS NULL OR "importeDescuento" >= 0)
            AND ("servicioNeto" IS NULL OR "servicioNeto" >= 0)
            AND ("refaccionesMaterialesImporte" IS NULL OR "refaccionesMaterialesImporte" >= 0)
            AND "comision" >= 0
        ),
    ADD CONSTRAINT "OrdenServicio_comision_porcentaje_rango_check"
        CHECK ("comisionPorcentajeAplicado" IS NULL OR "comisionPorcentajeAplicado" BETWEEN 0 AND 100),
    ADD CONSTRAINT "OrdenServicio_modalidad_valor_snapshot_check"
        CHECK (("tarifaModalidadAplicada" IS NULL) = ("tarifaValorAplicado" IS NULL)),
    ADD CONSTRAINT "OrdenServicio_tarifa_requiere_convenio_check"
        CHECK ("tarifaConvenioIdAplicada" IS NULL OR "convenioIdAplicado" IS NOT NULL),
    ADD CONSTRAINT "OrdenServicio_descuento_tarifa_porcentual_rango_check"
        CHECK (
            "tarifaModalidadAplicada" IS DISTINCT FROM 'DESCUENTO_PORCENTUAL'
            OR "tarifaValorAplicado" BETWEEN 0 AND 100
        );

-- Block overlapping half-open validity periods for one convenio/service pair.
-- Adjacent periods are valid (end == next start). btree_gist supplies GiST equality operators.
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE "TarifaConvenio"
    ADD CONSTRAINT "TarifaConvenio_vigencias_no_se_solapan_excl"
    EXCLUDE USING gist (
        "convenioId" WITH =,
        "claveServicio" WITH =,
        tsrange("vigenteDesde", COALESCE("vigenteHasta", 'infinity'::timestamp), '[)') WITH &&
    );

-- A rotated token must point to a revoked predecessor in the same user/family.
CREATE FUNCTION "sgfc_validar_rotacion_sesion"() RETURNS trigger AS $$
DECLARE
    sesion_anterior RECORD;
BEGIN
    IF NEW."reemplazoDeId" IS NULL THEN
        RETURN NEW;
    END IF;

    SELECT "usuarioId", "familiaId", "revocadoEn"
      INTO sesion_anterior
      FROM "Sesion"
     WHERE "id" = NEW."reemplazoDeId"
       FOR UPDATE;

    IF NOT FOUND
       OR sesion_anterior."usuarioId" <> NEW."usuarioId"
       OR sesion_anterior."familiaId" <> NEW."familiaId"
       OR sesion_anterior."revocadoEn" IS NULL THEN
        RAISE EXCEPTION 'Invalid refresh-token rotation relationship'
            USING ERRCODE = '23514', CONSTRAINT = 'Sesion_rotacion_misma_familia_check';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "Sesion_validar_rotacion_trigger"
    BEFORE INSERT OR UPDATE OF "usuarioId", "familiaId", "reemplazoDeId"
    ON "Sesion"
    FOR EACH ROW
    EXECUTE FUNCTION "sgfc_validar_rotacion_sesion"();

-- A tariff snapshot must reference a tariff belonging to the same applied agreement.
CREATE FUNCTION "sgfc_validar_convenio_tarifa_snapshot"() RETURNS trigger AS $$
DECLARE
    convenio_tarifa TEXT;
BEGIN
    IF NEW."tarifaConvenioIdAplicada" IS NULL THEN
        RETURN NEW;
    END IF;

    SELECT "convenioId"
      INTO convenio_tarifa
      FROM "TarifaConvenio"
     WHERE "id" = NEW."tarifaConvenioIdAplicada"
       FOR KEY SHARE;

    IF NOT FOUND OR convenio_tarifa IS DISTINCT FROM NEW."convenioIdAplicado" THEN
        RAISE EXCEPTION 'Applied tariff does not belong to the applied agreement'
            USING ERRCODE = '23514', CONSTRAINT = 'OrdenServicio_tarifa_mismo_convenio_check';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "OrdenServicio_validar_tarifa_snapshot_trigger"
    BEFORE INSERT OR UPDATE OF "convenioIdAplicado", "tarifaConvenioIdAplicada"
    ON "OrdenServicio"
    FOR EACH ROW
    EXECUTE FUNCTION "sgfc_validar_convenio_tarifa_snapshot"();

-- AlterTable
ALTER TABLE "TarifaConvenio" ADD COLUMN     "activo" BOOLEAN NOT NULL DEFAULT true;

-- CreateIndex
CREATE INDEX "TarifaConvenio_convenioId_activo_idx" ON "TarifaConvenio"("convenioId", "activo");

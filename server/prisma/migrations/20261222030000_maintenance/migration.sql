-- CreateEnum
CREATE TYPE "MaintenanceType" AS ENUM ('PREVENTIVE', 'CORRECTIVE', 'INSPECTION', 'REPAIR');

-- CreateTable
CREATE TABLE "maintenance_records" (
    "id" UUID NOT NULL,
    "asset_id" UUID NOT NULL,
    "issue_id" UUID,
    "technician_id" UUID,
    "type" "MaintenanceType" NOT NULL DEFAULT 'PREVENTIVE',
    "title" TEXT NOT NULL,
    "description" TEXT,
    "parts_used" TEXT,
    "cost" DECIMAL(12,2),
    "performed_at" DATE NOT NULL,
    "next_service_date" DATE,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "maintenance_records_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "maintenance_records_asset_id_performed_at_idx" ON "maintenance_records"("asset_id", "performed_at");

-- CreateIndex
CREATE INDEX "maintenance_records_technician_id_idx" ON "maintenance_records"("technician_id");

-- AddForeignKey
ALTER TABLE "maintenance_records" ADD CONSTRAINT "maintenance_records_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_records" ADD CONSTRAINT "maintenance_records_issue_id_fkey" FOREIGN KEY ("issue_id") REFERENCES "issues"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_records" ADD CONSTRAINT "maintenance_records_technician_id_fkey" FOREIGN KEY ("technician_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


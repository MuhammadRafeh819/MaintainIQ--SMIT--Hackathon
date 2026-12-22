-- UI parity pass: additive only, safe on existing data.
ALTER TABLE "users" ADD COLUMN "speciality" TEXT;
ALTER TABLE "users" ADD COLUMN "phone" TEXT;
ALTER TABLE "users" ADD COLUMN "notification_prefs" JSONB NOT NULL DEFAULT '{"newJob":true,"critical":true,"serviceDue":false}';
ALTER TABLE "invites" ADD COLUMN "speciality" TEXT;
ALTER TABLE "issues" ADD COLUMN "reporter_type" TEXT;
ALTER TABLE "issues" ADD COLUMN "ai_title" TEXT;
ALTER TABLE "issues" ADD COLUMN "ai_safe_checks" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "issues" ADD COLUMN "ai_confidence" INTEGER;
ALTER TABLE "maintenance_records" ADD COLUMN "findings" TEXT;
ALTER TABLE "maintenance_records" ADD COLUMN "time_spent_minutes" INTEGER;
ALTER TABLE "maintenance_records" ADD COLUMN "final_condition" "AssetCondition";
CREATE TABLE "settings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "organisation_name" TEXT NOT NULL DEFAULT 'SMIT Campus, Karachi',
    "support_phone" TEXT,
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Karachi',
    "public_message" TEXT,
    "ai_triage_enabled" BOOLEAN NOT NULL DEFAULT true,
    "ai_summary_enabled" BOOLEAN NOT NULL DEFAULT true,
    "roman_urdu_enabled" BOOLEAN NOT NULL DEFAULT true,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "settings_pkey" PRIMARY KEY ("id")
);
INSERT INTO "settings" ("id") VALUES (1) ON CONFLICT ("id") DO NOTHING;

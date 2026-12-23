BEGIN;
ALTER TABLE "Message" ADD COLUMN "school" TEXT;
ALTER TABLE "Report" ADD COLUMN "school" TEXT;
ALTER TABLE "User" ADD COLUMN "campusProjectId" TEXT, ADD COLUMN "signature" VARCHAR(60);

-- Keep unverified historical content out of every school's community.
UPDATE "Report" r SET "school" = u."campusSchool" FROM "User" u
WHERE r."userId" = u.id AND u."campusSchool" <> '' AND u."campusSyncedAt" IS NOT NULL;
UPDATE "Message" m SET "school" = u."campusSchool" FROM "User" u
WHERE m."userId" = u.id AND u."campusSchool" <> '' AND u."campusSyncedAt" IS NOT NULL
AND (m."reportId" IS NULL OR EXISTS (
  SELECT 1 FROM "Report" r WHERE r.id = m."reportId" AND r.school = u."campusSchool"
));
CREATE INDEX "Message_school_reportId_createdAt_id_idx" ON "Message"("school","reportId","createdAt",id);
CREATE INDEX "Report_school_visibility_publishedAt_idx" ON "Report"("school","visibility","publishedAt");
COMMIT;

-- Keep the latest public card with its original URL, likes and discussion.
BEGIN;
LOCK TABLE "Report" IN SHARE ROW EXCLUSIVE MODE;
WITH ranked AS (
  SELECT id, row_number() OVER (
    PARTITION BY "userId" ORDER BY "publishedAt" DESC NULLS LAST, "updatedAt" DESC, id DESC
  ) AS position
  FROM "Report" WHERE visibility = 'PUBLIC' AND "userId" IS NOT NULL
)
UPDATE "Report" r SET visibility = 'PRIVATE', "publishedAt" = NULL
FROM ranked WHERE r.id = ranked.id AND ranked.position > 1;
CREATE UNIQUE INDEX IF NOT EXISTS "Report_one_public_per_user"
  ON "Report" ("userId") WHERE visibility = 'PUBLIC';
COMMIT;

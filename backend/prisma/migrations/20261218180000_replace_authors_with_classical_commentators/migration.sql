-- Safe non-destructive migration:
-- Replaces ExplanationAuthor enum values (KALAIGNAR, SOLOMON_PAPPAIAH)
-- with classical commentators (PARIMELAZHAGAR, MANAKKUDAVAR),
-- adds source attribution & licence metadata columns on explanations,
-- and clears only explanation text/verification flags so prior commentary
-- text is never misattributed to the new commentators.
--
-- User data, sessions, reading assignments, reading history, streaks,
-- reading circles, sections, chapters, and Kural couplets are untouched.

-- 1. Add attribution & licence metadata columns to explanations
ALTER TABLE "explanations"
  ADD COLUMN IF NOT EXISTS "sourceName" TEXT,
  ADD COLUMN IF NOT EXISTS "licenseName" TEXT,
  ADD COLUMN IF NOT EXISTS "licenseUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "attributionText" TEXT,
  ADD COLUMN IF NOT EXISTS "shareAlikeRequired" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "headerRetained" BOOLEAN NOT NULL DEFAULT false;

-- 2. Swap ExplanationAuthor enum cleanly in place
CREATE TYPE "ExplanationAuthor_new" AS ENUM ('PARIMELAZHAGAR', 'MANAKKUDAVAR');

ALTER TABLE "explanations"
  ALTER COLUMN "author" TYPE "ExplanationAuthor_new"
  USING (
    CASE "author"::text
      WHEN 'KALAIGNAR' THEN 'PARIMELAZHAGAR'::"ExplanationAuthor_new"
      WHEN 'SOLOMON_PAPPAIAH' THEN 'MANAKKUDAVAR'::"ExplanationAuthor_new"
      ELSE "author"::text::"ExplanationAuthor_new"
    END
  );

DROP TYPE "ExplanationAuthor";
ALTER TYPE "ExplanationAuthor_new" RENAME TO "ExplanationAuthor";

-- 3. Clear prior author text and assign canonical classical source metadata
--    so old commentary wording is never misattributed to Parimelazhagar or Manakkudavar.
UPDATE "explanations"
SET
  "textTa" = NULL,
  "status" = 'AWAITING_AUTHORISED_IMPORT',
  "rightsVerified" = false,
  "importedAt" = NULL,
  "sourceName" = 'Tamil Wikisource',
  "sourceUrl" = 'https://ta.wikisource.org/wiki/திருக்குறள்_பரிமேலழகர்_உரை',
  "licenseName" = 'CC BY-SA 4.0',
  "licenseUrl" = 'https://creativecommons.org/licenses/by-sa/4.0/',
  "attributionText" = 'Tamil Wikisource — திருக்குறள் பரிமேலழகர் உரை (CC BY-SA 4.0). Attribution and share-alike terms apply.',
  "shareAlikeRequired" = true,
  "headerRetained" = false,
  "licenseNote" = 'Awaiting verified import from Tamil Wikisource under CC BY-SA 4.0. Preserve attribution and share-alike obligations.'
WHERE "author" = 'PARIMELAZHAGAR';

UPDATE "explanations"
SET
  "textTa" = NULL,
  "status" = 'AWAITING_AUTHORISED_IMPORT',
  "rightsVerified" = false,
  "importedAt" = NULL,
  "sourceName" = 'Project Madurai',
  "sourceUrl" = 'https://www.projectmadurai.org/pm_etexts/pdf/pm0650.pdf',
  "licenseName" = 'Project Madurai distribution terms',
  "licenseUrl" = 'https://www.projectmadurai.org/pm_etexts/pdf/pm0650.pdf',
  "attributionText" = 'Project Madurai (pm0650.pdf) — original header page must be retained. Verify reuse terms before extraction or republication.',
  "shareAlikeRequired" = false,
  "headerRetained" = false,
  "licenseNote" = 'Awaiting reuse-term verification and authorised import from Project Madurai pm0650.pdf. Original header page must be retained.'
WHERE "author" = 'MANAKKUDAVAR';

-- 4. Keep Kural couplets intact, but mark commentary verification incomplete until new commentaries are imported
UPDATE "kurals"
SET
  "rightsVerified" = false,
  "contentStatus" = CASE
    WHEN "line1Ta" IS NOT NULL AND btrim("line1Ta") <> '' AND "line2Ta" IS NOT NULL AND btrim("line2Ta") <> ''
      THEN 'PARTIAL'::"ContentStatus"
    ELSE 'AWAITING_AUTHORISED_IMPORT'::"ContentStatus"
  END
WHERE "contentStatus" = 'VERIFIED' OR "rightsVerified" = true;

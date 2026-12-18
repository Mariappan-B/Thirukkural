CREATE TYPE "PreferredLanguage" AS ENUM ('ta', 'en', 'tl');
ALTER TABLE "users" ADD COLUMN "preferred_language" "PreferredLanguage" NOT NULL DEFAULT 'ta';
ALTER TABLE "kurals" ADD COLUMN "sourceName" TEXT,
  ADD COLUMN "licenseName" TEXT,
  ADD COLUMN "attributionText" TEXT;

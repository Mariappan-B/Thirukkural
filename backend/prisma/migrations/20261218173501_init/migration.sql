-- CreateEnum
CREATE TYPE "SectionCode" AS ENUM ('VIRTUE', 'WEALTH', 'LOVE');

-- CreateEnum
CREATE TYPE "ExplanationAuthor" AS ENUM ('KALAIGNAR', 'SOLOMON_PAPPAIAH');

-- CreateEnum
CREATE TYPE "ContentStatus" AS ENUM ('VERIFIED', 'PARTIAL', 'AWAITING_AUTHORISED_IMPORT');

-- CreateEnum
CREATE TYPE "CircleRole" AS ENUM ('OWNER', 'MEMBER');

-- CreateEnum
CREATE TYPE "CircleMemberStatus" AS ENUM ('ACTIVE', 'LEFT', 'REMOVED');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "usernameNormalized" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Kolkata',
    "journeyStartDate" DATE NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sections" (
    "id" INTEGER NOT NULL,
    "code" "SectionCode" NOT NULL,
    "nameTa" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "chapterCount" INTEGER NOT NULL,
    "kuralCount" INTEGER NOT NULL,
    "startKural" INTEGER NOT NULL,
    "endKural" INTEGER NOT NULL,

    CONSTRAINT "sections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chapters" (
    "id" INTEGER NOT NULL,
    "sectionId" INTEGER NOT NULL,
    "number" INTEGER NOT NULL,
    "nameTa" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "startKural" INTEGER NOT NULL,
    "endKural" INTEGER NOT NULL,

    CONSTRAINT "chapters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "kurals" (
    "id" INTEGER NOT NULL,
    "number" INTEGER NOT NULL,
    "sectionId" INTEGER NOT NULL,
    "chapterId" INTEGER NOT NULL,
    "line1Ta" TEXT,
    "line2Ta" TEXT,
    "contentStatus" "ContentStatus" NOT NULL DEFAULT 'AWAITING_AUTHORISED_IMPORT',
    "sourceUrl" TEXT NOT NULL,
    "rightsVerified" BOOLEAN NOT NULL DEFAULT false,
    "importedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "kurals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "explanations" (
    "id" TEXT NOT NULL,
    "kuralId" INTEGER NOT NULL,
    "author" "ExplanationAuthor" NOT NULL,
    "textTa" TEXT,
    "status" "ContentStatus" NOT NULL DEFAULT 'AWAITING_AUTHORISED_IMPORT',
    "sourceUrl" TEXT NOT NULL,
    "rightsVerified" BOOLEAN NOT NULL DEFAULT false,
    "licenseNote" TEXT,
    "importedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "explanations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "content_import_logs" (
    "id" TEXT NOT NULL,
    "sourceDescription" TEXT NOT NULL,
    "rightsAttestation" TEXT NOT NULL,
    "importedBy" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "kuralsImported" INTEGER NOT NULL DEFAULT 0,
    "explanationsImported" INTEGER NOT NULL DEFAULT 0,
    "validationPassed" BOOLEAN NOT NULL DEFAULT false,
    "reportJson" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "content_import_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "daily_assignments" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kuralId" INTEGER NOT NULL,
    "dayNumber" INTEGER NOT NULL,
    "assignedDate" DATE NOT NULL,
    "timezone" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "daily_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reading_completions" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "assignmentId" TEXT NOT NULL,
    "kuralId" INTEGER NOT NULL,
    "assignedDate" DATE NOT NULL,
    "completedDate" DATE NOT NULL,
    "completedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "wasOnTime" BOOLEAN NOT NULL,

    CONSTRAINT "reading_completions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reading_streaks" (
    "userId" TEXT NOT NULL,
    "currentStreak" INTEGER NOT NULL DEFAULT 0,
    "longestStreak" INTEGER NOT NULL DEFAULT 0,
    "lastCompletedAssignedDate" DATE,
    "totalCompleted" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "reading_streaks_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "reading_circles" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "ownerId" TEXT NOT NULL,
    "startDate" DATE NOT NULL,
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Kolkata',
    "maxMembers" INTEGER NOT NULL DEFAULT 10,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "reading_circles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "circle_members" (
    "id" TEXT NOT NULL,
    "circleId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "CircleRole" NOT NULL DEFAULT 'MEMBER',
    "status" "CircleMemberStatus" NOT NULL DEFAULT 'ACTIVE',
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "leftAt" TIMESTAMP(3),

    CONSTRAINT "circle_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "circle_invitations" (
    "id" TEXT NOT NULL,
    "circleId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "codeHint" TEXT NOT NULL,
    "createdById" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "maxUses" INTEGER NOT NULL DEFAULT 10,
    "useCount" INTEGER NOT NULL DEFAULT 0,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "circle_invitations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "circle_daily_assignments" (
    "id" TEXT NOT NULL,
    "circleId" TEXT NOT NULL,
    "kuralId" INTEGER NOT NULL,
    "dayNumber" INTEGER NOT NULL,
    "assignedDate" DATE NOT NULL,
    "timezone" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "circle_daily_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "circle_daily_member_snapshots" (
    "id" TEXT NOT NULL,
    "assignmentId" TEXT NOT NULL,
    "circleId" TEXT NOT NULL,
    "userId" TEXT,
    "snapshotUsername" TEXT NOT NULL,
    "assignedDate" DATE NOT NULL,
    "snapshotAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "circle_daily_member_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "circle_daily_completions" (
    "id" TEXT NOT NULL,
    "assignmentId" TEXT NOT NULL,
    "snapshotId" TEXT NOT NULL,
    "circleId" TEXT NOT NULL,
    "userId" TEXT,
    "kuralId" INTEGER NOT NULL,
    "assignedDate" DATE NOT NULL,
    "completedDate" DATE NOT NULL,
    "completedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "wasOnTime" BOOLEAN NOT NULL,

    CONSTRAINT "circle_daily_completions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "circle_streaks" (
    "circleId" TEXT NOT NULL,
    "currentStreak" INTEGER NOT NULL DEFAULT 0,
    "longestStreak" INTEGER NOT NULL DEFAULT 0,
    "lastCompletedAssignedDate" DATE,
    "totalPerfectDays" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "circle_streaks_pkey" PRIMARY KEY ("circleId")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_usernameNormalized_key" ON "users"("usernameNormalized");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_tokenHash_key" ON "sessions"("tokenHash");

-- CreateIndex
CREATE INDEX "sessions_userId_idx" ON "sessions"("userId");

-- CreateIndex
CREATE INDEX "sessions_expiresAt_idx" ON "sessions"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "sections_code_key" ON "sections"("code");

-- CreateIndex
CREATE UNIQUE INDEX "chapters_number_key" ON "chapters"("number");

-- CreateIndex
CREATE INDEX "chapters_sectionId_idx" ON "chapters"("sectionId");

-- CreateIndex
CREATE UNIQUE INDEX "kurals_number_key" ON "kurals"("number");

-- CreateIndex
CREATE INDEX "kurals_sectionId_idx" ON "kurals"("sectionId");

-- CreateIndex
CREATE INDEX "kurals_chapterId_idx" ON "kurals"("chapterId");

-- CreateIndex
CREATE INDEX "kurals_contentStatus_idx" ON "kurals"("contentStatus");

-- CreateIndex
CREATE INDEX "explanations_author_idx" ON "explanations"("author");

-- CreateIndex
CREATE INDEX "explanations_status_idx" ON "explanations"("status");

-- CreateIndex
CREATE UNIQUE INDEX "explanations_kuralId_author_key" ON "explanations"("kuralId", "author");

-- CreateIndex
CREATE INDEX "daily_assignments_userId_assignedDate_idx" ON "daily_assignments"("userId", "assignedDate");

-- CreateIndex
CREATE UNIQUE INDEX "daily_assignments_userId_assignedDate_key" ON "daily_assignments"("userId", "assignedDate");

-- CreateIndex
CREATE UNIQUE INDEX "daily_assignments_userId_dayNumber_key" ON "daily_assignments"("userId", "dayNumber");

-- CreateIndex
CREATE UNIQUE INDEX "reading_completions_assignmentId_key" ON "reading_completions"("assignmentId");

-- CreateIndex
CREATE INDEX "reading_completions_userId_completedDate_idx" ON "reading_completions"("userId", "completedDate");

-- CreateIndex
CREATE INDEX "reading_completions_userId_assignedDate_idx" ON "reading_completions"("userId", "assignedDate");

-- CreateIndex
CREATE UNIQUE INDEX "reading_completions_userId_assignmentId_key" ON "reading_completions"("userId", "assignmentId");

-- CreateIndex
CREATE INDEX "reading_circles_ownerId_idx" ON "reading_circles"("ownerId");

-- CreateIndex
CREATE INDEX "circle_members_circleId_status_idx" ON "circle_members"("circleId", "status");

-- CreateIndex
CREATE INDEX "circle_members_userId_status_idx" ON "circle_members"("userId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "circle_members_circleId_userId_key" ON "circle_members"("circleId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "circle_invitations_tokenHash_key" ON "circle_invitations"("tokenHash");

-- CreateIndex
CREATE INDEX "circle_invitations_circleId_idx" ON "circle_invitations"("circleId");

-- CreateIndex
CREATE INDEX "circle_invitations_expiresAt_idx" ON "circle_invitations"("expiresAt");

-- CreateIndex
CREATE INDEX "circle_daily_assignments_circleId_assignedDate_idx" ON "circle_daily_assignments"("circleId", "assignedDate");

-- CreateIndex
CREATE UNIQUE INDEX "circle_daily_assignments_circleId_assignedDate_key" ON "circle_daily_assignments"("circleId", "assignedDate");

-- CreateIndex
CREATE UNIQUE INDEX "circle_daily_assignments_circleId_dayNumber_key" ON "circle_daily_assignments"("circleId", "dayNumber");

-- CreateIndex
CREATE INDEX "circle_daily_member_snapshots_circleId_assignedDate_idx" ON "circle_daily_member_snapshots"("circleId", "assignedDate");

-- CreateIndex
CREATE INDEX "circle_daily_member_snapshots_userId_circleId_idx" ON "circle_daily_member_snapshots"("userId", "circleId");

-- CreateIndex
CREATE UNIQUE INDEX "circle_daily_member_snapshots_assignmentId_userId_key" ON "circle_daily_member_snapshots"("assignmentId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "circle_daily_completions_snapshotId_key" ON "circle_daily_completions"("snapshotId");

-- CreateIndex
CREATE INDEX "circle_daily_completions_circleId_assignedDate_idx" ON "circle_daily_completions"("circleId", "assignedDate");

-- CreateIndex
CREATE INDEX "circle_daily_completions_userId_circleId_idx" ON "circle_daily_completions"("userId", "circleId");

-- CreateIndex
CREATE UNIQUE INDEX "circle_daily_completions_assignmentId_userId_key" ON "circle_daily_completions"("assignmentId", "userId");

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chapters" ADD CONSTRAINT "chapters_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "sections"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kurals" ADD CONSTRAINT "kurals_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "sections"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kurals" ADD CONSTRAINT "kurals_chapterId_fkey" FOREIGN KEY ("chapterId") REFERENCES "chapters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "explanations" ADD CONSTRAINT "explanations_kuralId_fkey" FOREIGN KEY ("kuralId") REFERENCES "kurals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "daily_assignments" ADD CONSTRAINT "daily_assignments_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "daily_assignments" ADD CONSTRAINT "daily_assignments_kuralId_fkey" FOREIGN KEY ("kuralId") REFERENCES "kurals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reading_completions" ADD CONSTRAINT "reading_completions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reading_completions" ADD CONSTRAINT "reading_completions_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "daily_assignments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reading_completions" ADD CONSTRAINT "reading_completions_kuralId_fkey" FOREIGN KEY ("kuralId") REFERENCES "kurals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reading_streaks" ADD CONSTRAINT "reading_streaks_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reading_circles" ADD CONSTRAINT "reading_circles_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "circle_members" ADD CONSTRAINT "circle_members_circleId_fkey" FOREIGN KEY ("circleId") REFERENCES "reading_circles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "circle_members" ADD CONSTRAINT "circle_members_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "circle_invitations" ADD CONSTRAINT "circle_invitations_circleId_fkey" FOREIGN KEY ("circleId") REFERENCES "reading_circles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "circle_invitations" ADD CONSTRAINT "circle_invitations_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "circle_daily_assignments" ADD CONSTRAINT "circle_daily_assignments_circleId_fkey" FOREIGN KEY ("circleId") REFERENCES "reading_circles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "circle_daily_assignments" ADD CONSTRAINT "circle_daily_assignments_kuralId_fkey" FOREIGN KEY ("kuralId") REFERENCES "kurals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "circle_daily_member_snapshots" ADD CONSTRAINT "circle_daily_member_snapshots_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "circle_daily_assignments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "circle_daily_member_snapshots" ADD CONSTRAINT "circle_daily_member_snapshots_circleId_fkey" FOREIGN KEY ("circleId") REFERENCES "reading_circles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "circle_daily_member_snapshots" ADD CONSTRAINT "circle_daily_member_snapshots_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "circle_daily_completions" ADD CONSTRAINT "circle_daily_completions_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "circle_daily_assignments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "circle_daily_completions" ADD CONSTRAINT "circle_daily_completions_snapshotId_fkey" FOREIGN KEY ("snapshotId") REFERENCES "circle_daily_member_snapshots"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "circle_daily_completions" ADD CONSTRAINT "circle_daily_completions_circleId_fkey" FOREIGN KEY ("circleId") REFERENCES "reading_circles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "circle_daily_completions" ADD CONSTRAINT "circle_daily_completions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "circle_daily_completions" ADD CONSTRAINT "circle_daily_completions_kuralId_fkey" FOREIGN KEY ("kuralId") REFERENCES "kurals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "circle_streaks" ADD CONSTRAINT "circle_streaks_circleId_fkey" FOREIGN KEY ("circleId") REFERENCES "reading_circles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

import type { PrismaClient } from '#prisma';
import { env } from '../config/env.js';
import { TOTAL_KURALS } from '../content/catalog.js';
import { generateInviteCode, normalizeInviteCode, sha256Hex } from '../lib/crypto.js';
import {
  addCalendarDays,
  dateStringToDbDate,
  dbDateToDateString,
  diffCalendarDays,
  getLocalDateString,
  isValidTimezone
} from '../lib/date.js';
import { AppError, isPrismaUniqueError } from '../lib/errors.js';
import { computeStreak, getCirclePerfectOnTimeDates } from '../lib/streak.js';
import { KURAL_INCLUDE, formatKural } from './kuralService.js';
import type { NotificationService } from './notificationService.js';
import type { CircleEventBus, CircleEventType } from './circleEventBus.js';

export function createCircleService(
  prisma: PrismaClient,
  clock: () => Date,
  notifications?: NotificationService,
  events?: CircleEventBus
) {
  /**
   * Real-time delivery is best-effort: a failed lookup or disconnected client
   * must never make a successful mutation appear to fail or trigger a retry.
   */
  function publishToUsers(userIds: Iterable<string>, circleId: string, type: CircleEventType) {
    if (!events) return;
    const targets = Array.from(new Set(userIds));
    if (targets.length === 0) return;
    try {
      events.publish(targets, {
        type,
        circleId,
        occurredAt: clock().toISOString()
      });
    } catch {
      // Ignore delivery failures; clients also reconcile on focus and polling.
    }
  }

  async function publishToActiveMembers(
    circleId: string,
    type: CircleEventType,
    extraUserIds: string[] = []
  ) {
    if (!events) return;
    try {
      const members = await prisma.circleMember.findMany({
        where: { circleId, status: 'ACTIVE' },
        select: { userId: true }
      });
      publishToUsers(
        [...members.map((member) => member.userId), ...extraUserIds],
        circleId,
        type
      );
    } catch {
      // Best-effort only.
    }
  }
  /**
   * Ensures a circle has daily assignments up to min(elapsedDays, 1330),
   * and snapshots currently ACTIVE members onto newly created days.
   *
   * Historical guarantee:
   * - Existing snapshots on past days are NEVER altered by later joins, leaves, or removals.
   * - When a new member joins on Day N, they are added ONLY to Day N's snapshot (NOT Days 1..N-1).
   */
  async function syncCircleAssignments(circleId: string) {
    const circle = await prisma.readingCircle.findUnique({
      where: { id: circleId },
      include: {
        members: {
          where: { status: 'ACTIVE' },
          include: {
            user: { select: { id: true, username: true } }
          }
        }
      }
    });

    if (!circle) {
      throw new AppError(404, 'CIRCLE_NOT_FOUND', 'Reading circle not found.');
    }

    const now = clock();
    const todayStr = getLocalDateString(now, circle.timezone);
    const startStr = dbDateToDateString(circle.startDate);
    const elapsedDays = Math.max(1, diffCalendarDays(todayStr, startStr) + 1);
    const maxDayToAssign = Math.min(elapsedDays, TOTAL_KURALS);

    const existing = await prisma.circleDailyAssignment.findMany({
      where: { circleId },
      select: { id: true, dayNumber: true }
    });
    const existingDays = new Set(existing.map((a) => a.dayNumber));

    for (let day = 1; day <= maxDayToAssign; day++) {
      if (existingDays.has(day)) continue;
      const assignedDateStr = addCalendarDays(startStr, day - 1);
      const assignedDateDb = dateStringToDbDate(assignedDateStr);

      try {
        await prisma.$transaction(async (tx) => {
          const assignment = await tx.circleDailyAssignment.create({
            data: {
              circleId,
              kuralId: day,
              dayNumber: day,
              assignedDate: assignedDateDb,
              timezone: circle.timezone
            }
          });

          // Snapshot only members who were active on or before this day (or all currently active if creating missed days)
          const eligibleMembers = circle.members.filter((m) => {
            const joinedDateStr = getLocalDateString(m.joinedAt, circle.timezone);
            return joinedDateStr <= assignedDateStr;
          });

          const membersToSnapshot = eligibleMembers.length > 0 ? eligibleMembers : [];
          if (membersToSnapshot.length > 0) {
            await tx.circleDailyMemberSnapshot.createMany({
              data: membersToSnapshot.map((m) => ({
                assignmentId: assignment.id,
                circleId,
                userId: m.userId,
                snapshotUsername: m.user.username,
                assignedDate: assignedDateDb,
                snapshotAt: now
              })),
              skipDuplicates: true
            });
          }
        });
      } catch (err) {
        if (!isPrismaUniqueError(err)) throw err;
      }
    }

    return { circle, now, todayStr, startStr, elapsedDays, maxDayToAssign };
  }

  async function requireActiveMembership(circleId: string, userId: string) {
    const member = await prisma.circleMember.findUnique({
      where: { circleId_userId: { circleId, userId } }
    });
    if (!member || member.status !== 'ACTIVE') {
      throw new AppError(403, 'NOT_CIRCLE_MEMBER', 'You do not have access to this private reading circle.');
    }
    return member;
  }

  /**
   * Ownership is defined by ReadingCircle.ownerId, never by a mutable membership row.
   * This prevents a stale/corrupted CircleMember.role from granting owner privileges
   * and keeps role display consistent for every account.
   */
  function effectiveRole(circle: { ownerId: string }, userId: string): 'OWNER' | 'MEMBER' {
    return circle.ownerId === userId ? 'OWNER' : 'MEMBER';
  }

  async function requireCircleOwner(circleId: string, userId: string, message: string) {
    const membership = await requireActiveMembership(circleId, userId);
    const circle = await prisma.readingCircle.findUnique({
      where: { id: circleId },
      select: { id: true, name: true, ownerId: true, maxMembers: true, timezone: true }
    });
    if (!circle) {
      throw new AppError(404, 'CIRCLE_NOT_FOUND', 'Reading circle not found.');
    }
    if (circle.ownerId !== userId) {
      throw new AppError(403, 'OWNER_ONLY', message);
    }
    return { circle, membership };
  }

  async function recalculateCircleStreak(circleId: string, todayStr: string) {
    const [assignments, stored] = await Promise.all([
      prisma.circleDailyAssignment.findMany({
        where: { circleId },
        orderBy: { assignedDate: 'asc' },
        include: {
          memberSnapshots: { select: { id: true } },
          completions: { select: { wasOnTime: true } }
        }
      }),
      prisma.circleStreak.findUnique({ where: { circleId } })
    ]);

    const perfectDates = getCirclePerfectOnTimeDates(
      assignments.map((a) => ({
        assignedDate: dbDateToDateString(a.assignedDate),
        eligibleMemberCount: a.memberSnapshots.length,
        onTimeCompletedMemberCount: a.completions.filter((c) => c.wasOnTime).length
      }))
    );

    const computed = computeStreak(perfectDates, todayStr, stored?.longestStreak ?? 0);

    const updated = await prisma.circleStreak.upsert({
      where: { circleId },
      update: {
        currentStreak: computed.currentStreak,
        longestStreak: computed.longestStreak,
        lastCompletedAssignedDate: computed.lastCompletedAssignedDate
          ? dateStringToDbDate(computed.lastCompletedAssignedDate)
          : null,
        totalPerfectDays: perfectDates.length
      },
      create: {
        circleId,
        currentStreak: computed.currentStreak,
        longestStreak: computed.longestStreak,
        lastCompletedAssignedDate: computed.lastCompletedAssignedDate
          ? dateStringToDbDate(computed.lastCompletedAssignedDate)
          : null,
        totalPerfectDays: perfectDates.length
      }
    });

    return {
      currentStreak: updated.currentStreak,
      longestStreak: updated.longestStreak,
      totalPerfectDays: updated.totalPerfectDays,
      lastCompletedAssignedDate: updated.lastCompletedAssignedDate
        ? dbDateToDateString(updated.lastCompletedAssignedDate)
        : null
    };
  }

  async function createCircle(
    userId: string,
    input: { name: string; description?: string; timezone?: string }
  ) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, username: true, timezone: true }
    });
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found.');
    }

    const timezone = input.timezone && isValidTimezone(input.timezone) ? input.timezone : user.timezone || env.DEFAULT_TIMEZONE;
    const now = clock();
    const startDateStr = getLocalDateString(now, timezone);
    const startDateDb = dateStringToDbDate(startDateStr);

    const created = await prisma.$transaction(async (tx) => {
      const circle = await tx.readingCircle.create({
        data: {
          name: input.name.trim(),
          description: input.description?.trim() || null,
          ownerId: userId,
          startDate: startDateDb,
          timezone,
          maxMembers: env.DEFAULT_CIRCLE_MAX_MEMBERS
        }
      });

      await tx.circleMember.create({
        data: {
          circleId: circle.id,
          userId,
          role: 'OWNER',
          status: 'ACTIVE',
          joinedAt: now
        }
      });

      await tx.circleStreak.create({
        data: {
          circleId: circle.id,
          currentStreak: 0,
          longestStreak: 0,
          totalPerfectDays: 0
        }
      });

      const assignment = await tx.circleDailyAssignment.create({
        data: {
          circleId: circle.id,
          kuralId: 1,
          dayNumber: 1,
          assignedDate: startDateDb,
          timezone
        }
      });

      await tx.circleDailyMemberSnapshot.create({
        data: {
          assignmentId: assignment.id,
          circleId: circle.id,
          userId,
          snapshotUsername: user.username,
          assignedDate: startDateDb,
          snapshotAt: now
        }
      });

      return circle;
    });

    publishToUsers([userId], created.id, 'circle.updated');
    return getCircleDetail(created.id, userId);
  }

  async function listUserCircles(userId: string) {
    const memberships = await prisma.circleMember.findMany({
      where: { userId, status: 'ACTIVE' },
      select: { circleId: true, role: true },
      orderBy: { joinedAt: 'desc' }
    });

    const summaries = [];
    for (const membership of memberships) {
      const { circle, todayStr, elapsedDays } = await syncCircleAssignments(membership.circleId);
      const streak = await recalculateCircleStreak(circle.id, todayStr);
      const currentDay = Math.min(elapsedDays, TOTAL_KURALS);

      const [todayAssignment, completedKuralsByMe] = await Promise.all([
        prisma.circleDailyAssignment.findFirst({
          where: { circleId: circle.id, dayNumber: currentDay },
          include: {
            memberSnapshots: { select: { id: true, userId: true } },
            completions: { select: { userId: true, snapshotId: true } },
            kural: {
              select: {
                number: true,
                line1Ta: true,
                line2Ta: true,
                chapter: { select: { number: true, nameTa: true, nameEn: true } },
                section: { select: { nameTa: true, nameEn: true } }
              }
            }
          }
        }),
        prisma.circleDailyCompletion.count({
          where: { circleId: circle.id, userId }
        })
      ]);

      const completedSnapshotIds = new Set(todayAssignment?.completions.map((c) => c.snapshotId) ?? []);
      const todayEligibleCount = todayAssignment?.memberSnapshots.length ?? circle.members.length;
      const todayCompletedCount = todayAssignment?.memberSnapshots.filter((s) => completedSnapshotIds.has(s.id)).length ?? 0;
      const myTodayCompleted = todayAssignment?.completions.some((c) => c.userId === userId) ?? false;

      summaries.push({
        id: circle.id,
        name: circle.name,
        description: circle.description,
        role: effectiveRole(circle, userId),
        startDate: dbDateToDateString(circle.startDate),
        createdAt: circle.createdAt.toISOString(),
        timezone: circle.timezone,
        memberCount: circle.members.length,
        maxMembers: circle.maxMembers,
        currentDayNumber: currentDay,
        currentKuralNumber: currentDay,
        journeyEnded: elapsedDays > TOTAL_KURALS,
        currentKural: todayAssignment?.kural ?? null,
        todayProgress: {
          completedCount: todayCompletedCount,
          eligibleCount: todayEligibleCount,
          myCompleted: myTodayCompleted
        },
        streak,
        myCompletedTotal: completedKuralsByMe
      });
    }

    return summaries;
  }

  async function getCircleDetail(circleId: string, userId: string) {
    const membership = await requireActiveMembership(circleId, userId);
    const { circle, todayStr, elapsedDays } = await syncCircleAssignments(circleId);
    const streak = await recalculateCircleStreak(circleId, todayStr);

    const currentDay = Math.min(elapsedDays, TOTAL_KURALS);
    const [todayAssignment, allAssignments] = await Promise.all([
      prisma.circleDailyAssignment.findFirst({
        where: { circleId, dayNumber: currentDay },
        include: {
          kural: { include: KURAL_INCLUDE },
          memberSnapshots: { orderBy: { snapshotUsername: 'asc' } },
          completions: true
        }
      }),
      prisma.circleDailyAssignment.findMany({
        where: { circleId },
        orderBy: { assignedDate: 'desc' },
        include: {
          memberSnapshots: true,
          completions: true,
          kural: {
            select: {
              number: true,
              line1Ta: true,
              line2Ta: true,
              section: { select: { nameTa: true, nameEn: true } },
              chapter: { select: { number: true, nameTa: true, nameEn: true } }
            }
          }
        }
      })
    ]);

    const todayCompletionBySnapshot = new Map(
      (todayAssignment?.completions ?? []).map((c) => [c.snapshotId, c])
    );

    const memberStatuses = (todayAssignment?.memberSnapshots ?? []).map((snap) => {
      const comp = todayCompletionBySnapshot.get(snap.id);
      return {
        userId: snap.userId,
        username: snap.snapshotUsername,
        completed: Boolean(comp),
        completedAt: comp?.completedAt.toISOString() ?? null,
        isCurrentUser: snap.userId === userId
      };
    });

    const todayCompletedCount = memberStatuses.filter((m) => m.completed).length;
    const myTodaySnap = todayAssignment?.memberSnapshots.find((s) => s.userId === userId) ?? null;
    const myTodayCompletion = myTodaySnap ? todayCompletionBySnapshot.get(myTodaySnap.id) : null;

    // Shared pending readings (exclude today)
    const pastAssignments = allAssignments.filter((a) => dbDateToDateString(a.assignedDate) < todayStr);
    const myPending = [];
    const aggregatePending = [];

    for (const a of pastAssignments) {
      const compSnapIds = new Set(a.completions.map((c) => c.snapshotId));
      const pendingSnaps = a.memberSnapshots.filter((s) => !compSnapIds.has(s.id));
      const assignedDateStr = dbDateToDateString(a.assignedDate);

      if (pendingSnaps.length > 0) {
        aggregatePending.push({
          assignmentId: a.id,
          dayNumber: a.dayNumber,
          kuralNumber: a.kural.number,
          assignedDate: assignedDateStr,
          pendingMemberCount: pendingSnaps.length,
          eligibleMemberCount: a.memberSnapshots.length,
          chapter: a.kural.chapter
        });
      }

      const mySnap = a.memberSnapshots.find((s) => s.userId === userId);
      if (mySnap && !compSnapIds.has(mySnap.id)) {
        myPending.push({
          assignmentId: a.id,
          dayNumber: a.dayNumber,
          kuralNumber: a.kural.number,
          assignedDate: assignedDateStr,
          line1Ta: a.kural.line1Ta,
          line2Ta: a.kural.line2Ta,
          section: a.kural.section,
          chapter: a.kural.chapter
        });
      }
    }

    // Journey completed only if Day 1330 assignment exists and all snapshots on all 1330 days completed (or past 1330 with caller finished)
    const myTotalCompleted = allAssignments.filter((a) =>
      a.completions.some((c) => c.userId === userId)
    ).length;
    const journeyEnded = elapsedDays > TOTAL_KURALS;
    const journeyCompleted =
      journeyEnded &&
      allAssignments.length >= TOTAL_KURALS &&
      allAssignments.every((a) => {
        const compSnapIds = new Set(a.completions.map((c) => c.snapshotId));
        return a.memberSnapshots.every((s) => compSnapIds.has(s.id));
      });

    const sortedMembers = [...circle.members].sort((a, b) => {
      const roleA = effectiveRole(circle, a.userId);
      const roleB = effectiveRole(circle, b.userId);
      if (roleA !== roleB) return roleA === 'OWNER' ? -1 : 1;
      return a.joinedAt.getTime() - b.joinedAt.getTime();
    });

    return {
      id: circle.id,
      name: circle.name,
      description: circle.description,
      ownerId: circle.ownerId,
      myRole: effectiveRole(circle, userId),
      startDate: dbDateToDateString(circle.startDate),
      createdAt: circle.createdAt.toISOString(),
      timezone: circle.timezone,
      todayDate: todayStr,
      maxMembers: circle.maxMembers,
      activeMemberCount: circle.members.length,
      currentDayNumber: currentDay,
      journeyEnded,
      journeyCompleted,
      myTotalCompleted,
      currentAssignment: todayAssignment
        ? {
            id: todayAssignment.id,
            dayNumber: todayAssignment.dayNumber,
            assignedDate: dbDateToDateString(todayAssignment.assignedDate),
            kural: formatKural(todayAssignment.kural),
            eligibleForMe: Boolean(myTodaySnap),
            myCompleted: Boolean(myTodayCompletion),
            myCompletedAt: myTodayCompletion?.completedAt.toISOString() ?? null
          }
        : null,
      todayProgress: {
        completedCount: todayCompletedCount,
        eligibleCount: memberStatuses.length,
        members: memberStatuses
      },
      streak,
      myPending: myPending.reverse(),
      aggregatePending: aggregatePending.reverse(),
      members: sortedMembers.map((m) => ({
        userId: m.userId,
        username: m.user.username,
        role: effectiveRole(circle, m.userId),
        joinedAt: m.joinedAt.toISOString(),
        isCurrentUser: m.userId === userId
      }))
    };
  }

  async function updateCircle(
    circleId: string,
    userId: string,
    input: { name?: string; description?: string | null }
  ) {
    await requireCircleOwner(circleId, userId, 'Only the circle owner can update circle settings.');

    const updated = await prisma.readingCircle.update({
      where: { id: circleId },
      data: {
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.description !== undefined ? { description: input.description?.trim() || null } : {})
      }
    });

    await publishToActiveMembers(circleId, 'circle.updated');

    return {
      id: updated.id,
      name: updated.name,
      description: updated.description
    };
  }

  async function deleteCircle(circleId: string, userId: string) {
    const circle = await prisma.readingCircle.findUnique({ where: { id: circleId } });
    if (!circle) {
      throw new AppError(404, 'CIRCLE_NOT_FOUND', 'Reading circle not found.');
    }
    if (circle.ownerId !== userId) {
      throw new AppError(403, 'OWNER_ONLY', 'Only the circle owner can delete this reading circle.');
    }

    // Capture recipients before the cascade removes membership rows.
    const members = await prisma.circleMember.findMany({
      where: { circleId, status: 'ACTIVE' },
      select: { userId: true }
    });

    await prisma.readingCircle.delete({ where: { id: circleId } });

    publishToUsers(
      [...members.map((member) => member.userId), circle.ownerId],
      circleId,
      'circle.deleted'
    );
  }

  async function createInvitation(
    circleId: string,
    userId: string,
    input: { expiresInHours?: number; maxUses?: number; inviteUsername?: string }
  ) {
    const { circle } = await requireCircleOwner(
      circleId,
      userId,
      'Only the circle owner can create invitations.'
    );

    const now = clock();
    const hours = input.expiresInHours ?? env.INVITE_DEFAULT_EXPIRY_HOURS;
    const expiresAt = new Date(now.getTime() + hours * 60 * 60 * 1000);
    const maxUses = input.maxUses ?? circle.maxMembers;
    const code = generateInviteCode();

    const invitation = await prisma.circleInvitation.create({
      data: {
        circleId,
        tokenHash: code.hash,
        codeHint: code.hint,
        createdById: userId,
        expiresAt,
        maxUses,
        useCount: 0
      }
    });

    publishToUsers([userId], circleId, 'invitation.changed');

    // Optionally notify a known registered reader that an invitation exists for them.
    // The secret code itself is never placed in a notification.
    if (notifications && input.inviteUsername) {
      const target = await prisma.user.findUnique({
        where: { usernameNormalized: input.inviteUsername.trim().toLowerCase() },
        select: { id: true, timezone: true }
      });
      if (target && target.id !== userId) {
        const inviter = await prisma.user.findUnique({
          where: { id: userId },
          select: { username: true }
        });
        await notifications
          .createCircleInvitationNotification({
            invitedUserId: target.id,
            inviterUsername: inviter?.username ?? '',
            circleId,
            circleName: circle.name,
            invitationId: invitation.id,
            localDate: getLocalDateString(now, target.timezone || circle.timezone)
          })
          .catch(() => undefined);
      }
    }

    return {
      id: invitation.id,
      inviteCode: code.rawCode, // Shown ONCE upon creation
      codeHint: invitation.codeHint,
      expiresAt: invitation.expiresAt.toISOString(),
      maxUses: invitation.maxUses,
      useCount: invitation.useCount,
      createdAt: invitation.createdAt.toISOString()
    };
  }

  async function listInvitations(circleId: string, userId: string) {
    await requireCircleOwner(circleId, userId, 'Only the circle owner can view invitations.');

    const invitations = await prisma.circleInvitation.findMany({
      where: { circleId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        codeHint: true,
        expiresAt: true,
        maxUses: true,
        useCount: true,
        revokedAt: true,
        createdAt: true
      }
    });

    const now = clock();
    return invitations.map((inv) => ({
      id: inv.id,
      codeHint: inv.codeHint,
      expiresAt: inv.expiresAt.toISOString(),
      maxUses: inv.maxUses,
      useCount: inv.useCount,
      revokedAt: inv.revokedAt?.toISOString() ?? null,
      isExpired: inv.expiresAt.getTime() <= now.getTime(),
      createdAt: inv.createdAt.toISOString()
    }));
  }

  async function revokeInvitation(circleId: string, userId: string, inviteId: string) {
    await requireCircleOwner(circleId, userId, 'Only the circle owner can revoke invitations.');

    const invitation = await prisma.circleInvitation.findFirst({
      where: { id: inviteId, circleId }
    });
    if (!invitation) {
      throw new AppError(404, 'INVITATION_NOT_FOUND', 'Invitation not found.');
    }

    await prisma.circleInvitation.update({
      where: { id: inviteId },
      data: { revokedAt: clock() }
    });

    publishToUsers([userId], circleId, 'invitation.changed');
  }

  /**
   * Joins a private circle using a valid invitation code.
   * Syncs existing circle days BEFORE adding the member so past snapshots remain untouched,
   * then adds the member strictly to today's snapshot (Option B shared journey).
   */
  async function joinCircle(userId: string, rawCode: string) {
    const normalized = normalizeInviteCode(rawCode);
    if (normalized.length < 8) {
      throw new AppError(400, 'INVALID_INVITATION', 'Invalid invitation code.');
    }

    const tokenHash = sha256Hex(normalized);
    const invitation = await prisma.circleInvitation.findUnique({
      where: { tokenHash },
      include: {
        circle: {
          include: {
            members: { where: { status: 'ACTIVE' } }
          }
        }
      }
    });

    const now = clock();
    if (!invitation || invitation.revokedAt) {
      throw new AppError(404, 'INVALID_INVITATION', 'This invitation code is invalid or has been revoked.');
    }

    if (invitation.expiresAt.getTime() <= now.getTime()) {
      throw new AppError(410, 'INVITATION_EXPIRED', 'This invitation code has expired.');
    }

    if (invitation.useCount >= invitation.maxUses) {
      throw new AppError(410, 'INVITATION_EXHAUSTED', 'This invitation code has reached its maximum number of uses.');
    }

    const existingMembership = await prisma.circleMember.findUnique({
      where: {
        circleId_userId: { circleId: invitation.circleId, userId }
      }
    });

    if (existingMembership?.status === 'ACTIVE') {
      throw new AppError(409, 'ALREADY_MEMBER', 'You are already an active member of this reading circle.');
    }

    if (invitation.circle.members.length >= invitation.circle.maxMembers) {
      throw new AppError(
        409,
        'CIRCLE_FULL',
        `This reading circle has reached its limit of ${invitation.circle.maxMembers} active members.`
      );
    }

    const joiningUser = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, username: true }
    });
    if (!joiningUser) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found.');
    }

    // 1. Sync historical days with EXISTING members FIRST (never includes the new member)
    const { todayStr, elapsedDays } = await syncCircleAssignments(invitation.circleId);
    const currentDay = Math.min(elapsedDays, TOTAL_KURALS);

    // 2. Add new member & attach them ONLY to today's snapshot.
    // Row locks on the circle and invitation serialize concurrent joins in PostgreSQL;
    // the conditional invitation update below additionally guarantees maxUses is never
    // exceeded even if a transaction races with another join.
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "reading_circles" WHERE "id" = ${invitation.circleId} FOR UPDATE`;
      await tx.$queryRaw`SELECT "id" FROM "circle_invitations" WHERE "id" = ${invitation.id} FOR UPDATE`;

      const txNow = clock();
      const freshCircle = await tx.readingCircle.findUnique({
        where: { id: invitation.circleId },
        select: { id: true, ownerId: true, maxMembers: true }
      });
      if (!freshCircle) {
        throw new AppError(404, 'CIRCLE_NOT_FOUND', 'Reading circle not found.');
      }

      const freshInvite = await tx.circleInvitation.findUnique({ where: { id: invitation.id } });
      if (!freshInvite || freshInvite.revokedAt) {
        throw new AppError(404, 'INVALID_INVITATION', 'This invitation code is invalid or has been revoked.');
      }
      if (freshInvite.expiresAt.getTime() <= txNow.getTime()) {
        throw new AppError(410, 'INVITATION_EXPIRED', 'This invitation code has expired.');
      }
      if (freshInvite.useCount >= freshInvite.maxUses) {
        throw new AppError(410, 'INVITATION_EXHAUSTED', 'This invitation code has reached its maximum number of uses.');
      }

      const currentMembership = await tx.circleMember.findUnique({
        where: { circleId_userId: { circleId: invitation.circleId, userId } }
      });
      if (currentMembership?.status === 'ACTIVE') {
        throw new AppError(409, 'ALREADY_MEMBER', 'You are already an active member of this reading circle.');
      }

      const activeCount = await tx.circleMember.count({
        where: { circleId: invitation.circleId, status: 'ACTIVE' }
      });
      if (activeCount >= freshCircle.maxMembers) {
        throw new AppError(409, 'CIRCLE_FULL', 'This reading circle is now full.');
      }

      // Atomically consume one use only while the invitation is still valid and below maxUses.
      const consumed = await tx.circleInvitation.updateMany({
        where: {
          id: freshInvite.id,
          revokedAt: null,
          expiresAt: { gt: txNow },
          useCount: { lt: freshInvite.maxUses }
        },
        data: { useCount: { increment: 1 } }
      });
      if (consumed.count !== 1) {
        const latest = await tx.circleInvitation.findUnique({ where: { id: freshInvite.id } });
        if (!latest || latest.revokedAt) {
          throw new AppError(404, 'INVALID_INVITATION', 'This invitation code is invalid or has been revoked.');
        }
        if (latest.expiresAt.getTime() <= txNow.getTime()) {
          throw new AppError(410, 'INVITATION_EXPIRED', 'This invitation code has expired.');
        }
        throw new AppError(410, 'INVITATION_EXHAUSTED', 'This invitation code has reached its maximum number of uses.');
      }

      const role = freshCircle.ownerId === userId ? 'OWNER' : 'MEMBER';
      if (currentMembership) {
        await tx.circleMember.update({
          where: { id: currentMembership.id },
          data: { status: 'ACTIVE', role, joinedAt: txNow, leftAt: null }
        });
      } else {
        try {
          await tx.circleMember.create({
            data: {
              circleId: invitation.circleId,
              userId,
              role,
              status: 'ACTIVE',
              joinedAt: txNow
            }
          });
        } catch (err) {
          if (isPrismaUniqueError(err)) {
            throw new AppError(409, 'ALREADY_MEMBER', 'You are already an active member of this reading circle.');
          }
          throw err;
        }
      }

      const todayAssignment = await tx.circleDailyAssignment.findFirst({
        where: { circleId: invitation.circleId, dayNumber: currentDay }
      });

      if (todayAssignment) {
        await tx.circleDailyMemberSnapshot.upsert({
          where: {
            assignmentId_userId: {
              assignmentId: todayAssignment.id,
              userId
            }
          },
          update: {
            snapshotUsername: joiningUser.username
          },
          create: {
            assignmentId: todayAssignment.id,
            circleId: invitation.circleId,
            userId,
            snapshotUsername: joiningUser.username,
            assignedDate: todayAssignment.assignedDate,
            snapshotAt: txNow
          }
        });
      }
    });

    await recalculateCircleStreak(invitation.circleId, todayStr);
    await publishToActiveMembers(invitation.circleId, 'membership.changed');
    publishToUsers([invitation.circle.ownerId], invitation.circleId, 'invitation.changed');
    return getCircleDetail(invitation.circleId, userId);
  }

  /**
   * Member explicitly marks THEIR OWN assigned circle Kural as completed.
   * Never accepts another userId; never affects individual reading streak.
   */
  async function completeCircleReading(circleId: string, userId: string, assignmentId: string) {
    await requireActiveMembership(circleId, userId);
    const { now, todayStr } = await syncCircleAssignments(circleId);

    const assignment = await prisma.circleDailyAssignment.findFirst({
      where: { id: assignmentId, circleId }
    });
    if (!assignment) {
      throw new AppError(404, 'ASSIGNMENT_NOT_FOUND', 'Circle reading assignment not found.');
    }

    const assignedDateStr = dbDateToDateString(assignment.assignedDate);
    if (assignedDateStr > todayStr) {
      throw new AppError(400, 'FUTURE_ASSIGNMENT', 'Cannot complete a future circle reading.');
    }

    const snapshot = await prisma.circleDailyMemberSnapshot.findUnique({
      where: {
        assignmentId_userId: {
          assignmentId: assignment.id,
          userId
        }
      },
      include: { completion: true }
    });

    if (!snapshot) {
      throw new AppError(
        403,
        'NOT_ELIGIBLE_FOR_DAY',
        'You were not a member of this circle when that Kural was assigned.'
      );
    }

    if (snapshot.completion) {
      throw new AppError(409, 'ALREADY_COMPLETED', 'You have already completed this circle reading.');
    }

    const wasOnTime = assignedDateStr === todayStr;

    let completion;
    try {
      completion = await prisma.circleDailyCompletion.create({
        data: {
          assignmentId: assignment.id,
          snapshotId: snapshot.id,
          circleId,
          userId,
          kuralId: assignment.kuralId,
          assignedDate: assignment.assignedDate,
          completedDate: dateStringToDbDate(todayStr),
          completedAt: now,
          wasOnTime
        }
      });
    } catch (err) {
      if (isPrismaUniqueError(err)) {
        throw new AppError(409, 'ALREADY_COMPLETED', 'You have already completed this circle reading.');
      }
      throw err;
    }

    const streak = await recalculateCircleStreak(circleId, todayStr);

    await publishToActiveMembers(circleId, 'progress.changed');

    if (notifications) {
      const snapshotInfo = await prisma.circleDailyAssignment.findFirst({
        where: { id: assignment.id },
        include: {
          memberSnapshots: { select: { userId: true } },
          completions: { select: { wasOnTime: true } }
        }
      });
      const circle = await prisma.readingCircle.findUnique({
        where: { id: circleId },
        select: { id: true, name: true }
      });
      if (snapshotInfo && circle) {
        const eligibleCount = snapshotInfo.memberSnapshots.length;
        const onTimeCount = snapshotInfo.completions.filter((c: { wasOnTime: boolean }) => c.wasOnTime).length;
        if (eligibleCount > 0 && onTimeCount >= eligibleCount) {
          await notifications
            .handleCirclePerfectDay({
              circleId,
              circleName: circle.name,
              assignedDate: assignedDateStr,
              kuralNumber: assignment.kuralId,
              memberUserIds: snapshotInfo.memberSnapshots
                .map((s: { userId: string | null }) => s.userId)
                .filter((id: string | null): id is string => Boolean(id))
            })
            .catch(() => undefined);
        }
      }
    }

    return {
      completion: {
        id: completion.id,
        assignmentId: completion.assignmentId,
        kuralNumber: completion.kuralId,
        assignedDate: dbDateToDateString(completion.assignedDate),
        completedDate: dbDateToDateString(completion.completedDate),
        completedAt: completion.completedAt.toISOString(),
        wasOnTime: completion.wasOnTime
      },
      streak
    };
  }

  async function removeMemberOrLeave(
    circleId: string,
    targetUserId: string,
    newStatus: 'LEFT' | 'REMOVED'
  ) {
    const { todayStr } = await syncCircleAssignments(circleId);
    const now = clock();

    await prisma.$transaction(async (tx) => {
      await tx.circleMember.update({
        where: { circleId_userId: { circleId, userId: targetUserId } },
        // The owner is never removed/left; normalize any stale OWNER role on departure.
        data: { status: newStatus, leftAt: now, role: 'MEMBER' }
      });

      // Only remove from TODAY's snapshot if they have NOT completed today yet.
      // Past days' snapshots (assignedDate < todayStr) are NEVER modified.
      const todayAssignment = await tx.circleDailyAssignment.findFirst({
        where: { circleId, assignedDate: dateStringToDbDate(todayStr) }
      });

      if (todayAssignment) {
        const snap = await tx.circleDailyMemberSnapshot.findUnique({
          where: {
            assignmentId_userId: {
              assignmentId: todayAssignment.id,
              userId: targetUserId
            }
          },
          include: { completion: true }
        });
        if (snap && !snap.completion) {
          await tx.circleDailyMemberSnapshot.delete({ where: { id: snap.id } });
        }
      }
    });

    await recalculateCircleStreak(circleId, todayStr);
    // Active members see the updated roster; the departing member is also told so
    // any open detail page in their other tabs can immediately stop showing stale data.
    await publishToActiveMembers(circleId, 'membership.changed', [targetUserId]);
  }

  async function removeMember(circleId: string, actorUserId: string, targetUserId: string) {
    const { circle } = await requireCircleOwner(
      circleId,
      actorUserId,
      'Only the circle owner can remove members.'
    );
    if (actorUserId === targetUserId || targetUserId === circle.ownerId) {
      throw new AppError(400, 'CANNOT_REMOVE_OWNER', 'The owner cannot remove themselves. Delete the circle instead.');
    }

    const target = await prisma.circleMember.findUnique({
      where: { circleId_userId: { circleId, userId: targetUserId } }
    });
    if (!target || target.status !== 'ACTIVE') {
      throw new AppError(404, 'MEMBER_NOT_FOUND', 'Active member not found in this circle.');
    }

    await removeMemberOrLeave(circleId, targetUserId, 'REMOVED');
  }

  async function leaveCircle(circleId: string, userId: string) {
    await requireActiveMembership(circleId, userId);
    const circle = await prisma.readingCircle.findUnique({
      where: { id: circleId },
      select: { ownerId: true }
    });
    if (!circle) {
      throw new AppError(404, 'CIRCLE_NOT_FOUND', 'Reading circle not found.');
    }
    if (circle.ownerId === userId) {
      throw new AppError(
        400,
        'OWNER_CANNOT_LEAVE',
        'As the circle owner, please delete the circle if you wish to close it.'
      );
    }

    await removeMemberOrLeave(circleId, userId, 'LEFT');
  }

  async function getCircleMembers(circleId: string, userId: string) {
    await requireActiveMembership(circleId, userId);
    const circle = await prisma.readingCircle.findUnique({
      where: { id: circleId },
      select: { ownerId: true }
    });
    if (!circle) {
      throw new AppError(404, 'CIRCLE_NOT_FOUND', 'Reading circle not found.');
    }
    const members = await prisma.circleMember.findMany({
      where: { circleId, status: 'ACTIVE' },
      orderBy: { joinedAt: 'asc' },
      include: {
        user: { select: { id: true, username: true } }
      }
    });

    return members
      .map((m) => ({
        userId: m.userId,
        username: m.user.username,
        role: effectiveRole(circle, m.userId),
        joinedAt: m.joinedAt.toISOString(),
        isCurrentUser: m.userId === userId
      }))
      .sort((a, b) => {
        if (a.role !== b.role) return a.role === 'OWNER' ? -1 : 1;
        return a.joinedAt.localeCompare(b.joinedAt);
      });
  }

  async function getCircleHistory(circleId: string, userId: string) {
    await requireActiveMembership(circleId, userId);
    const { todayStr } = await syncCircleAssignments(circleId);

    const assignments = await prisma.circleDailyAssignment.findMany({
      where: { circleId },
      orderBy: { assignedDate: 'desc' },
      include: {
        memberSnapshots: true,
        completions: true,
        kural: {
          select: {
            number: true,
            line1Ta: true,
            line2Ta: true,
            section: { select: { nameTa: true, nameEn: true } },
            chapter: { select: { number: true, nameTa: true, nameEn: true } }
          }
        }
      }
    });

    return {
      todayDate: todayStr,
      items: assignments.map((a) => {
        const compSnapIds = new Set(a.completions.map((c) => c.snapshotId));
        const completedCount = a.memberSnapshots.filter((s) => compSnapIds.has(s.id)).length;
        const onTimeCount = a.completions.filter((c) => c.wasOnTime).length;
        const mySnap = a.memberSnapshots.find((s) => s.userId === userId);
        const myCompletion = mySnap ? a.completions.find((c) => c.snapshotId === mySnap.id) : null;

        return {
          assignmentId: a.id,
          dayNumber: a.dayNumber,
          kuralNumber: a.kural.number,
          assignedDate: dbDateToDateString(a.assignedDate),
          eligibleCount: a.memberSnapshots.length,
          completedCount,
          onTimeCount,
          isPerfectDay: a.memberSnapshots.length > 0 && onTimeCount >= a.memberSnapshots.length,
          myEligible: Boolean(mySnap),
          myCompleted: Boolean(myCompletion),
          myCompletedDate: myCompletion ? dbDateToDateString(myCompletion.completedDate) : null,
          chapter: a.kural.chapter,
          section: a.kural.section
        };
      })
    };
  }

  async function getCircleProgress(circleId: string, userId: string) {
    const detail = await getCircleDetail(circleId, userId);
    return {
      circleId: detail.id,
      todayDate: detail.todayDate,
      currentDayNumber: detail.currentDayNumber,
      kuralNumber: detail.currentAssignment?.kural.number ?? null,
      ...detail.todayProgress
    };
  }

  async function getCirclePending(circleId: string, userId: string) {
    const detail = await getCircleDetail(circleId, userId);
    return {
      circleId: detail.id,
      todayDate: detail.todayDate,
      myPending: detail.myPending,
      aggregatePending: detail.aggregatePending
    };
  }

  async function getCircleStreak(circleId: string, userId: string) {
    await requireActiveMembership(circleId, userId);
    const { todayStr } = await syncCircleAssignments(circleId);
    return recalculateCircleStreak(circleId, todayStr);
  }

  return {
    requireActiveMembership,
    createCircle,
    listUserCircles,
    getCircleDetail,
    updateCircle,
    deleteCircle,
    createInvitation,
    listInvitations,
    revokeInvitation,
    joinCircle,
    completeCircleReading,
    removeMember,
    leaveCircle,
    getCircleMembers,
    getCircleHistory,
    getCircleProgress,
    getCirclePending,
    getCircleStreak
  };
}

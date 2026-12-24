import crypto from 'node:crypto';
import type { PrismaClient } from '#prisma';
import {
  AUTHORISED_AUTHORS,
  AUTHOR_LABELS,
  CHAPTERS,
  SECTIONS,
  TOTAL_KURALS,
  buildKuralSourceUrl,
  getChapterForKural
} from '../../src/content/catalog.js';
import { dbDateToDateString } from '../../src/lib/date.js';

type Row = Record<string, any>;

function makeUniqueError() {
  const err = new Error('Unique constraint failed') as Error & { code: string };
  err.code = 'P2002';
  return err;
}

function sameDate(a: any, b: any): boolean {
  if (a instanceof Date && b instanceof Date) {
    return a.getTime() === b.getTime();
  }
  return a === b;
}

function matchesWhere(row: Row, where: Row | undefined): boolean {
  if (!where) return true;
  for (const [key, cond] of Object.entries(where)) {
    if (cond === undefined) continue;
    if (key === 'OR' && Array.isArray(cond)) {
      if (!cond.some((sub) => matchesWhere(row, sub))) return false;
      continue;
    }
    const val = row[key];
    if (cond === null) {
      if (val !== null && val !== undefined) return false;
      continue;
    }
    if (cond instanceof Date) {
      if (!sameDate(val, cond)) return false;
      continue;
    }
    if (typeof cond === 'object' && !Array.isArray(cond)) {
      if ('not' in cond && sameDate(val, cond.not)) return false;
      if ('lt' in cond) {
        if (!(val < cond.lt)) return false;
      }
      if ('lte' in cond) {
        if (!(val <= cond.lte)) return false;
      }
      if ('gt' in cond) {
        if (!(val > cond.gt)) return false;
      }
      if ('in' in cond) {
        if (!Array.isArray(cond.in) || !cond.in.some((item: any) => sameDate(val, item))) return false;
      }
      if ('notIn' in cond) {
        if (Array.isArray(cond.notIn) && cond.notIn.some((item: any) => sameDate(val, item))) return false;
      }
      if ('contains' in cond) {
        if (typeof val !== 'string' || !val.toLowerCase().includes(String(cond.contains).toLowerCase())) {
          return false;
        }
      }
      // Composite unique keys
      if (
        !('not' in cond) &&
        !('lt' in cond) &&
        !('lte' in cond) &&
        !('gt' in cond) &&
        !('in' in cond) &&
        !('notIn' in cond) &&
        !('contains' in cond)
      ) {
        if (!matchesWhere(row, cond)) return false;
      }
      continue;
    }
    if (val !== cond) return false;
  }
  return true;
}

function sortRows(rows: Row[], orderBy: any): Row[] {
  if (!orderBy) return [...rows];
  const specs = Array.isArray(orderBy) ? orderBy : [orderBy];
  return [...rows].sort((a, b) => {
    for (const spec of specs) {
      const [key, dir] = Object.entries(spec)[0] as [string, 'asc' | 'desc'];
      const av = a[key] instanceof Date ? a[key].getTime() : a[key];
      const bv = b[key] instanceof Date ? b[key].getTime() : b[key];
      if (av === bv) continue;
      const cmp = av < bv ? -1 : 1;
      return dir === 'desc' ? -cmp : cmp;
    }
    return 0;
  });
}

function applySelect(obj: Row, select: Row | undefined): Row {
  if (!select) return { ...obj };
  const out: Row = {};
  for (const [k, v] of Object.entries(select)) {
    if (v) out[k] = obj[k];
  }
  return out;
}

function cloneStoreValue<T>(value: T): T {
  if (value instanceof Date) return new Date(value.getTime()) as unknown as T;
  if (Array.isArray(value)) return value.map((item) => cloneStoreValue(item)) as unknown as T;
  if (value && typeof value === 'object') {
    const out: Row = {};
    for (const [key, entry] of Object.entries(value as Row)) {
      out[key] = cloneStoreValue(entry);
    }
    return out as T;
  }
  return value;
}

/**
 * In-memory relational PrismaClient fake enforcing unique constraints, foreign keys,
 * cascades, and onDelete: SetNull for deterministic HTTP API integration tests.
 */
export function createInMemoryPrisma(): PrismaClient {
  const store = {
    users: [] as Row[],
    sessions: [] as Row[],
    sections: SECTIONS.map((s) => ({ ...s })) as Row[],
    chapters: CHAPTERS.map((c) => ({ id: c.number, ...c })) as Row[],
    kurals: Array.from({ length: TOTAL_KURALS }, (_, idx) => {
      const number = idx + 1;
      const ch = getChapterForKural(number);
      return {
        id: number,
        number,
        sectionId: ch.sectionId,
        chapterId: ch.number,
        line1Ta: number === 1 ? 'அகர முதல எழுத்தெல்லாம் ஆதி' : null,
        line2Ta: number === 1 ? 'பகவன் முதற்றே உலகு.' : null,
        contentStatus: 'AWAITING_AUTHORISED_IMPORT',
        sourceUrl: buildKuralSourceUrl(number),
        rightsVerified: false,
        importedAt: null,
        updatedAt: new Date()
      };
    }) as Row[],
    explanations: [] as Row[],
    dailyAssignments: [] as Row[],
    readingCompletions: [] as Row[],
    readingStreaks: [] as Row[],
    readingCircles: [] as Row[],
    circleMembers: [] as Row[],
    circleInvitations: [] as Row[],
    circleDailyAssignments: [] as Row[],
    circleDailyMemberSnapshots: [] as Row[],
    circleDailyCompletions: [] as Row[],
    circleStreaks: [] as Row[],
    userNotificationPreferences: [] as Row[],
    pushSubscriptions: [] as Row[],
    notifications: [] as Row[]
  };

  for (let n = 1; n <= TOTAL_KURALS; n++) {
    for (const author of AUTHORISED_AUTHORS) {
      const meta = AUTHOR_LABELS[author];
      store.explanations.push({
        id: crypto.randomUUID(),
        kuralId: n,
        author,
        textTa: null,
        status: 'AWAITING_AUTHORISED_IMPORT',
        sourceName: meta.sourceName,
        sourceUrl: meta.sourceUrl,
        licenseName: meta.licenseName,
        licenseUrl: meta.licenseUrl,
        attributionText: meta.attributionText,
        shareAlikeRequired: meta.shareAlikeRequired,
        headerRetained: false,
        rightsVerified: false,
        licenseNote: meta.defaultLicenseNote,
        importedAt: null,
        updatedAt: new Date()
      });
    }
  }

  function hydrateKural(k: Row, include?: Row): Row {
    const out = { ...k };
    if (include?.section) {
      const sec = store.sections.find((s) => s.id === k.sectionId);
      out.section = sec ? applySelect(sec, include.section.select) : null;
    }
    if (include?.chapter) {
      const ch = store.chapters.find((c) => c.number === k.chapterId);
      out.chapter = ch ? applySelect(ch, include.chapter.select) : null;
    }
    if (include?.explanations) {
      out.explanations = store.explanations
        .filter((e) => e.kuralId === k.id)
        .map((e) => applySelect(e, include.explanations.select));
    }
    return out;
  }

  function hydrateUser(u: Row, select?: Row): Row {
    return applySelect(u, select);
  }

  function hydrateDailyAssignment(a: Row, include?: Row): Row {
    const out = { ...a };
    if (include?.kural) {
      const k = store.kurals.find((r) => r.id === a.kuralId);
      out.kural = k ? hydrateKural(k, include.kural.include ?? include.kural.select) : null;
      if (include.kural.select) {
        const picked: Row = {};
        for (const [key, val] of Object.entries(include.kural.select)) {
          if (key === 'section' && val) {
            const sec = store.sections.find((s) => s.id === k?.sectionId);
            picked.section = sec ? applySelect(sec, (val as Row).select) : null;
          } else if (key === 'chapter' && val) {
            const ch = store.chapters.find((c) => c.number === k?.chapterId);
            picked.chapter = ch ? applySelect(ch, (val as Row).select) : null;
          } else if (val && k) {
            picked[key] = k[key];
          }
        }
        out.kural = picked;
      }
    }
    if (include?.completion) {
      out.completion = store.readingCompletions.find((c) => c.assignmentId === a.id) ?? null;
    }
    return out;
  }

  function hydrateCircleAssignment(a: Row, include?: Row): Row {
    const out = { ...a };
    if (include?.kural) {
      const k = store.kurals.find((r) => r.id === a.kuralId);
      if (include.kural.include) {
        out.kural = k ? hydrateKural(k, include.kural.include) : null;
      } else if (include.kural.select) {
        const picked: Row = {};
        for (const [key, val] of Object.entries(include.kural.select)) {
          if (key === 'section' && val) {
            const sec = store.sections.find((s) => s.id === k?.sectionId);
            picked.section = sec ? applySelect(sec, (val as Row).select) : null;
          } else if (key === 'chapter' && val) {
            const ch = store.chapters.find((c) => c.number === k?.chapterId);
            picked.chapter = ch ? applySelect(ch, (val as Row).select) : null;
          } else if (val && k) {
            picked[key] = k[key];
          }
        }
        out.kural = picked;
      }
    }
    if (include?.memberSnapshots) {
      const snaps = sortRows(
        store.circleDailyMemberSnapshots.filter((s) => s.assignmentId === a.id),
        include.memberSnapshots.orderBy
      );
      out.memberSnapshots = include.memberSnapshots.select
        ? snaps.map((s) => applySelect(s, include.memberSnapshots.select))
        : snaps;
    }
    if (include?.completions) {
      const comps = store.circleDailyCompletions.filter((c) => c.assignmentId === a.id);
      out.completions = include.completions.select
        ? comps.map((c) => applySelect(c, include.completions.select))
        : comps;
    }
    return out;
  }

  function deleteCircleCascade(circleId: string) {
    store.readingCircles = store.readingCircles.filter((c) => c.id !== circleId);
    store.circleMembers = store.circleMembers.filter((m) => m.circleId !== circleId);
    store.circleInvitations = store.circleInvitations.filter((i) => i.circleId !== circleId);
    store.circleDailyAssignments = store.circleDailyAssignments.filter((a) => a.circleId !== circleId);
    store.circleDailyMemberSnapshots = store.circleDailyMemberSnapshots.filter((s) => s.circleId !== circleId);
    store.circleDailyCompletions = store.circleDailyCompletions.filter((c) => c.circleId !== circleId);
    store.circleStreaks = store.circleStreaks.filter((s) => s.circleId !== circleId);
  }

  // Interactive transactions are serialized and rolled back on error. This mirrors
  // the ordering of PostgreSQL row locks used by the join flow closely enough for
  // deterministic API tests; $queryRaw is a lock stub and does not model real
  // database locking/isolation behavior, so real PostgreSQL integration coverage
  // is still required for genuine row-lock verification.
  let transactionQueue: Promise<unknown> = Promise.resolve();

  function applyUpdateData(target: Row, data: Row) {
    for (const [k, v] of Object.entries(data)) {
      if (v && typeof v === 'object' && 'increment' in (v as Row)) {
        target[k] = (target[k] ?? 0) + (v as Row).increment;
      } else {
        target[k] = v;
      }
    }
  }

  const client: any = {
    $queryRaw: async () => [{ '?column?': 1 }],
    $transaction: async (arg: any) => {
      if (typeof arg === 'function') {
        const run = transactionQueue.then(async () => {
          const snapshot = cloneStoreValue(store);
          try {
            return await arg(client);
          } catch (err) {
            for (const key of Object.keys(store)) {
              (store as any)[key] = cloneStoreValue((snapshot as any)[key]);
            }
            throw err;
          }
        });
        transactionQueue = run.then(
          () => undefined,
          () => undefined
        );
        return run;
      }
      const results = [];
      for (const op of arg) results.push(await op);
      return results;
    },
    $disconnect: async () => undefined,

    user: {
      findUnique: async ({ where, select }: any) => {
        const u = store.users.find((r) => matchesWhere(r, where));
        return u ? (select ? hydrateUser(u, select) : { ...u }) : null;
      },
      findMany: async ({ where, include, select, orderBy }: any = {}) => {
        const rows = sortRows(store.users.filter((r) => matchesWhere(r, where)), orderBy);
        return rows.map((u) => {
          const out = select ? hydrateUser(u, select) : { ...u };
          if (include?.notificationPreference) {
            out.notificationPreference =
              store.userNotificationPreferences.find((p) => p.userId === u.id) ?? null;
          }
          return out;
        });
      },
      create: async ({ data }: any) => {
        if (store.users.some((u) => u.usernameNormalized === data.usernameNormalized)) {
          throw makeUniqueError();
        }
        const now = new Date();
        const row: Row = { id: crypto.randomUUID(), createdAt: now, updatedAt: now, ...data };
        store.users.push(row);
        return { ...row };
      },
      update: async ({ where, data }: any) => {
        const u = store.users.find((r) => matchesWhere(r, where));
        if (!u) throw new Error('User not found');
        Object.assign(u, data, { updatedAt: new Date() });
        return { ...u };
      },
      delete: async ({ where }: any) => {
        const u = store.users.find((r) => matchesWhere(r, where));
        if (!u) throw new Error('User not found');
        store.users = store.users.filter((r) => r.id !== u.id);
        store.sessions = store.sessions.filter((s) => s.userId !== u.id);
        store.dailyAssignments = store.dailyAssignments.filter((a) => a.userId !== u.id);
        store.readingCompletions = store.readingCompletions.filter((c) => c.userId !== u.id);
        store.readingStreaks = store.readingStreaks.filter((s) => s.userId !== u.id);
        // Cascade delete owned circles
        const owned = store.readingCircles.filter((c) => c.ownerId === u.id).map((c) => c.id);
        for (const cid of owned) deleteCircleCascade(cid);
        store.circleMembers = store.circleMembers.filter((m) => m.userId !== u.id);
        // Preserve historical snapshots & completions with userId = null (onDelete: SetNull)
        for (const snap of store.circleDailyMemberSnapshots) {
          if (snap.userId === u.id) snap.userId = null;
        }
        for (const comp of store.circleDailyCompletions) {
          if (comp.userId === u.id) comp.userId = null;
        }
        store.userNotificationPreferences = store.userNotificationPreferences.filter(
          (p) => p.userId !== u.id
        );
        store.pushSubscriptions = store.pushSubscriptions.filter((s) => s.userId !== u.id);
        store.notifications = store.notifications.filter((n) => n.userId !== u.id);
        return { ...u };
      }
    },

    session: {
      findMany: async ({ where, select, orderBy }: any = {}) =>
        sortRows(store.sessions.filter((r) => matchesWhere(r, where)), orderBy).map((s) =>
          applySelect(s, select)
        ),
      findUnique: async ({ where, include }: any) => {
        const s = store.sessions.find((r) => matchesWhere(r, where));
        if (!s) return null;
        const out: Row = { ...s };
        if (include?.user) {
          const u = store.users.find((r) => r.id === s.userId);
          out.user = u ? hydrateUser(u, include.user.select) : null;
        }
        return out;
      },
      create: async ({ data }: any) => {
        if (store.sessions.some((s) => s.tokenHash === data.tokenHash)) throw makeUniqueError();
        const row: Row = { id: crypto.randomUUID(), createdAt: new Date(), lastSeenAt: new Date(), ...data };
        store.sessions.push(row);
        return { ...row };
      },
      update: async ({ where, data }: any) => {
        const s = store.sessions.find((r) => matchesWhere(r, where));
        if (!s) throw new Error('Session not found');
        Object.assign(s, data);
        return { ...s };
      },
      delete: async ({ where }: any) => {
        const idx = store.sessions.findIndex((r) => matchesWhere(r, where));
        if (idx === -1) throw new Error('Session not found');
        const [removed] = store.sessions.splice(idx, 1);
        return removed;
      },
      deleteMany: async ({ where }: any) => {
        const before = store.sessions.length;
        store.sessions = store.sessions.filter((r) => !matchesWhere(r, where));
        return { count: before - store.sessions.length };
      }
    },

    section: {
      count: async () => store.sections.length,
      findMany: async ({ orderBy, select }: any = {}) =>
        sortRows(store.sections, orderBy).map((s) => applySelect(s, select))
    },

    chapter: {
      count: async () => store.chapters.length,
      findUnique: async ({ where, include }: any) => {
        const c = store.chapters.find((r) => matchesWhere(r, where));
        if (!c) return null;
        const out = { ...c };
        if (include?.section) {
          const sec = store.sections.find((s) => s.id === c.sectionId);
          out.section = sec ? applySelect(sec, include.section.select) : null;
        }
        return out;
      },
      findMany: async ({ where, orderBy, select }: any = {}) =>
        sortRows(store.chapters.filter((r) => matchesWhere(r, where)), orderBy).map((c) => {
          const out = applySelect(c, select);
          if (select?.section) {
            const sec = store.sections.find((s) => s.id === c.sectionId);
            out.section = sec ? applySelect(sec, select.section.select) : null;
          }
          return out;
        })
    },

    kural: {
      count: async ({ where }: any = {}) => store.kurals.filter((r) => matchesWhere(r, where)).length,
      findUnique: async ({ where, include }: any) => {
        const k = store.kurals.find((r) => matchesWhere(r, where));
        return k ? hydrateKural(k, include) : null;
      },
      findMany: async ({ where, orderBy, skip = 0, take, include, select }: any = {}) => {
        let rows = sortRows(store.kurals.filter((r) => matchesWhere(r, where)), orderBy);
        if (take !== undefined) rows = rows.slice(skip, skip + take);
        return rows.map((k) => {
          if (select) {
            const out = applySelect(k, select);
            if (select.explanations) {
              out.explanations = store.explanations
                .filter((e) => e.kuralId === k.id)
                .map((e) => applySelect(e, select.explanations.select));
            }
            return out;
          }
          return hydrateKural(k, include);
        });
      }
    },

    dailyAssignment: {
      create: async ({ data }: any) => {
        const exists = store.dailyAssignments.some(
          (a) =>
            (a.userId === data.userId && a.dayNumber === data.dayNumber) ||
            (a.userId === data.userId && sameDate(a.assignedDate, data.assignedDate))
        );
        if (exists) throw makeUniqueError();
        const row: Row = { id: crypto.randomUUID(), createdAt: new Date(), ...data };
        store.dailyAssignments.push(row);
        return { ...row };
      },
      createMany: async ({ data, skipDuplicates }: any) => {
        let count = 0;
        for (const item of data) {
          const exists = store.dailyAssignments.some(
            (a) =>
              (a.userId === item.userId && a.dayNumber === item.dayNumber) ||
              (a.userId === item.userId && sameDate(a.assignedDate, item.assignedDate))
          );
          if (exists && skipDuplicates) continue;
          if (exists) throw makeUniqueError();
          store.dailyAssignments.push({ id: crypto.randomUUID(), createdAt: new Date(), ...item });
          count += 1;
        }
        return { count };
      },
      count: async ({ where }: any) =>
        store.dailyAssignments.filter((a) => {
          if (where?.completion === null) {
            if (store.readingCompletions.some((c) => c.assignmentId === a.id)) return false;
            const copy = { ...where };
            delete copy.completion;
            return matchesWhere(a, copy);
          }
          return matchesWhere(a, where);
        }).length,
      findFirst: async ({ where, include }: any) => {
        const a = store.dailyAssignments.find((r) => matchesWhere(r, where));
        return a ? hydrateDailyAssignment(a, include) : null;
      },
      findMany: async ({ where, orderBy, include, select }: any) => {
        const rows = sortRows(
          store.dailyAssignments.filter((a) => {
            if (where?.completion === null) {
              if (store.readingCompletions.some((c) => c.assignmentId === a.id)) return false;
              const copy = { ...where };
              delete copy.completion;
              return matchesWhere(a, copy);
            }
            return matchesWhere(a, where);
          }),
          orderBy
        );
        return rows.map((r) => (select ? applySelect(r, select) : hydrateDailyAssignment(r, include)));
      }
    },

    readingCompletion: {
      findMany: async ({ where, select }: any) =>
        store.readingCompletions
          .filter((r) => matchesWhere(r, where))
          .map((r) => applySelect(r, select)),
      create: async ({ data }: any) => {
        if (store.readingCompletions.some((c) => c.assignmentId === data.assignmentId)) {
          throw makeUniqueError();
        }
        const row: Row = { id: crypto.randomUUID(), ...data };
        store.readingCompletions.push(row);
        return { ...row };
      }
    },

    readingStreak: {
      findUnique: async ({ where }: any) => {
        const s = store.readingStreaks.find((r) => matchesWhere(r, where));
        return s ? { ...s } : null;
      },
      create: async ({ data }: any) => {
        const row: Row = { updatedAt: new Date(), ...data };
        store.readingStreaks.push(row);
        return { ...row };
      },
      upsert: async ({ where, create, update }: any) => {
        const s = store.readingStreaks.find((r) => matchesWhere(r, where));
        if (s) {
          Object.assign(s, update, { updatedAt: new Date() });
          return { ...s };
        }
        const row: Row = { updatedAt: new Date(), ...create };
        store.readingStreaks.push(row);
        return { ...row };
      }
    },

    readingCircle: {
      findUnique: async ({ where, include }: any) => {
        const c = store.readingCircles.find((r) => matchesWhere(r, where));
        if (!c) return null;
        const out = { ...c };
        if (include?.members) {
          let mems = store.circleMembers.filter(
            (m) => m.circleId === c.id && matchesWhere(m, include.members.where)
          );
          if (include.members.include?.user) {
            mems = mems.map((m) => {
              const u = store.users.find((x) => x.id === m.userId);
              return { ...m, user: u ? hydrateUser(u, include.members.include.user.select) : null };
            });
          }
          out.members = mems;
        }
        return out;
      },
      create: async ({ data }: any) => {
        const now = new Date();
        const row: Row = { id: crypto.randomUUID(), createdAt: now, updatedAt: now, ...data };
        store.readingCircles.push(row);
        return { ...row };
      },
      update: async ({ where, data }: any) => {
        const c = store.readingCircles.find((r) => matchesWhere(r, where));
        if (!c) throw new Error('Circle not found');
        Object.assign(c, data, { updatedAt: new Date() });
        return { ...c };
      },
      delete: async ({ where }: any) => {
        const c = store.readingCircles.find((r) => matchesWhere(r, where));
        if (!c) throw new Error('Circle not found');
        deleteCircleCascade(c.id);
        return c;
      }
    },

    circleMember: {
      findUnique: async ({ where }: any) => {
        const m = store.circleMembers.find((r) => matchesWhere(r, where.circleId_userId ?? where));
        return m ? { ...m } : null;
      },
      count: async ({ where }: any) =>
        store.circleMembers.filter((m) => matchesWhere(m, where)).length,
      findMany: async ({ where, orderBy, include, select }: any) => {
        const rows = sortRows(
          store.circleMembers.filter((m) => matchesWhere(m, where)),
          orderBy
        );
        return rows.map((m) => {
          const out = select ? applySelect(m, select) : { ...m };
          if (include?.user) {
            const u = store.users.find((x) => x.id === m.userId);
            out.user = u ? hydrateUser(u, include.user.select) : null;
          }
          return out;
        });
      },
      create: async ({ data }: any) => {
        if (store.circleMembers.some((m) => m.circleId === data.circleId && m.userId === data.userId)) {
          throw makeUniqueError();
        }
        const row: Row = { id: crypto.randomUUID(), leftAt: null, ...data };
        store.circleMembers.push(row);
        return { ...row };
      },
      update: async ({ where, data }: any) => {
        const m = store.circleMembers.find((r) => matchesWhere(r, where.circleId_userId ?? where));
        if (!m) throw new Error('Member not found');
        Object.assign(m, data);
        return { ...m };
      }
    },

    circleInvitation: {
      findUnique: async ({ where, include }: any) => {
        const inv = store.circleInvitations.find((r) => matchesWhere(r, where));
        if (!inv) return null;
        const out = { ...inv };
        if (include?.circle) {
          out.circle = await client.readingCircle.findUnique({
            where: { id: inv.circleId },
            include: include.circle.include
          });
        }
        return out;
      },
      findFirst: async ({ where }: any) => {
        const inv = store.circleInvitations.find((r) => matchesWhere(r, where));
        return inv ? { ...inv } : null;
      },
      findMany: async ({ where, orderBy, select }: any) =>
        sortRows(store.circleInvitations.filter((r) => matchesWhere(r, where)), orderBy).map((i) =>
          applySelect(i, select)
        ),
      create: async ({ data }: any) => {
        if (store.circleInvitations.some((i) => i.tokenHash === data.tokenHash)) throw makeUniqueError();
        const row: Row = { id: crypto.randomUUID(), createdAt: new Date(), revokedAt: null, ...data };
        store.circleInvitations.push(row);
        return { ...row };
      },
      update: async ({ where, data }: any) => {
        const inv = store.circleInvitations.find((r) => matchesWhere(r, where));
        if (!inv) throw new Error('Invitation not found');
        applyUpdateData(inv, data);
        return { ...inv };
      },
      updateMany: async ({ where, data }: any) => {
        const rows = store.circleInvitations.filter((r) => matchesWhere(r, where));
        for (const inv of rows) applyUpdateData(inv, data);
        return { count: rows.length };
      }
    },

    circleDailyAssignment: {
      create: async ({ data }: any) => {
        const exists = store.circleDailyAssignments.some(
          (a) =>
            (a.circleId === data.circleId && a.dayNumber === data.dayNumber) ||
            (a.circleId === data.circleId && sameDate(a.assignedDate, data.assignedDate))
        );
        if (exists) throw makeUniqueError();
        const row: Row = { id: crypto.randomUUID(), createdAt: new Date(), ...data };
        store.circleDailyAssignments.push(row);
        return { ...row };
      },
      findFirst: async ({ where, include }: any) => {
        const a = store.circleDailyAssignments.find((r) => matchesWhere(r, where));
        return a ? hydrateCircleAssignment(a, include) : null;
      },
      findMany: async ({ where, orderBy, include, select }: any) => {
        const rows = sortRows(
          store.circleDailyAssignments.filter((r) => matchesWhere(r, where)),
          orderBy
        );
        return rows.map((r) => (select ? applySelect(r, select) : hydrateCircleAssignment(r, include)));
      }
    },

    circleDailyMemberSnapshot: {
      create: async ({ data }: any) => {
        const exists = store.circleDailyMemberSnapshots.some(
          (s) => s.assignmentId === data.assignmentId && s.userId === data.userId && data.userId !== null
        );
        if (exists) throw makeUniqueError();
        const row: Row = { id: crypto.randomUUID(), ...data };
        store.circleDailyMemberSnapshots.push(row);
        return { ...row };
      },
      createMany: async ({ data, skipDuplicates }: any) => {
        let count = 0;
        for (const item of data) {
          const exists = store.circleDailyMemberSnapshots.some(
            (s) => s.assignmentId === item.assignmentId && s.userId === item.userId
          );
          if (exists && skipDuplicates) continue;
          if (exists) throw makeUniqueError();
          store.circleDailyMemberSnapshots.push({ id: crypto.randomUUID(), ...item });
          count += 1;
        }
        return { count };
      },
      findUnique: async ({ where, include }: any) => {
        const s = store.circleDailyMemberSnapshots.find((r) =>
          matchesWhere(r, where.assignmentId_userId ?? where)
        );
        if (!s) return null;
        const out = { ...s };
        if (include?.completion) {
          out.completion = store.circleDailyCompletions.find((c) => c.snapshotId === s.id) ?? null;
        }
        return out;
      },
      upsert: async ({ where, create, update }: any) => {
        const s = store.circleDailyMemberSnapshots.find((r) =>
          matchesWhere(r, where.assignmentId_userId ?? where)
        );
        if (s) {
          Object.assign(s, update);
          return { ...s };
        }
        const row: Row = { id: crypto.randomUUID(), ...create };
        store.circleDailyMemberSnapshots.push(row);
        return { ...row };
      },
      delete: async ({ where }: any) => {
        const idx = store.circleDailyMemberSnapshots.findIndex((r) => matchesWhere(r, where));
        if (idx === -1) throw new Error('Snapshot not found');
        const [removed] = store.circleDailyMemberSnapshots.splice(idx, 1);
        return removed;
      }
    },

    circleDailyCompletion: {
      count: async ({ where }: any) =>
        store.circleDailyCompletions.filter((c) => matchesWhere(c, where)).length,
      create: async ({ data }: any) => {
        if (
          store.circleDailyCompletions.some(
            (c) =>
              c.snapshotId === data.snapshotId ||
              (c.assignmentId === data.assignmentId && c.userId === data.userId)
          )
        ) {
          throw makeUniqueError();
        }
        const row: Row = { id: crypto.randomUUID(), ...data };
        store.circleDailyCompletions.push(row);
        return { ...row };
      }
    },

    circleStreak: {
      findUnique: async ({ where }: any) => {
        const s = store.circleStreaks.find((r) => matchesWhere(r, where));
        return s ? { ...s } : null;
      },
      create: async ({ data }: any) => {
        const row: Row = { updatedAt: new Date(), ...data };
        store.circleStreaks.push(row);
        return { ...row };
      },
      upsert: async ({ where, create, update }: any) => {
        const s = store.circleStreaks.find((r) => matchesWhere(r, where));
        if (s) {
          Object.assign(s, update, { updatedAt: new Date() });
          return { ...s };
        }
        const row: Row = { updatedAt: new Date(), ...create };
        store.circleStreaks.push(row);
        return { ...row };
      }
    },

    userNotificationPreference: {
      findUnique: async ({ where }: any) => {
        const p = store.userNotificationPreferences.find((r) => matchesWhere(r, where));
        return p ? { ...p } : null;
      },
      create: async ({ data }: any) => {
        if (store.userNotificationPreferences.some((p) => p.userId === data.userId)) {
          throw makeUniqueError();
        }
        const now = new Date();
        const row: Row = {
          dailyReminderEnabled: true,
          reminderTime: '20:00',
          timezone: 'Asia/Kolkata',
          secondReminderEnabled: true,
          streakAtRiskEnabled: true,
          completionNotificationsEnabled: true,
          milestoneNotificationsEnabled: true,
          invitationNotificationsEnabled: true,
          groupUpdatesEnabled: true,
          pushEnabled: true,
          quietHoursEnabled: true,
          quietHoursStart: '22:00',
          quietHoursEnd: '07:00',
          createdAt: now,
          updatedAt: now,
          ...data
        };
        store.userNotificationPreferences.push(row);
        return { ...row };
      },
      update: async ({ where, data }: any) => {
        const p = store.userNotificationPreferences.find((r) => matchesWhere(r, where));
        if (!p) throw new Error('Notification preferences not found');
        Object.assign(p, data, { updatedAt: new Date() });
        return { ...p };
      }
    },

    pushSubscription: {
      count: async ({ where }: any = {}) =>
        store.pushSubscriptions.filter((s) => matchesWhere(s, where)).length,
      findUnique: async ({ where }: any) => {
        const s = store.pushSubscriptions.find((r) => matchesWhere(r, where));
        return s ? { ...s } : null;
      },
      findMany: async ({ where, orderBy }: any = {}) =>
        sortRows(store.pushSubscriptions.filter((s) => matchesWhere(s, where)), orderBy).map((s) => ({
          ...s
        })),
      create: async ({ data }: any) => {
        if (store.pushSubscriptions.some((s) => s.endpoint === data.endpoint)) {
          throw makeUniqueError();
        }
        const row: Row = {
          id: crypto.randomUUID(),
          failureCount: 0,
          lastUsedAt: null,
          createdAt: new Date(),
          userAgent: null,
          ...data
        };
        store.pushSubscriptions.push(row);
        return { ...row };
      },
      update: async ({ where, data }: any) => {
        const s = store.pushSubscriptions.find((r) => matchesWhere(r, where));
        if (!s) throw new Error('Push subscription not found');
        Object.assign(s, data);
        return { ...s };
      },
      delete: async ({ where }: any) => {
        const idx = store.pushSubscriptions.findIndex((r) => matchesWhere(r, where));
        if (idx === -1) throw new Error('Push subscription not found');
        const [removed] = store.pushSubscriptions.splice(idx, 1);
        return removed;
      },
      deleteMany: async ({ where }: any) => {
        const before = store.pushSubscriptions.length;
        store.pushSubscriptions = store.pushSubscriptions.filter((s) => !matchesWhere(s, where));
        return { count: before - store.pushSubscriptions.length };
      }
    },

    notification: {
      findMany: async ({ where, orderBy, skip = 0, take }: any = {}) => {
        let rows = sortRows(store.notifications.filter((n) => matchesWhere(n, where)), orderBy);
        if (take !== undefined) rows = rows.slice(skip, skip + take);
        return rows.map((n) => ({ ...n }));
      },
      count: async ({ where }: any = {}) =>
        store.notifications.filter((n) => matchesWhere(n, where)).length,
      findFirst: async ({ where }: any) => {
        const n = store.notifications.find((r) => matchesWhere(r, where));
        return n ? { ...n } : null;
      },
      create: async ({ data }: any) => {
        if (
          store.notifications.some(
            (n) => n.userId === data.userId && n.dedupeKey === data.dedupeKey
          )
        ) {
          throw makeUniqueError();
        }
        const row: Row = {
          id: crypto.randomUUID(),
          readAt: null,
          createdAt: new Date(),
          params: null,
          linkPath: null,
          localDate: null,
          ...data
        };
        store.notifications.push(row);
        return { ...row };
      },
      update: async ({ where, data }: any) => {
        const n = store.notifications.find((r) => matchesWhere(r, where));
        if (!n) throw new Error('Notification not found');
        Object.assign(n, data);
        return { ...n };
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const n of store.notifications) {
          if (matchesWhere(n, where)) {
            Object.assign(n, data);
            count += 1;
          }
        }
        return { count };
      },
      deleteMany: async ({ where }: any) => {
        const before = store.notifications.length;
        store.notifications = store.notifications.filter((n) => !matchesWhere(n, where));
        return { count: before - store.notifications.length };
      }
    },

    __debugStore: store,
    __debugFormatDates: () =>
      store.circleDailyMemberSnapshots.map((s) => ({
        date: dbDateToDateString(s.assignedDate),
        user: s.snapshotUsername
      }))
  };

  return client as PrismaClient;
}

export type ExplanationAuthor = 'PARIMELAZHAGAR' | 'MANAKKUDAVAR';
export type ContentStatus = 'VERIFIED' | 'PARTIAL' | 'AWAITING_AUTHORISED_IMPORT';

export interface UserSummary {
  id: string;
  username: string;
  timezone: string;
  preferredLanguage?: 'ta' | 'en' | 'tl';
  journeyStartDate: string;
  createdAt: string;
}

export interface UserStats {
  totalCompleted: number;
  currentStreak: number;
  longestStreak: number;
  progressPercent: number;
  journeyDayNumber: number;
  journeyCompleted: boolean;
  pendingCount: number;
}

export interface SectionItem {
  id: number;
  code: string;
  nameTa: string;
  nameEn: string;
  chapterCount: number;
  kuralCount: number;
  startKural: number;
  endKural: number;
}

export interface ChapterItem {
  number: number;
  sectionId: number;
  nameTa: string;
  nameEn: string;
  startKural: number;
  endKural: number;
  section?: {
    id: number;
    code: string;
    nameTa: string;
    nameEn: string;
  };
}

export interface ExplanationItem {
  author: ExplanationAuthor;
  authorLabelTa: string;
  authorLabelEn: string;
  textTa: string | null;
  status: ContentStatus;
  sourceName: string;
  sourceUrl: string;
  licenseName: string;
  licenseUrl: string;
  attributionText: string;
  shareAlikeRequired: boolean;
  headerRetained: boolean;
  rightsVerified: boolean;
  licenseNote: string | null;
}

export interface KuralItem {
  number: number;
  line1Ta: string | null;
  line2Ta: string | null;
  contentStatus: ContentStatus;
  sourceUrl: string;
  rightsVerified: boolean;
  section: {
    id: number;
    code: string;
    nameTa: string;
    nameEn: string;
  };
  chapter: {
    number: number;
    nameTa: string;
    nameEn: string;
  };
  explanations: ExplanationItem[];
  prevKural: number | null;
  nextKural: number | null;
}

export interface PendingReadingItem {
  assignmentId: string;
  dayNumber: number;
  kuralNumber: number;
  assignedDate: string;
  line1Ta: string | null;
  line2Ta: string | null;
  contentStatus?: ContentStatus;
  section: { nameTa: string; nameEn: string };
  chapter: { number: number; nameTa: string; nameEn: string };
}

export interface StreakSummary {
  currentStreak: number;
  longestStreak: number;
  totalCompleted: number;
  dailyAssignmentsCompleted: number;
  onTimeDaysCompleted: number;
  lastCompletedAssignedDate: string | null;
  todayCompleted: boolean;
  pendingCount: number;
  progressPercent: number;
  todayDate?: string;
  timezone?: string;
  journeyDayNumber?: number;
  journeyCompleted?: boolean;
  totalKurals?: number;
}

export interface TodayReadingResponse {
  todayDate: string;
  timezone: string;
  journeyStartDate: string;
  journeyDayNumber: number;
  journeyEnded: boolean;
  journeyCompleted: boolean;
  assignment: {
    id: string;
    dayNumber: number;
    assignedDate: string;
    kural: KuralItem;
    completed: boolean;
    completedAt: string | null;
    completedDate: string | null;
    wasOnTime: boolean | null;
  } | null;
  streak: StreakSummary;
  pendingReadings: PendingReadingItem[];
}

export interface HistoryItem {
  assignmentId: string;
  dayNumber: number;
  kuralNumber: number;
  assignedDate: string;
  completedDate: string | null;
  completedAt: string | null;
  wasOnTime: boolean | null;
  status: 'COMPLETED_ON_TIME' | 'COMPLETED_LATE' | 'PENDING' | 'TODAY_PENDING';
  line1Ta: string | null;
  line2Ta: string | null;
  section: { nameTa: string; nameEn: string };
  chapter: { number: number; nameTa: string; nameEn: string };
}

export interface HistoryResponse {
  month: string;
  todayDate: string;
  timezone: string;
  summary: {
    currentStreak: number;
    longestStreak: number;
    totalCompleted: number;
    dailyAssignmentsCompleted: number;
    pendingCount: number;
    totalAssigned: number;
  };
  calendarDays: Array<{
    date: string;
    kuralNumber: number;
    status: 'COMPLETED_ON_TIME' | 'COMPLETED_LATE' | 'PENDING' | 'TODAY_PENDING';
    completedDate: string | null;
  }>;
  items: HistoryItem[];
}

export interface CircleSummary {
  id: string;
  name: string;
  description: string | null;
  role: 'OWNER' | 'MEMBER';
  startDate: string;
  createdAt: string;
  timezone: string;
  memberCount: number;
  maxMembers: number;
  currentDayNumber: number;
  currentKuralNumber: number;
  journeyEnded: boolean;
  todayProgress: {
    completedCount: number;
    eligibleCount: number;
    myCompleted: boolean;
  };
  streak: {
    currentStreak: number;
    longestStreak: number;
    totalPerfectDays: number;
    lastCompletedAssignedDate: string | null;
  };
  myCompletedTotal: number;
}

export interface CircleDetail {
  id: string;
  name: string;
  description: string | null;
  ownerId: string;
  myRole: 'OWNER' | 'MEMBER';
  startDate: string;
  createdAt: string;
  timezone: string;
  todayDate: string;
  maxMembers: number;
  activeMemberCount: number;
  currentDayNumber: number;
  journeyEnded: boolean;
  journeyCompleted: boolean;
  myTotalCompleted: number;
  currentAssignment: {
    id: string;
    dayNumber: number;
    assignedDate: string;
    kural: KuralItem;
    eligibleForMe: boolean;
    myCompleted: boolean;
    myCompletedAt: string | null;
  } | null;
  todayProgress: {
    completedCount: number;
    eligibleCount: number;
    members: Array<{
      userId: string | null;
      username: string;
      completed: boolean;
      completedAt: string | null;
      isCurrentUser: boolean;
    }>;
  };
  streak: {
    currentStreak: number;
    longestStreak: number;
    totalPerfectDays: number;
    lastCompletedAssignedDate: string | null;
  };
  myPending: PendingReadingItem[];
  aggregatePending: Array<{
    assignmentId: string;
    dayNumber: number;
    kuralNumber: number;
    assignedDate: string;
    pendingMemberCount: number;
    eligibleMemberCount: number;
    chapter: { number: number; nameTa: string; nameEn: string };
  }>;
  members: Array<{
    userId: string;
    username: string;
    role: 'OWNER' | 'MEMBER';
    joinedAt: string;
    isCurrentUser: boolean;
  }>;
}

export interface CircleHistoryItem {
  assignmentId: string;
  dayNumber: number;
  kuralNumber: number;
  assignedDate: string;
  eligibleCount: number;
  completedCount: number;
  onTimeCount: number;
  isPerfectDay: boolean;
  myEligible: boolean;
  myCompleted: boolean;
  myCompletedDate: string | null;
  chapter: { number: number; nameTa: string; nameEn: string };
  section: { nameTa: string; nameEn: string };
}

export interface CircleInvitationSummary {
  id: string;
  codeHint: string;
  expiresAt: string;
  maxUses: number;
  useCount: number;
  revokedAt: string | null;
  isExpired: boolean;
  createdAt: string;
}

export interface ValidationSummary {
  isComplete: boolean;
  isStructurallyValid: boolean;
  checkedAt: string;
  summary: {
    totalSections: number;
    totalChapters: number;
    totalKurals: number;
    kuralsWithCouplet: number;
    kuralsWithBothAuthorisedCommentaries: number;
    kuralsAwaitingImport: number;
    duplicateKuralNumbers: number;
    unauthorizedAuthorsFound: number;
    missingAttributionCount: number;
    errorCount: number;
    warningCount: number;
  };
}

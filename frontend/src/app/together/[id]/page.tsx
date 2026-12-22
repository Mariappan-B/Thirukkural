'use client';


import { useI18n } from '@/i18n';
import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Copy,
  Flame,
  KeyRound,
  Loader2,
  LogOut,
  Trash2,
  UserMinus,
  Users
} from 'lucide-react';
import { ApiError, apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import type { CircleDetail, CircleHistoryItem, CircleInvitationSummary } from '@/lib/types';
import {
  DailyReadingCard,
  ManuscriptError,
  ManuscriptLoading,
  OolaichuvadiPage,
  PalmLeafCard,
  ReadingProgress,
  SignInPrompt,
  VoiceRoom
} from '@/components/oolaichuvadi';

export default function CircleDetailPage() {
  const { t, formatDate, errorKey } = useI18n();
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const circleId = params.id;

  const [circle, setCircle] = useState<CircleDetail | null>(null);
  const [history, setHistory] = useState<CircleHistoryItem[]>([]);
  const [invitations, setInvitations] = useState<CircleInvitationSummary[]>([]);
  const [newlyCreatedCode, setNewlyCreatedCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [inviteUsername, setInviteUsername] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [creatingInvite, setCreatingInvite] = useState(false);

  const loadCircle = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [detailRes, historyRes] = await Promise.all([
        apiFetch<{ circle: CircleDetail }>(`/api/circles/${circleId}`),
        apiFetch<{ items: CircleHistoryItem[] }>(`/api/circles/${circleId}/history`)
      ]);
      setCircle(detailRes.circle);
      setHistory(historyRes.items);

      if (detailRes.circle.myRole === 'OWNER') {
        const invRes = await apiFetch<{ items: CircleInvitationSummary[] }>(`/api/circles/${circleId}/invitations`);
        setInvitations(invRes.items);
      }
    } catch (err) {
      setError(err instanceof ApiError ? errorKey(err.message) : 'Could not load this reading circle.');
    } finally {
      setLoading(false);
    }
  }, [circleId]);

  useEffect(() => {
    if (!authLoading && user) {
      void loadCircle();
    }
  }, [authLoading, user, loadCircle]);

  async function handleComplete(assignmentId: string) {
    setSubmittingId(assignmentId);
    setActionError(null);
    setActionSuccess(null);
    try {
      await apiFetch(`/api/circles/${circleId}/complete`, {
        method: 'POST',
        body: JSON.stringify({ assignmentId })
      });
      await loadCircle();
      setActionSuccess("Your circle reading is recorded.");
    } catch (err) {
      setActionError(err instanceof ApiError ? errorKey(err.message) : 'Could not record completion.');
    } finally {
      setSubmittingId(null);
    }
  }

  async function handleCreateInvite() {
    setCreatingInvite(true);
    setActionError(null);
    try {
      const notifyUsername = inviteUsername.trim();
      const res = await apiFetch<{ invitation: { inviteCode: string } }>(
        `/api/circles/${circleId}/invitations`,
        {
          method: 'POST',
          body: JSON.stringify({
            expiresInHours: 168,
            ...(notifyUsername ? { inviteUsername: notifyUsername } : {})
          })
        }
      );
      setNewlyCreatedCode(res.invitation.inviteCode);
      setInviteUsername('');
      setCopied(false);
      await loadCircle();
    } catch (err) {
      setActionError(err instanceof ApiError ? errorKey(err.message) : 'Could not create invitation.');
    } finally {
      setCreatingInvite(false);
    }
  }

  async function handleRevokeInvite(inviteId: string) {
    setActionError(null);
    try {
      await apiFetch(`/api/circles/${circleId}/invitations/${inviteId}`, { method: 'DELETE' });
      await loadCircle();
    } catch (err) {
      setActionError(err instanceof ApiError ? errorKey(err.message) : 'Could not revoke invitation.');
    }
  }

  async function handleRemoveMember(targetUserId: string, targetName: string) {
    if (!window.confirm(t('Remove {name} from this circle? Past group progress will remain intact.', {name: targetName}))) {
      return;
    }
    setActionError(null);
    try {
      await apiFetch(`/api/circles/${circleId}/members/${targetUserId}`, { method: 'DELETE' });
      await loadCircle();
    } catch (err) {
      setActionError(err instanceof ApiError ? errorKey(err.message) : 'Could not remove member.');
    }
  }

  async function handleLeaveCircle() {
    if (!window.confirm(t('Leave this reading circle? Historical group records will remain preserved.'))) {
      return;
    }
    setActionError(null);
    try {
      await apiFetch(`/api/circles/${circleId}/leave`, { method: 'POST' });
      router.push('/together');
    } catch (err) {
      setActionError(err instanceof ApiError ? errorKey(err.message) : 'Could not leave circle.');
    }
  }

  async function handleDeleteCircle() {
    if (!window.confirm(t('Delete this private reading circle permanently? This cannot be undone.'))) {
      return;
    }
    setActionError(null);
    try {
      await apiFetch(`/api/circles/${circleId}`, { method: 'DELETE' });
      router.push('/together');
    } catch (err) {
      setActionError(err instanceof ApiError ? errorKey(err.message) : 'Could not delete circle.');
    }
  }

  async function handleCopyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <OolaichuvadiPage
      eyebrow={t("Private Reading Circle")}
      title={circle?.name ?? t("Reading Circle")}
      subtitle={
        circle
          ? t('Started {start} · Created {created} · {zone}', {start: formatDate(circle.startDate), created: formatDate(circle.createdAt), zone: circle.timezone})
          : undefined
      }
      maxWidth="wide"
      action={
        <Link
          href="/together"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-manuscript-dark border border-manuscript-border bg-manuscript-card hover:bg-manuscript-surface px-3 py-2 rounded-sm"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          {t("All Circles")}
        </Link>
      }
    >
      {authLoading ? (
        <ManuscriptLoading />
      ) : !user ? (
        <SignInPrompt feature={t("this private reading circle")} />
      ) : loading && !circle ? (
        <ManuscriptLoading label={t("Loading circle manuscript…")} />
      ) : error ? (
        <ManuscriptError message={t(error)} onRetry={() => void loadCircle()} />
      ) : circle ? (
        <div className="space-y-6">
          {actionError ? (
            <div role="alert" className="rounded-sm border border-manuscript-dark bg-manuscript-card px-4 py-3 text-sm text-manuscript-dark">
              {t(actionError)}
            </div>
          ) : null}

          {actionSuccess ? (
            <div role="status" className="rounded-sm border border-manuscript-border bg-manuscript-card px-4 py-3 text-sm text-manuscript-dark flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-manuscript-accent" aria-hidden="true" />
              <span>{t(actionSuccess)}</span>
            </div>
          ) : null}

          {/* Group progress & streak overview */}
          <PalmLeafCard variant="card" className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div>
                <p className="text-[11px] uppercase tracking-[0.08em] text-manuscript-muted">
                  {t("Shared Kural")}
                </p>
                <p className="mt-0.5 font-serif text-xl font-semibold text-manuscript-ink">
                  {t("குறள்")} {circle.currentDayNumber}
                </p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-[0.08em] text-manuscript-muted">
                  {t("Today Completed")}
                </p>
                <p className="mt-0.5 font-serif text-xl font-semibold text-manuscript-ink tabular-nums">
                  {circle.todayProgress.completedCount} / {circle.todayProgress.eligibleCount}
                </p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-[0.08em] text-manuscript-muted">
                  {t("Group Streak")}
                </p>
                <p className="mt-0.5 font-serif text-xl font-semibold text-manuscript-ink inline-flex items-center gap-1.5 tabular-nums">
                  <Flame className="h-4 w-4 text-manuscript-accent" aria-hidden="true" />
                  {circle.streak.currentStreak} {circle.streak.currentStreak === 1 ? t("day") : t("days")}
                </p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-[0.08em] text-manuscript-muted">
                  {t("Best Group Streak")}
                </p>
                <p className="mt-0.5 font-serif text-xl font-semibold text-manuscript-ink tabular-nums">
                  {circle.streak.longestStreak} {circle.streak.longestStreak === 1 ? t("day") : t("days")}
                </p>
              </div>
            </div>

            <ReadingProgress
              completed={circle.todayProgress.completedCount}
              total={Math.max(1, circle.todayProgress.eligibleCount)}
              label={t("{done} / {total} members completed today's Kural", {done: circle.todayProgress.completedCount, total: circle.todayProgress.eligibleCount})}
            />
          </PalmLeafCard>

          {/* Shared Kural of the Day */}
          {circle.journeyCompleted ? (
            <PalmLeafCard variant="surface" withBindingHoles className="text-center py-10 space-y-2">
              <h2 className="font-serif text-2xl font-semibold text-manuscript-ink">
                {t("Circle Journey Complete · 1,330 Kurals Read Together")}
              </h2>
              <p className="text-sm text-manuscript-muted">
                {t("Every eligible member has completed the shared journey from Kural 1 through Kural 1330.")}
              </p>
            </PalmLeafCard>
          ) : circle.currentAssignment ? (
            <DailyReadingCard
              dayNumber={circle.currentAssignment.dayNumber}
              assignedDate={circle.currentAssignment.assignedDate}
              kural={circle.currentAssignment.kural}
              completed={circle.currentAssignment.myCompleted}
              completedAt={circle.currentAssignment.myCompletedAt}
              submitting={submittingId === circle.currentAssignment.id}
              onMarkAsRead={() => void handleComplete(circle.currentAssignment!.id)}
              badgeText={t('Circle Day {day} · Shared Reading', {day: circle.currentAssignment.dayNumber})}
              actionLabel={t("Mark Circle Reading as Read")}
            />
          ) : null}

          {/* Private circle live voice room (active members only) */}
          <VoiceRoom circleId={circle.id} />

          {/* Two column layout: Members + Pending */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <PalmLeafCard variant="card" className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-lg font-semibold text-manuscript-ink inline-flex items-center gap-2">
                  <Users className="h-4 w-4 text-manuscript-accent" aria-hidden="true" />
                  {t("Members (")}{circle.activeMemberCount} / {circle.maxMembers})
                </h2>
              </div>

              <ul className="divide-y divide-manuscript-border/60 border-t border-manuscript-border/60">
                {circle.todayProgress.members.map((m) => {
                  const memberRecord = circle.members.find((cm) => cm.userId === m.userId);
                  return (
                    <li key={m.userId ?? m.username} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-manuscript-ink truncate">
                          {m.username}
                          {m.isCurrentUser ? (
                            <span className="ml-1.5 text-[11px] text-manuscript-muted">{t("(you)")}</span>
                          ) : null}
                          {memberRecord?.role === 'OWNER' ? (
                            <span className="ml-1.5 text-[10px] uppercase tracking-wider text-manuscript-accent border border-manuscript-border px-1.5 py-0.5 rounded-sm">
                              {t("Owner")}
                            </span>
                          ) : null}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-sm border ${
                            m.completed
                              ? 'border-manuscript-dark bg-manuscript-accent text-manuscript-surface'
                              : 'border-manuscript-border bg-manuscript-surface text-manuscript-muted'
                          }`}
                        >
                          {m.completed ? (
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          ) : (
                            <Clock className="h-3 w-3" aria-hidden="true" />
                          )}
                          {m.completed ? t("Completed") : t("Pending")}
                        </span>
                        {circle.myRole === 'OWNER' && !m.isCurrentUser && m.userId ? (
                          <button
                            type="button"
                            onClick={() => void handleRemoveMember(m.userId!, m.username)}
                            aria-label={t('Remove {name}', {name: m.username})}
                            className="p-1 rounded-sm text-manuscript-muted hover:text-manuscript-dark cursor-pointer"
                          >
                            <UserMinus className="h-4 w-4" aria-hidden="true" />
                          </button>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </PalmLeafCard>

            <PalmLeafCard variant="card" className="space-y-4">
              <h2 className="font-serif text-lg font-semibold text-manuscript-ink">
                {t("Shared Pending Readings")}
              </h2>

              {circle.myPending.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-xs font-medium uppercase tracking-[0.06em] text-manuscript-accent">
                    {t("Your Pending Readings")}
                  </p>
                  <ul className="divide-y divide-manuscript-border/60 border border-manuscript-border/70 rounded-sm bg-manuscript-surface/70 px-3">
                    {circle.myPending.map((item) => (
                      <li key={item.assignmentId} className="py-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-serif text-sm font-semibold text-manuscript-ink">
                            {t("குறள்")} {item.kuralNumber} · {item.chapter.nameTa}
                          </p>
                          <p className="text-[11px] text-manuscript-muted">
                            {t("Assigned")} {formatDate(item.assignedDate)}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={submittingId === item.assignmentId}
                          onClick={() => void handleComplete(item.assignmentId)}
                          className="shrink-0 text-xs font-medium rounded-sm border border-manuscript-dark bg-manuscript-accent text-manuscript-surface px-3 py-1.5 hover:bg-manuscript-dark cursor-pointer disabled:opacity-60"
                        >
                          {submittingId === item.assignmentId ? t('Saving…') : t('Mark Read')}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="text-sm text-manuscript-muted">
                  {t("You have no pending missed readings in this circle.")}
                </p>
              )}

              {circle.aggregatePending.length > 0 ? (
                <div className="space-y-2 pt-2 border-t border-manuscript-border/60">
                  <p className="text-xs font-medium uppercase tracking-[0.06em] text-manuscript-muted">
                    {t("Gentle Group Summary")}
                  </p>
                  <ul className="space-y-1.5 text-xs text-manuscript-muted">
                    {circle.aggregatePending.slice(0, 8).map((agg) => (
                      <li key={agg.assignmentId} className="flex items-center justify-between gap-2">
                        <span className="text-manuscript-ink">
                          {t("Kural")} {agg.kuralNumber} ({formatDate(agg.assignedDate)})
                        </span>
                        <span>
                          {agg.pendingMemberCount}{' '}
                          {agg.pendingMemberCount === 1 ? t("member") : t("members")} {t("pending")}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </PalmLeafCard>
          </div>

          {/* Owner Invitation Management */}
          {circle.myRole === 'OWNER' ? (
            <PalmLeafCard variant="surface" className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-serif text-lg font-semibold text-manuscript-ink inline-flex items-center gap-2">
                    <KeyRound className="h-4 w-4 text-manuscript-accent" aria-hidden="true" />
                    {t("Private Invitations")}
                  </h2>
                  <p className="text-xs text-manuscript-muted mt-0.5">
                    {t("Invitation codes are stored securely as hashes and shown only once when created.")}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={creatingInvite}
                  onClick={() => void handleCreateInvite()}
                  className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-sm bg-manuscript-accent hover:bg-manuscript-dark text-manuscript-surface border border-manuscript-dark px-4 py-2 text-xs font-medium cursor-pointer disabled:opacity-60"
                >
                  {creatingInvite ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
                  {t("Generate Invite Code")}
                </button>
              </div>

              <label className="flex flex-col gap-1 text-xs font-medium text-manuscript-ink sm:max-w-sm">
                {t("Notify a reader (optional)")}
                <input
                  type="text"
                  value={inviteUsername}
                  onChange={(event) => setInviteUsername(event.target.value)}
                  maxLength={32}
                  autoComplete="off"
                  placeholder={t("Username")}
                  className="rounded-sm border border-manuscript-border bg-manuscript-surface px-3 py-2 text-sm text-manuscript-ink"
                />
                <span className="font-normal text-[11px] text-manuscript-muted leading-relaxed">
                  {t("If this username belongs to a registered reader, they will receive an invitation notification in their notification centre. The invite code is never included.")}
                </span>
              </label>

              {newlyCreatedCode ? (
                <div className="rounded-sm border border-manuscript-accent bg-manuscript-bg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.08em] text-manuscript-accent">
                      {t("New Invitation Code (copy now — shown once)")}
                    </p>
                    <p className="mt-1 font-mono text-lg font-semibold tracking-wider text-manuscript-dark">
                      {newlyCreatedCode}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyCode(newlyCreatedCode)}
                    className="inline-flex items-center gap-1.5 rounded-sm border border-manuscript-border bg-manuscript-surface px-3 py-2 text-xs font-medium text-manuscript-ink cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    {copied ? t("Copied") : t("Copy Code")}
                  </button>
                </div>
              ) : null}

              {invitations.length > 0 ? (
                <ul className="divide-y divide-manuscript-border/60 border-t border-manuscript-border/60 text-xs">
                  {invitations.map((inv) => (
                    <li key={inv.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-manuscript-ink">{inv.codeHint}</span>
                      <span className="text-manuscript-muted">
                        {t("Uses:")} {inv.useCount}/{inv.maxUses} {t("· Expires")} {formatDate(inv.expiresAt)}
                      </span>
                      {inv.revokedAt ? (
                        <span className="text-manuscript-muted">{t("Revoked")}</span>
                      ) : inv.isExpired ? (
                        <span className="text-manuscript-muted">{t("Expired")}</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleRevokeInvite(inv.id)}
                          className="text-manuscript-dark underline underline-offset-4 cursor-pointer"
                        >
                          {t("Revoke")}
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              ) : null}
            </PalmLeafCard>
          ) : null}

          {/* Circle Reading History */}
          <PalmLeafCard variant="card" className="space-y-4">
            <h2 className="font-serif text-lg font-semibold text-manuscript-ink">
              {t("Circle Reading History")}
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-manuscript-border text-manuscript-muted uppercase tracking-[0.06em]">
                    <th className="py-2 pr-3">{t("Date")}</th>
                    <th className="py-2 pr-3">{t("Kural")}</th>
                    <th className="py-2 pr-3">{t("Group")}</th>
                    <th className="py-2 pr-3">{t("Your Status")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-manuscript-border/50">
                  {history.slice(0, 30).map((row) => (
                    <tr key={row.assignmentId}>
                      <td className="py-2.5 pr-3 whitespace-nowrap text-manuscript-muted">
                        {formatDate(row.assignedDate)}
                      </td>
                      <td className="py-2.5 pr-3 font-serif text-sm text-manuscript-ink">
                        <Link href={`/library/${row.kuralNumber}`} className="hover:text-manuscript-accent">
                          {t("குறள்")} {row.kuralNumber} · {row.chapter.nameTa}
                        </Link>
                      </td>
                      <td className="py-2.5 pr-3 tabular-nums text-manuscript-ink">
                        {row.completedCount} / {row.eligibleCount}
                        {row.isPerfectDay ? (
                          <span className="ml-1.5 text-[10px] text-manuscript-accent">{t("· All on time")}</span>
                        ) : null}
                      </td>
                      <td className="py-2.5 pr-3 text-manuscript-muted">
                        {!row.myEligible
                          ? t('Joined later')
                          : row.myCompleted
                            ? t('Read {date}', {date: formatDate(row.myCompletedDate)})
                            : t("Pending")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </PalmLeafCard>

          {/* Circle Management Actions */}
          <div className="flex justify-end">
            {circle.myRole === 'OWNER' ? (
              <button
                type="button"
                onClick={() => void handleDeleteCircle()}
                className="inline-flex items-center gap-1.5 rounded-sm border border-manuscript-dark/60 bg-manuscript-card hover:bg-manuscript-dark hover:text-manuscript-surface px-4 py-2 text-xs font-medium text-manuscript-dark cursor-pointer transition-colors"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                {t("Delete Reading Circle")}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleLeaveCircle()}
                className="inline-flex items-center gap-1.5 rounded-sm border border-manuscript-border bg-manuscript-card hover:bg-manuscript-surface px-4 py-2 text-xs font-medium text-manuscript-dark cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                {t("Leave Circle")}
              </button>
            )}
          </div>
        </div>
      ) : null}
    </OolaichuvadiPage>
  );
}

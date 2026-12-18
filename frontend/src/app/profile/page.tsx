'use client';


import { useI18n } from '@/i18n';
import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Loader2, LogOut, Trash2 } from 'lucide-react';
import { ApiError, apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import {
  ManuscriptDivider,
  ManuscriptLoading,
  OolaichuvadiPage,
  PalmLeafCard,
  ReadingProgress,
  SignInPrompt
} from '@/components/oolaichuvadi';

export default function ProfilePage() {
  const { t, formatDate, errorKey } = useI18n();
  const router = useRouter();
  const { user, stats, loading, logout, setSessionUser } = useAuth();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [pwMessage, setPwMessage] = useState<string | null>(null);
  const [pwError, setPwError] = useState<string | null>(null);

  const [deletePassword, setDeletePassword] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwError(null);
    setPwMessage(null);
    setPwSaving(true);
    try {
      await apiFetch('/api/auth/password', {
        method: 'PATCH',
        body: JSON.stringify({ currentPassword, newPassword })
      });
      setCurrentPassword('');
      setNewPassword('');
      setPwMessage("Password updated. Other active sessions have been signed out.");
    } catch (err) {
      setPwError(err instanceof ApiError ? errorKey(err.message) : 'Could not update password.');
    } finally {
      setPwSaving(false);
    }
  }

  async function handleLogout() {
    await logout();
    router.push('/');
  }

  async function handleDeleteAccount(e: React.FormEvent) {
    e.preventDefault();
    if (!window.confirm(t('Permanently delete your account and reading history? This cannot be undone.'))) {
      return;
    }
    setDeleteError(null);
    setDeleting(true);
    try {
      await apiFetch('/api/auth/account', {
        method: 'DELETE',
        body: JSON.stringify({ currentPassword: deletePassword })
      });
      setSessionUser(null);
      router.push('/');
    } catch (err) {
      setDeleteError(err instanceof ApiError ? errorKey(err.message) : 'Could not delete account.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <OolaichuvadiPage
      eyebrow={t("Account Settings")}
      title={t("சுயவிவரம் · Profile")}
      subtitle={t("Private reader settings — no public profile, followers, or social feed.")}
      maxWidth="reading"
    >
      {loading ? (
        <ManuscriptLoading />
      ) : !user ? (
        <SignInPrompt feature={t("your profile settings")} />
      ) : (
        <div className="space-y-6">
          {/* Reader summary */}
          <PalmLeafCard variant="surface" withBindingHoles className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs uppercase tracking-[0.1em] text-manuscript-accent">{t("Username")}</p>
                <h2 className="font-serif text-2xl font-semibold text-manuscript-ink mt-0.5">
                  {user.username}
                </h2>
                <p className="text-xs text-manuscript-muted mt-1">
                  {t("Member since")} {formatDate(user.createdAt)} {t("· Timezone:")} {user.timezone}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="inline-flex items-center gap-1.5 rounded-sm border border-manuscript-border bg-manuscript-card hover:bg-manuscript-bg px-4 py-2 text-xs font-medium text-manuscript-ink cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                {t("Sign Out")}
              </button>
            </div>

            {stats ? (
              <>
                <ManuscriptDivider />
                <div className="grid grid-cols-3 gap-4 text-center">
                  <div>
                    <p className="font-serif text-2xl font-semibold text-manuscript-ink tabular-nums">
                      {stats.totalCompleted}
                    </p>
                    <p className="text-xs text-manuscript-muted">{t("Completed")}</p>
                  </div>
                  <div>
                    <p className="font-serif text-2xl font-semibold text-manuscript-ink tabular-nums">
                      {stats.currentStreak}
                    </p>
                    <p className="text-xs text-manuscript-muted">{t("Current Streak")}</p>
                  </div>
                  <div>
                    <p className="font-serif text-2xl font-semibold text-manuscript-ink tabular-nums">
                      {stats.longestStreak}
                    </p>
                    <p className="text-xs text-manuscript-muted">{t("Longest Streak")}</p>
                  </div>
                </div>
                <ReadingProgress
                  completed={stats.totalCompleted}
                  total={1330}
                  label={t("Reading Progress")}
                />
              </>
            ) : null}
          </PalmLeafCard>

          {/* Change password */}
          <PalmLeafCard variant="card" className="space-y-4">
            <h2 className="font-serif text-lg font-semibold text-manuscript-ink">
              {t("Change Password")}
            </h2>
            <form onSubmit={handleChangePassword} className="space-y-3 max-w-md">
              <div>
                <label htmlFor="cur-pw" className="block text-xs font-medium text-manuscript-muted mb-1">
                  {t("Current Password")}
                </label>
                <input
                  id="cur-pw"
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full rounded-sm border border-manuscript-border bg-manuscript-bg px-3 py-2 text-sm text-manuscript-ink"
                />
              </div>
              <div>
                <label htmlFor="new-pw" className="block text-xs font-medium text-manuscript-muted mb-1">
                  {t("New Password (min 8 characters)")}
                </label>
                <input
                  id="new-pw"
                  type="password"
                  required
                  minLength={8}
                  maxLength={128}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-sm border border-manuscript-border bg-manuscript-bg px-3 py-2 text-sm text-manuscript-ink"
                />
              </div>
              {pwError ? (
                <p role="alert" className="text-xs text-manuscript-dark">{t(pwError)}</p>
              ) : null}
              {pwMessage ? (
                <p role="status" className="text-xs text-manuscript-dark inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-manuscript-accent" aria-hidden="true" />
                  {t(pwMessage)}
                </p>
              ) : null}
              <button
                type="submit"
                disabled={pwSaving}
                className="inline-flex items-center gap-2 rounded-sm bg-manuscript-accent hover:bg-manuscript-dark text-manuscript-surface border border-manuscript-dark px-4 py-2 text-sm font-medium cursor-pointer disabled:opacity-60"
              >
                {pwSaving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
                {t("Update Password")}
              </button>
            </form>
          </PalmLeafCard>

          {/* Delete account */}
          <PalmLeafCard variant="card" className="space-y-4">
            <h2 className="font-serif text-lg font-semibold text-manuscript-dark">
              {t("Delete Account")}
            </h2>
            <p className="text-xs text-manuscript-muted leading-relaxed">
              {t("Deleting your account permanently removes your login credentials, personal reading history, and any reading circles you own. Historical progress counts for other members in circles you joined remain preserved.")}
            </p>
            <form onSubmit={handleDeleteAccount} className="space-y-3 max-w-md">
              <div>
                <label htmlFor="del-pw" className="block text-xs font-medium text-manuscript-muted mb-1">
                  {t("Confirm with your password")}
                </label>
                <input
                  id="del-pw"
                  type="password"
                  required
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  className="w-full rounded-sm border border-manuscript-border bg-manuscript-bg px-3 py-2 text-sm text-manuscript-ink"
                />
              </div>
              {deleteError ? (
                <p role="alert" className="text-xs text-manuscript-dark">{t(deleteError)}</p>
              ) : null}
              <button
                type="submit"
                disabled={deleting}
                className="inline-flex items-center gap-2 rounded-sm border border-manuscript-dark bg-manuscript-bg hover:bg-manuscript-dark hover:text-manuscript-surface text-manuscript-dark px-4 py-2 text-xs font-medium cursor-pointer disabled:opacity-60 transition-colors"
              >
                {deleting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {t("Delete Account Permanently")}
              </button>
            </form>
          </PalmLeafCard>
        </div>
      )}
    </OolaichuvadiPage>
  );
}

'use client';


import { useI18n } from '@/i18n';
import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { KeyRound, Loader2, Plus } from 'lucide-react';
import { ApiError, apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import type { CircleSummary } from '@/lib/types';
import {
  ManuscriptEmpty,
  ManuscriptError,
  ManuscriptLoading,
  OolaichuvadiPage,
  PalmLeafCard,
  ReadingCircleCard,
  SignInPrompt
} from '@/components/oolaichuvadi';

export default function TogetherPage() {
  const { t, errorKey } = useI18n();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [circles, setCircles] = useState<CircleSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [newName, setNewName] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const [inviteCode, setInviteCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  const loadCircles = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ items: CircleSummary[] }>('/api/circles');
      setCircles(res.items);
    } catch (err) {
      setError(err instanceof ApiError ? errorKey(err.message) : 'Unable to load reading circles.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authLoading && user) {
      void loadCircles();
    }
  }, [authLoading, user, loadCircles]);

  async function handleCreateCircle(e: React.FormEvent) {
    e.preventDefault();
    setCreateError(null);
    setCreating(true);
    try {
      const res = await apiFetch<{ circle: { id: string } }>('/api/circles', {
        method: 'POST',
        body: JSON.stringify({
          name: newName.trim(),
          description: newDescription.trim() || undefined,
          timezone: user?.timezone || 'Asia/Kolkata'
        })
      });
      setNewName('');
      setNewDescription('');
      router.push(`/together/${res.circle.id}`);
    } catch (err) {
      setCreateError(err instanceof ApiError ? errorKey(err.message) : 'Could not create reading circle.');
    } finally {
      setCreating(false);
    }
  }

  async function handleJoinCircle(e: React.FormEvent) {
    e.preventDefault();
    setJoinError(null);
    setJoining(true);
    try {
      const res = await apiFetch<{ circle: { id: string } }>('/api/circles/join', {
        method: 'POST',
        body: JSON.stringify({ inviteCode: inviteCode.trim() })
      });
      setInviteCode('');
      router.push(`/together/${res.circle.id}`);
    } catch (err) {
      setJoinError(err instanceof ApiError ? errorKey(err.message) : 'Could not join reading circle.');
    } finally {
      setJoining(false);
    }
  }

  return (
    <OolaichuvadiPage
      eyebrow={t("Private Reading Circles")}
      title={t("சேர்ந்து படிப்போம் · Together")}
      subtitle={t("Share a calm daily Thirukkural journey with up to 10 family members or close friends. Every circle starts at Kural 1 with its own shared progress.")}
      maxWidth="wide"
    >
      {authLoading ? (
        <ManuscriptLoading />
      ) : !user ? (
        <SignInPrompt feature={t("private reading circles")} />
      ) : (
        <div className="space-y-8">
          {/* Create & Join side-by-side panels */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <PalmLeafCard variant="surface" className="space-y-4">
              <div className="flex items-center gap-2">
                <Plus className="h-4 w-4 text-manuscript-accent" aria-hidden="true" />
                <h2 className="font-serif text-lg font-semibold text-manuscript-ink">
                  {t("Start a Reading Circle")}
                </h2>
              </div>
              <form onSubmit={handleCreateCircle} className="space-y-3">
                <div>
                  <label htmlFor="circle-name" className="block text-xs font-medium text-manuscript-muted mb-1">
                    {t("Circle Name")}
                  </label>
                  <input
                    id="circle-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={60}
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder={t("e.g. Amma & Family Morning Kural")}
                    className="w-full rounded-sm border border-manuscript-border bg-manuscript-bg px-3 py-2 text-sm text-manuscript-ink placeholder:text-manuscript-muted/70"
                  />
                </div>
                <div>
                  <label htmlFor="circle-desc" className="block text-xs font-medium text-manuscript-muted mb-1">
                    {t("Short Note (optional)")}
                  </label>
                  <input
                    id="circle-desc"
                    type="text"
                    maxLength={240}
                    value={newDescription}
                    onChange={(e) => setNewDescription(e.target.value)}
                    placeholder={t("One Kural together every morning")}
                    className="w-full rounded-sm border border-manuscript-border bg-manuscript-bg px-3 py-2 text-sm text-manuscript-ink placeholder:text-manuscript-muted/70"
                  />
                </div>
                {createError ? (
                  <p role="alert" className="text-xs text-manuscript-dark">{t(createError)}</p>
                ) : null}
                <button
                  type="submit"
                  disabled={creating}
                  className="inline-flex items-center gap-2 rounded-sm bg-manuscript-accent hover:bg-manuscript-dark text-manuscript-surface border border-manuscript-dark px-4 py-2 text-sm font-medium cursor-pointer disabled:opacity-60"
                >
                  {creating ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
                  {t("Create Private Circle")}
                </button>
              </form>
            </PalmLeafCard>

            <PalmLeafCard variant="surface" className="space-y-4">
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-manuscript-accent" aria-hidden="true" />
                <h2 className="font-serif text-lg font-semibold text-manuscript-ink">
                  {t("Join with an Invitation Code")}
                </h2>
              </div>
              <form onSubmit={handleJoinCircle} className="space-y-3">
                <div>
                  <label htmlFor="invite-code" className="block text-xs font-medium text-manuscript-muted mb-1">
                    {t("Private Invitation Code")}
                  </label>
                  <input
                    id="invite-code"
                    type="text"
                    required
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value)}
                    placeholder="XXXX-XXXX-XXXX-XXXX"
                    className="w-full rounded-sm border border-manuscript-border bg-manuscript-bg px-3 py-2 text-sm font-mono uppercase tracking-wider text-manuscript-ink placeholder:text-manuscript-muted/65"
                  />
                </div>
                <p className="text-xs text-manuscript-muted leading-relaxed">
                  {t("New members immediately join the circle's current Kural so everyone reads the same couplet together.")}
                </p>
                {joinError ? (
                  <p role="alert" className="text-xs text-manuscript-dark">{t(joinError)}</p>
                ) : null}
                <button
                  type="submit"
                  disabled={joining}
                  className="inline-flex items-center gap-2 rounded-sm border border-manuscript-dark bg-manuscript-card hover:bg-manuscript-accent hover:text-manuscript-surface text-manuscript-ink px-4 py-2 text-sm font-medium cursor-pointer disabled:opacity-60"
                >
                  {joining ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
                  {t("Join Circle")}
                </button>
              </form>
            </PalmLeafCard>
          </div>

          {/* Circles List */}
          <div className="space-y-4">
            <h2 className="font-serif text-xl font-semibold text-manuscript-ink">
              {t("Your Private Circles")}
            </h2>

            {loading ? <ManuscriptLoading label={t("Loading your reading circles…")} /> : null}
            {error ? <ManuscriptError message={t(error)} onRetry={() => void loadCircles()} /> : null}

            {!loading && !error && circles.length === 0 ? (
              <ManuscriptEmpty
                title={t("No reading circles yet")}
                description={t("Create a private circle above and share an invitation code with family or loved ones to read one Kural together every day.")}
              />
            ) : null}

            {!loading && !error && circles.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {circles.map((circle) => (
                  <ReadingCircleCard key={circle.id} circle={circle} />
                ))}
              </div>
            ) : null}
          </div>
        </div>
      )}
    </OolaichuvadiPage>
  );
}

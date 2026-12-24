'use client';


import { useI18n } from '@/i18n';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { KeyRound, Loader2, Plus } from 'lucide-react';
import { ApiError, apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useCircleRealtime } from '@/lib/circle-realtime';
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
  const userId = user?.id ?? null;
  const requestSeq = useRef(0);
  const contextGeneration = useRef(0);
  const userIdRef = useRef<string | null>(userId);
  userIdRef.current = userId;
  const hasLoadedCircles = useRef(false);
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

  const loadCircles = useCallback(async (options: { background?: boolean } = {}) => {
    const seq = ++requestSeq.current;
    // Silent background refreshes keep the current cards visible and preserve form inputs.
    const silent = Boolean(options.background) && hasLoadedCircles.current;
    if (!silent) {
      setLoading(true);
      setError(null);
    }
    try {
      const res = await apiFetch<{ items: CircleSummary[] }>('/api/circles');
      if (seq !== requestSeq.current) return;
      hasLoadedCircles.current = true;
      setCircles(res.items);
      setError(null);
    } catch (err) {
      if (seq !== requestSeq.current) return;
      // A transient failed refresh must not replace healthy data with an error state.
      // An expired session is still surfaced so the user can sign in again.
      if (!silent || (err instanceof ApiError && err.status === 401)) {
        setError(err instanceof ApiError ? errorKey(err.message) : 'Unable to load reading circles.');
      }
    } finally {
      if (seq === requestSeq.current) setLoading(false);
    }
  }, [errorKey]);

  useEffect(() => {
    // Clear any state from a previous signed-in account before loading this one's circles.
    requestSeq.current += 1;
    contextGeneration.current += 1;
    hasLoadedCircles.current = false;
    setCircles([]);
    setError(null);
    setNewName('');
    setNewDescription('');
    setInviteCode('');
    setCreateError(null);
    setJoinError(null);
    setCreating(false);
    setJoining(false);
    if (authLoading || !userId) {
      setLoading(false);
      return;
    }
    void loadCircles();
  }, [authLoading, userId, loadCircles]);

  useCircleRealtime({
    userId: authLoading ? null : userId,
    onSync: () => loadCircles({ background: true })
  });

  type MutationContext = { generation: number; userId: string | null };
  function captureMutationContext(): MutationContext {
    return { generation: contextGeneration.current, userId: userIdRef.current };
  }
  function isMutationContextCurrent(context: MutationContext): boolean {
    return (
      context.generation === contextGeneration.current &&
      context.userId === userIdRef.current
    );
  }

  async function handleCreateCircle(e: React.FormEvent) {
    e.preventDefault();
    const context = captureMutationContext();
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
      if (!isMutationContextCurrent(context)) return;
      setNewName('');
      setNewDescription('');
      router.push(`/together/${res.circle.id}`);
    } catch (err) {
      if (!isMutationContextCurrent(context)) return;
      setCreateError(err instanceof ApiError ? errorKey(err.message) : 'Could not create reading circle.');
    } finally {
      if (isMutationContextCurrent(context)) setCreating(false);
    }
  }

  async function handleJoinCircle(e: React.FormEvent) {
    e.preventDefault();
    const context = captureMutationContext();
    setJoinError(null);
    setJoining(true);
    try {
      const res = await apiFetch<{ circle: { id: string } }>('/api/circles/join', {
        method: 'POST',
        body: JSON.stringify({ inviteCode: inviteCode.trim() })
      });
      if (!isMutationContextCurrent(context)) return;
      setInviteCode('');
      router.push(`/together/${res.circle.id}`);
    } catch (err) {
      if (!isMutationContextCurrent(context)) return;
      setJoinError(err instanceof ApiError ? errorKey(err.message) : 'Could not join reading circle.');
    } finally {
      if (isMutationContextCurrent(context)) setJoining(false);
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
                  <label htmlFor="circle-name" className="field-label">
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
                    className="field-input"
                  />
                </div>
                <div>
                  <label htmlFor="circle-desc" className="field-label">
                    {t("Short Note (optional)")}
                  </label>
                  <input
                    id="circle-desc"
                    type="text"
                    maxLength={240}
                    value={newDescription}
                    onChange={(e) => setNewDescription(e.target.value)}
                    placeholder={t("One Kural together every morning")}
                    className="field-input"
                  />
                </div>
                {createError ? (
                  <p role="alert" className="text-xs text-manuscript-dark">{t(createError)}</p>
                ) : null}
                <button type="submit" disabled={creating} className="btn btn-primary">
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
                  <label htmlFor="invite-code" className="field-label">
                    {t("Private Invitation Code")}
                  </label>
                  <input
                    id="invite-code"
                    type="text"
                    required
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value)}
                    placeholder="XXXX-XXXX-XXXX-XXXX"
                    className="field-input font-mono uppercase tracking-wider placeholder:text-manuscript-muted/65"
                  />
                </div>
                <p className="text-xs text-manuscript-muted leading-relaxed">
                  {t("New members immediately join the circle's current Kural so everyone reads the same couplet together.")}
                </p>
                {joinError ? (
                  <p role="alert" className="text-xs text-manuscript-dark">{t(joinError)}</p>
                ) : null}
                <button type="submit" disabled={joining} className="btn btn-secondary">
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

'use client';

import { useI18n } from '@/i18n';
import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BookOpen, ChevronRight, Info, Search } from 'lucide-react';
import { ApiError, apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import type { ChapterItem, SectionItem, ValidationSummary } from '@/lib/types';
import {
  ManuscriptError,
  ManuscriptLoading,
  OolaichuvadiPage,
  PalmLeafCard,
  SignInPrompt
} from '@/components/oolaichuvadi';

export default function LibraryPage() {
  const { t, errorKey } = useI18n();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [sections, setSections] = useState<SectionItem[]>([]);
  const [chapters, setChapters] = useState<ChapterItem[]>([]);
  const [validation, setValidation] = useState<ValidationSummary | null>(null);
  const [selectedSectionId, setSelectedSectionId] = useState<number | null>(null);
  const [searchInput, setSearchInput] = useState('');
  const [searchError, setSearchError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadLibrary = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [secRes, chapRes, valRes] = await Promise.all([
        apiFetch<{ items: SectionItem[] }>('/api/sections'),
        apiFetch<{ items: ChapterItem[] }>('/api/chapters'),
        apiFetch<ValidationSummary>('/api/kurals/validation')
      ]);
      setSections(secRes.items);
      setChapters(chapRes.items);
      setValidation(valRes);
    } catch (err) {
      setError(err instanceof ApiError ? errorKey(err.message) : 'Unable to load the Thirukkural library.');
    } finally {
      setLoading(false);
    }
  }, [errorKey]);

  useEffect(() => {
    if (!authLoading && user) {
      void loadLibrary();
    }
  }, [authLoading, user, loadLibrary]);

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    setSearchError(null);
    const trimmed = searchInput.trim();
    if (!trimmed) return;
    if (/^\d+$/.test(trimmed)) {
      const num = Number(trimmed);
      if (num < 1 || num > 1330) {
        setSearchError('Please enter a Kural number between 1 and 1330.');
        return;
      }
      router.push(`/library/${num}`);
    } else {
      setSearchError('Enter a Kural number (1–1330) to open that couplet directly, or filter chapters below.');
    }
  }

  const visibleChapters = chapters.filter((ch) => {
    if (selectedSectionId && ch.sectionId !== selectedSectionId) return false;
    const q = searchInput.trim().toLowerCase();
    if (q && !/^\d+$/.test(q)) {
      return ch.nameTa.toLowerCase().includes(q) || ch.nameEn.toLowerCase().includes(q);
    }
    return true;
  });

  const activeSection = sections.find((s) => s.id === selectedSectionId);

  return (
    <OolaichuvadiPage
      eyebrow={t('Manuscript Index · 133 அதிகாரங்கள்')}
      title={t('திருக்குறள் நூலகம்')}
      subtitle={t('Browse all 1,330 Kurals across three sections. Browsing the library never automatically marks a Kural as completed.')}
      maxWidth="wide"
    >
      {authLoading ? (
        <ManuscriptLoading />
      ) : !user ? (
        <SignInPrompt feature={t('Library')} />
      ) : loading ? (
        <ManuscriptLoading label={t('Loading manuscript index…')} />
      ) : error ? (
        <ManuscriptError message={t(error)} onRetry={() => void loadLibrary()} />
      ) : null}

      {!authLoading && user && !loading && !error ? (
        <div className="space-y-8">
          {/* Content validation status notice when commentaries await authorised import */}
          {validation && !validation.isComplete ? (
            <div className="flex items-start gap-3 rounded-sm border border-manuscript-border/70 bg-manuscript-surface/45 px-4 py-3">
              <Info className="h-4 w-4 text-manuscript-accent shrink-0 mt-0.5" aria-hidden="true" />
              <div className="text-xs text-manuscript-muted leading-relaxed">
                <p className="font-medium text-manuscript-ink">
                  {t('Content Library Status:')}{' '}
                  <span className="tabular-nums">{validation.summary.totalKurals}</span>
                </p>
                <p className="mt-0.5">{t('All 1,330 Kurals are indexed.')}</p>
              </div>
            </div>
          ) : null}

          {/* Search */}
          <section aria-label={t('Search by Kural number or chapter name')} className="mx-auto max-w-3xl space-y-2">
            <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search
                  className="h-4 w-4 text-manuscript-muted absolute left-3.5 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => {
                    setSearchInput(e.target.value);
                    setSearchError(null);
                  }}
                  placeholder={t('Search by Kural number (1–1330) or chapter name…')}
                  aria-label={t('Search by Kural number or chapter name')}
                  className="field-input field-input--with-icon h-full text-sm"
                />
              </div>
              <button type="submit" className="btn btn-primary shrink-0">
                {t('Open Kural')}
              </button>
            </form>
            {searchError ? (
              <p role="alert" className="text-xs text-manuscript-dark px-1">{t(searchError)}</p>
            ) : null}
          </section>

          {/* Three section filters */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {sections.map((sec, index) => {
              const active = selectedSectionId === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedSectionId(active ? null : sec.id)}
                  className={`text-left rounded-sm border p-4 sm:p-5 transition-colors cursor-pointer ${
                    active
                      ? 'border-manuscript-dark bg-manuscript-accent text-manuscript-surface'
                      : 'border-manuscript-border/70 bg-manuscript-surface/55 text-manuscript-ink hover:border-manuscript-accent/70 hover:bg-manuscript-surface'
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <span
                      className={`manuscript-index-number ${
                        active ? 'text-manuscript-surface/70' : ''
                      }`}
                    >
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <span
                      className={`text-[10px] uppercase tracking-[0.14em] ${
                        active ? 'text-manuscript-surface/75' : 'text-manuscript-muted'
                      }`}
                    >
                      {sec.nameEn}
                    </span>
                  </div>
                  <p className="mt-2.5 font-serif text-2xl font-semibold leading-tight">{sec.nameTa}</p>
                  <p className={`mt-1 text-xs ${active ? 'text-manuscript-surface/85' : 'text-manuscript-muted'}`}>
                    {sec.chapterCount} {t('chapters ·')} {sec.kuralCount} {t('Kurals')}
                  </p>
                  <p
                    className={`mt-3 text-[11px] tabular-nums ${
                      active ? 'text-manuscript-surface/75' : 'text-manuscript-accent'
                    }`}
                  >
                    {t('Kurals')} {sec.startKural}–{sec.endKural}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Chapters */}
          <section aria-labelledby="library-chapters-heading" className="space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-manuscript-border/60 pb-3">
              <h2 id="library-chapters-heading" className="font-serif text-xl sm:text-2xl font-semibold text-manuscript-ink">
                {selectedSectionId && activeSection
                  ? activeSection.nameTa
                  : t('All 133 Chapters · அனைத்து அதிகாரங்கள்')}
              </h2>
              {selectedSectionId ? (
                <button
                  type="button"
                  onClick={() => setSelectedSectionId(null)}
                  className="text-xs font-medium text-manuscript-accent hover:text-manuscript-dark underline underline-offset-4 cursor-pointer"
                >
                  {t('Show all sections')}
                </button>
              ) : (
                <span className="text-xs text-manuscript-muted tabular-nums">
                  {visibleChapters.length} {t('chapters')}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-x-6 gap-y-0 sm:grid-cols-2 lg:grid-cols-3">
              {visibleChapters.map((ch) => (
                <Link
                  key={ch.number}
                  href={`/library/${ch.startKural}`}
                  className="group flex items-start justify-between gap-3 border-b border-manuscript-border/40 py-3.5 pr-1 transition-colors hover:border-manuscript-accent/70"
                >
                  <div className="min-w-0">
                    <p className="text-[10px] uppercase tracking-[0.1em] text-manuscript-accent tabular-nums">
                      {t('அதிகாரம்')} {ch.number} {t('· Kurals')} {ch.startKural}–{ch.endKural}
                    </p>
                    <p className="mt-0.5 font-serif text-[15px] font-semibold leading-[1.45] text-manuscript-ink transition-colors group-hover:text-manuscript-accent">
                      {ch.nameTa}
                    </p>
                    <p className="text-[11px] text-manuscript-muted mt-0.5 line-clamp-1">{ch.nameEn}</p>
                  </div>
                  <ChevronRight
                    className="h-4 w-4 shrink-0 mt-1 text-manuscript-border transition-colors group-hover:text-manuscript-accent"
                    aria-hidden="true"
                  />
                </Link>
              ))}
            </div>

            {visibleChapters.length === 0 ? (
              <PalmLeafCard variant="card" className="text-center py-8 text-sm text-manuscript-muted">
                <BookOpen className="h-5 w-5 mx-auto mb-2 text-manuscript-accent" aria-hidden="true" />
                {t('No chapters matched {query}.', { query: searchInput })}
              </PalmLeafCard>
            ) : null}
          </section>
        </div>
      ) : null}
    </OolaichuvadiPage>
  );
}

'use client';


import { useI18n } from '@/i18n';
import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BookOpen, ChevronRight, Info, Search } from 'lucide-react';
import { ApiError, apiFetch } from '@/lib/api';
import type { ChapterItem, SectionItem, ValidationSummary } from '@/lib/types';
import {
  ManuscriptError,
  ManuscriptLoading,
  OolaichuvadiPage,
  PalmLeafCard
} from '@/components/oolaichuvadi';

export default function LibraryPage() {
  const { t, errorKey } = useI18n();
  const router = useRouter();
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
  }, []);

  useEffect(() => {
    void loadLibrary();
  }, [loadLibrary]);

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    setSearchError(null);
    const trimmed = searchInput.trim();
    if (!trimmed) return;
    if (/^\d+$/.test(trimmed)) {
      const num = Number(trimmed);
      if (num < 1 || num > 1330) {
        setSearchError("Please enter a Kural number between 1 and 1330.");
        return;
      }
      router.push(`/library/${num}`);
    } else {
      setSearchError("Enter a Kural number (1–1330) to open that couplet directly, or filter chapters below.");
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

  return (
    <OolaichuvadiPage
      eyebrow={t("Manuscript Index · 133 அதிகாரங்கள்")}
      title={t("திருக்குறள் நூலகம்")}
      subtitle={t("Browse all 1,330 Kurals across three sections. Browsing the library never automatically marks a Kural as completed.")}
      maxWidth="wide"
    >
      {loading ? <ManuscriptLoading label={t("Loading manuscript index…")} /> : null}
      {error ? <ManuscriptError message={t(error)} onRetry={() => void loadLibrary()} /> : null}

      {!loading && !error ? (
        <div className="space-y-6">
          {/* Content validation status notice when commentaries await authorised import */}
          {validation && !validation.isComplete ? (
            <PalmLeafCard variant="card" className="py-3.5 px-4 flex items-start gap-3">
              <Info className="h-4 w-4 text-manuscript-accent shrink-0 mt-0.5" aria-hidden="true" />
              <div className="text-xs text-manuscript-muted leading-relaxed">
                <p className="font-medium text-manuscript-ink">
                  {t("Content Library Status:")} {validation.summary.totalKurals}
                </p>
                <p className="mt-0.5">{t('All 1,330 Kurals are indexed.')}</p>
              </div>
            </PalmLeafCard>
          ) : null}

          {/* Search bar */}
          <PalmLeafCard variant="surface" className="p-4 sm:p-5">
            <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search
                  className="h-4 w-4 text-manuscript-muted absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => {
                    setSearchInput(e.target.value);
                    setSearchError(null);
                  }}
                  placeholder={t("Search by Kural number (1–1330) or chapter name…")}
                  aria-label={t("Search by Kural number or chapter name")}
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-sm border border-manuscript-border bg-manuscript-bg text-sm text-manuscript-ink placeholder:text-manuscript-muted/75"
                />
              </div>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-sm border border-manuscript-dark bg-manuscript-accent hover:bg-manuscript-dark text-manuscript-surface text-sm font-medium cursor-pointer"
              >
                {t("Open Kural")}
              </button>
            </form>
            {searchError ? (
              <p className="mt-2 text-xs text-manuscript-dark">{t(searchError)}</p>
            ) : null}
          </PalmLeafCard>

          {/* 3 Section filter cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {sections.map((sec) => {
              const active = selectedSectionId === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setSelectedSectionId(active ? null : sec.id)}
                  className={`text-left oolaichuvadi-leaf rounded-sm p-4 transition-colors cursor-pointer ${
                    active
                      ? 'bg-manuscript-accent text-manuscript-surface border-manuscript-dark'
                      : 'oolaichuvadi-card text-manuscript-ink hover:bg-manuscript-surface'
                  }`}
                >
                  <p className="font-serif text-xl font-semibold">{sec.nameTa}</p>
                  <p className={`text-xs mt-0.5 ${active ? 'text-manuscript-surface/85' : 'text-manuscript-muted'}`}>
                    {sec.chapterCount} {t("chapters ·")} {sec.kuralCount} {t("Kurals")}
                  </p>
                  <p className={`text-[11px] mt-2 ${active ? 'text-manuscript-surface/80' : 'text-manuscript-accent'}`}>
                    {t("Kurals")} {sec.startKural}–{sec.endKural}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Chapters grid */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-lg font-semibold text-manuscript-ink">
                {selectedSectionId
                  ? sections.find((s) => s.id === selectedSectionId)?.nameTa
                  : t("All 133 Chapters · அனைத்து அதிகாரங்கள்")}
              </h2>
              {selectedSectionId ? (
                <button
                  type="button"
                  onClick={() => setSelectedSectionId(null)}
                  className="text-xs font-medium text-manuscript-accent underline underline-offset-4 cursor-pointer"
                >
                  {t("Show all sections")}
                </button>
              ) : (
                <span className="text-xs text-manuscript-muted">{visibleChapters.length} {t("chapters")}</span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {visibleChapters.map((ch) => (
                <Link
                  key={ch.number}
                  href={`/library/${ch.startKural}`}
                  className="group block rounded-sm border border-manuscript-border bg-manuscript-surface/85 hover:bg-manuscript-card p-3.5 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] uppercase tracking-[0.06em] text-manuscript-accent">
                        {t("அதிகாரம்")} {ch.number} {t("· Kurals")} {ch.startKural}–{ch.endKural}
                      </p>
                      <p className="font-serif text-base font-semibold text-manuscript-ink mt-0.5 leading-[1.45]">
                        {ch.nameTa}
                      </p>
                    </div>
                    <ChevronRight
                      className="h-4 w-4 text-manuscript-muted group-hover:text-manuscript-dark shrink-0 mt-1"
                      aria-hidden="true"
                    />
                  </div>
                </Link>
              ))}
            </div>

            {visibleChapters.length === 0 ? (
              <PalmLeafCard variant="card" className="text-center py-8 text-sm text-manuscript-muted">
                <BookOpen className="h-5 w-5 mx-auto mb-2 text-manuscript-accent" aria-hidden="true" />
                {t('No chapters matched {query}.', {query: searchInput})}
              </PalmLeafCard>
            ) : null}
          </div>
        </div>
      ) : null}
    </OolaichuvadiPage>
  );
}

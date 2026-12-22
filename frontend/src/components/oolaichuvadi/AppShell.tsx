'use client';


import { useI18n, languages, isLanguage } from '@/i18n';
import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BookOpen,
  CalendarClock,
  Flame,
  Home,
  Map as MapIcon,
  User,
  Users
} from 'lucide-react';
import { NotificationBell } from './NotificationBell';
import { useAuth } from '@/lib/auth-context';

const NAV_ITEMS = [
  { href: '/', label: 'Home', labelTa: 'இன்று', icon: Home },
  { href: '/journey', label: 'Journey', labelTa: 'பயணம்', icon: MapIcon },
  { href: '/library', label: 'Library', labelTa: 'நூலகம்', icon: BookOpen },
  { href: '/together', label: 'Together', labelTa: 'குழுக்கள்', icon: Users },
  { href: '/streak', label: 'Streak', labelTa: 'தொடர்ச்சி', icon: Flame },
  { href: '/history', label: 'History', labelTa: 'வரலாறு', icon: CalendarClock },
  { href: '/profile', label: 'Profile', labelTa: 'சுயவிவரம்', icon: User }
] as const;

export function AppShell({ children }: { children: React.ReactNode }) {
  const { t, language, setLanguage, preferenceError } = useI18n();
  const pathname = usePathname();
  const { user, loading } = useAuth();

  function isActive(href: string): boolean {
    if (href === '/') return pathname === '/';
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  return (
    <div className="min-h-screen flex flex-col">
      {/* Desktop & Tablet Header */}
      <header className="sticky top-0 z-30 border-b border-manuscript-border bg-manuscript-card/95 backdrop-blur-xs">
        <div className="mx-auto max-w-6xl px-3 sm:px-6 min-h-16 flex items-center justify-between gap-2 flex-wrap py-2">
          <Link
            href="/"
            className="flex items-center gap-2.5 shrink-0 focus-visible:rounded-sm"
          >
            <span
              aria-hidden="true"
              className="h-8 w-8 rounded-sm border border-manuscript-accent bg-manuscript-surface flex items-center justify-center font-serif text-base font-bold text-manuscript-dark"
            >
              கு
            </span>
            <div className="leading-tight">
              <span className="block font-serif text-base font-semibold text-manuscript-ink">
                {t("திருக்குறள்")}
              </span>
              <span className="hidden sm:block text-[10px] uppercase tracking-[0.14em] text-manuscript-muted">
                {t("Oolaichuvadi Companion")}
              </span>
            </div>
          </Link>

          <nav aria-label={t("Primary navigation")} className="hidden lg:flex items-center gap-1 flex-wrap">
            {NAV_ITEMS.map((item) => {
              const active = isActive(item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-sm rounded-sm transition-colors border-b-2 ${
                    active
                      ? 'border-manuscript-accent text-manuscript-dark font-semibold bg-manuscript-surface/60'
                      : 'border-transparent text-manuscript-muted hover:text-manuscript-ink hover:bg-manuscript-surface/35'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{t(item.label)}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 flex-wrap">
            <select aria-label={t('Language')} value={language}
              className="rounded-sm border border-manuscript-border bg-manuscript-bg px-2 py-1.5 text-sm max-w-full"
              onChange={e => { if (isLanguage(e.target.value)) void setLanguage(e.target.value); }}>
              {languages.map(lang => <option key={lang} value={lang}>{({ta: 'தமிழ்', en: 'English', tl: 'Tanglish'})[lang]}</option>)}
            </select>
            <NotificationBell />
            {!loading && !user ? (
              <>
                <Link
                  href="/login"
                  className="text-xs sm:text-sm font-medium text-manuscript-dark hover:text-manuscript-accent px-2.5 py-1.5 rounded-sm border border-manuscript-border bg-manuscript-surface/70"
                >
                  {t("Sign In")}
                </Link>
                <Link
                  href="/register"
                  className="text-xs sm:text-sm font-medium text-manuscript-surface bg-manuscript-accent hover:bg-manuscript-dark px-3 py-1.5 rounded-sm border border-manuscript-dark"
                >
                  {t("Begin")}
                </Link>
              </>
            ) : user ? (
              <Link
                href="/profile"
                className="text-xs font-medium text-manuscript-dark px-2.5 py-1 rounded-sm border border-manuscript-border/80 bg-manuscript-surface/60 max-w-[140px] truncate"
                title={user.username}
              >
                {user.username}
              </Link>
            ) : null}
          </div>
        </div>
      </header>
      {preferenceError && <p role="alert" className="text-center text-sm">{t('Preference could not be saved.')}</p>}

      {/* Main Content */}
      <main className="flex-1 pb-24 lg:pb-8">{children}</main>

      {/* Quiet literary footer on desktop */}
      <footer className="hidden md:block border-t border-manuscript-border/60 bg-manuscript-bg/60">
        <div className="mx-auto max-w-5xl px-6 py-4 flex flex-wrap items-center justify-between gap-2 text-xs text-manuscript-muted">
          <p className="font-serif">
            {t("One Kural. Every Day. Read Together. Grow Together.")}
          </p>
          <p>
            {t("Commentaries: பரிமேலழகர் உரை · மணக்குடவர் உரை")}
          </p>
        </div>
      </footer>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label={t("Mobile navigation")}
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-manuscript-border bg-manuscript-card/98"
      >
        <div className="grid grid-cols-7 min-h-16">
          {NAV_ITEMS.map((item) => {
            const active = isActive(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 text-[9px] px-0.5 leading-none transition-colors ${
                  active
                    ? 'text-manuscript-dark font-semibold bg-manuscript-surface/60 border-t-2 border-manuscript-accent'
                    : 'text-manuscript-muted border-t-2 border-transparent'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span className="text-center break-words leading-tight">{t(item.label)}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

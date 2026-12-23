'use client';

import { useI18n, languages, isLanguage } from '@/i18n';
import React, { useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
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
import { LogoMark } from './LogoMark';
import { PalmLeafCard } from './PalmLeafCard';
import { useAuth } from '@/lib/auth-context';
import { isPrivateAppPath, loginRedirectPath } from '@/lib/routes';

const NAV_ITEMS = [
  { href: '/', label: 'Home', labelTa: 'இன்று', icon: Home },
  { href: '/journey', label: 'Journey', labelTa: 'பயணம்', icon: MapIcon },
  { href: '/library', label: 'Library', labelTa: 'நூலகம்', icon: BookOpen },
  { href: '/together', label: 'Together', labelTa: 'குழுக்கள்', icon: Users },
  { href: '/streak', label: 'Streak', labelTa: 'தொடர்ச்சி', icon: Flame },
  { href: '/history', label: 'History', labelTa: 'வரலாறு', icon: CalendarClock },
  { href: '/profile', label: 'Profile', labelTa: 'சுயவிவரம்', icon: User }
] as const;

function BrandMark() {
  const { t } = useI18n();
  return (
    <Link href="/" className="group flex min-w-0 items-center gap-2.5 sm:gap-3 shrink-0 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2">
      <LogoMark size="md" className="transition-colors group-hover:bg-manuscript-card" />
      <span className="leading-tight min-w-0">
        <span className="block font-serif text-base sm:text-lg font-semibold tracking-[0.01em] text-manuscript-ink truncate">
          {t("திருக்குறள்")}
        </span>
        <span className="mt-0.5 hidden sm:block text-[9px] uppercase tracking-[0.2em] text-manuscript-muted">
          {t("Oolaichuvadi Companion")}
        </span>
      </span>
    </Link>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { t, language, setLanguage, preferenceError } = useI18n();
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading } = useAuth();

  const privatePath = isPrivateAppPath(pathname);
  const privateContentBlocked = privatePath && (loading || !user);

  // Client-side companion to the middleware gate: redirect unauthenticated
  // visitors and expired sessions away from every private route.
  useEffect(() => {
    if (!loading && !user && privatePath) {
      const search = typeof window !== 'undefined' ? window.location.search : '';
      router.replace(loginRedirectPath(pathname ?? '/', search));
    }
  }, [loading, user, pathname, privatePath, router]);

  function isActive(href: string): boolean {
    if (href === '/') return pathname === '/';
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  const showNav = Boolean(user);

  return (
    <div className="min-h-screen flex flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-sm focus:border focus:border-manuscript-dark focus:bg-manuscript-surface focus:px-4 focus:py-2 focus:text-sm focus:text-manuscript-dark"
      >
        {t('Skip to content')}
      </a>

      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-manuscript-border/70 bg-manuscript-bg">
        <div className="mx-auto flex min-h-16 max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2.5 sm:px-6">
          <BrandMark />

          {showNav ? (
            <nav
              aria-label={t("Primary navigation")}
              className="hidden lg:flex items-center gap-0.5 self-stretch"
            >
              {NAV_ITEMS.map((item) => {
                const active = isActive(item.href);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={`relative inline-flex items-center gap-1.5 px-3 py-2 text-[13px] transition-colors ${
                      active
                        ? 'text-manuscript-dark font-semibold'
                        : 'text-manuscript-muted hover:text-manuscript-ink'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{t(item.label)}</span>
                    {active ? (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-3 -bottom-[11px] h-[2px] bg-manuscript-accent"
                      />
                    ) : null}
                  </Link>
                );
              })}
            </nav>
          ) : (
            <nav aria-label={t("Primary navigation")} className="hidden md:flex items-center gap-6">
              <Link
                href="/#today"
                className="text-[13px] font-medium tracking-wide text-manuscript-muted transition-colors hover:text-manuscript-ink"
              >
                {t('Daily Reading')}
              </Link>
              <Link
                href="/#manuscript"
                className="text-[13px] font-medium tracking-wide text-manuscript-muted transition-colors hover:text-manuscript-ink"
              >
                {t('The Manuscript')}
              </Link>
            </nav>
          )}

          <div className="flex items-center gap-2">
            <label className="sr-only" htmlFor="shell-language">
              {t('Language')}
            </label>
            <select
              id="shell-language"
              aria-label={t('Language')}
              value={language}
              className="h-10 min-w-0 rounded-sm border border-manuscript-border/80 bg-manuscript-surface/60 px-2.5 text-xs text-manuscript-dark transition-colors hover:bg-manuscript-surface"
              onChange={(e) => {
                if (isLanguage(e.target.value)) void setLanguage(e.target.value);
              }}
            >
              {languages.map((lang) => (
                <option key={lang} value={lang}>
                  {({ ta: 'தமிழ்', en: 'English', tl: 'Tanglish' })[lang]}
                </option>
              ))}
            </select>

            {showNav ? <NotificationBell /> : null}

            {!loading && !user ? (
              <div className="flex items-center gap-2">
                <Link href="/login" className="btn btn-quiet btn-sm hidden sm:inline-flex">
                  {t('Sign In')}
                </Link>
                <Link href="/register" className="btn btn-primary btn-sm">
                  {t('Begin')}
                </Link>
              </div>
            ) : user ? (
              <Link
                href="/profile"
                className="hidden max-w-[140px] truncate rounded-sm border border-manuscript-border/80 bg-manuscript-surface/60 px-2.5 py-1.5 text-xs font-medium text-manuscript-dark transition-colors hover:bg-manuscript-surface sm:block"
                title={user.username}
              >
                {user.username}
              </Link>
            ) : null}
          </div>
        </div>
      </header>

      {preferenceError ? (
        <p role="alert" className="border-b border-manuscript-border/60 bg-manuscript-card px-4 py-2 text-center text-sm text-manuscript-dark">
          {t('Preference could not be saved.')}
        </p>
      ) : null}

      {/* Main Content */}
      <main id="main-content" className={`flex-1 ${user ? 'pb-24 lg:pb-0' : ''}`}>
        {privateContentBlocked ? (
          <div className="mx-auto w-full max-w-3xl px-4 py-7 sm:px-6 sm:py-11">
            <PalmLeafCard variant="surface" className="py-16 text-center">
              <span
                className="mx-auto block h-5 w-5 animate-spin rounded-full border-2 border-manuscript-border border-t-manuscript-accent"
                aria-hidden="true"
              />
              <p role="status" className="mt-3 text-sm text-manuscript-muted">
                {t('Checking your session…')}
              </p>
            </PalmLeafCard>
          </div>
        ) : (
          children
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-manuscript-border/60 bg-manuscript-bg/70">
        <div className="mx-auto flex max-w-5xl flex-col items-center gap-2 px-6 py-6 text-center md:flex-row md:justify-between md:text-left">
          <div>
            <p className="font-serif text-sm text-manuscript-ink">
              {t("One Kural. Every Day. Read Together. Grow Together.")}
            </p>
            <p className="mt-0.5 text-[11px] text-manuscript-muted">
              {t("Commentaries: பரிமேலழகர் உரை · மணக்குடவர் உரை")}
            </p>
          </div>
          <div className="flex items-center gap-2 text-manuscript-border" aria-hidden="true">
            <span className="h-px w-8 bg-manuscript-border/70" />
            <span className="h-1.5 w-1.5 rotate-45 border border-manuscript-accent/80" />
            <span className="h-px w-8 bg-manuscript-border/70" />
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Navigation (authenticated reading companion) */}
      {showNav ? (
        <nav
          aria-label={t("Mobile navigation")}
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-manuscript-border bg-manuscript-bg pb-[env(safe-area-inset-bottom)]"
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
                  className={`relative flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 px-0.5 py-1.5 text-[9px] leading-none transition-colors sm:text-[10px] ${
                    active
                      ? 'text-manuscript-dark font-semibold'
                      : 'text-manuscript-muted hover:text-manuscript-ink'
                  }`}
                >
                  {active ? (
                    <span
                      aria-hidden="true"
                      className="absolute top-0 left-1/2 h-[2px] w-6 -translate-x-1/2 bg-manuscript-accent"
                    />
                  ) : null}
                  {item.href === '/' ? (
                    <LogoMark size="xs" />
                  ) : (
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span className="break-words text-center leading-tight">{t(item.label)}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      ) : null}
    </div>
  );
}

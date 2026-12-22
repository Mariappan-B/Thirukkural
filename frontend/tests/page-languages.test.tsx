import React from 'react';
import {act, cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {afterEach, expect, it, vi} from 'vitest';
import {I18nProvider} from '@/i18n';
import Home from '@/app/page';
import Library from '@/app/library/page';
import Kural from '@/app/library/[id]/page';
import Login from '@/app/login/page';
import Register from '@/app/register/page';
import Profile from '@/app/profile/page';
import Streak from '@/app/streak/page';
import History from '@/app/history/page';
import Together from '@/app/together/page';
import Circle from '@/app/together/[id]/page';
import Journey from '@/app/journey/page';
import Chapter from '@/app/journey/[chapter]/page';
import Notifications from '@/app/notifications/page';
import NotFound from '@/app/not-found';
import ErrorPage from '@/app/error';

vi.mock('@/lib/auth-context', () => ({
  useAuth: () => ({user: null, loading: false, stats: null, setSessionUser: vi.fn()})
}));
vi.mock('@/lib/api', () => ({
  ApiError: class ApiError extends Error {},
  apiFetch: async (url: string) => {
    if (url === '/api/sections' || url === '/api/chapters') return {items: []};
    throw new Error('Unavailable');
  }
}));
vi.mock('next/navigation', () => ({
  usePathname: () => '/library',
  useParams: () => ({id: '1'}),
  useRouter: () => ({push: vi.fn(), replace: vi.fn(), refresh: vi.fn()})
}));

afterEach(() => { cleanup(); localStorage.clear(); });

it.each([
  ['home', Home], ['library', Library], ['Kural', Kural], ['login', Login],
  ['register', Register], ['profile', Profile], ['streak', Streak], ['history', History],
  ['together', Together], ['circle', Circle], ['journey', Journey], ['chapter', Chapter],
  ['notifications', Notifications], ['not found', NotFound]
])('renders %s with each interface language', async (_name, Page) => {
  await act(async () => {
    render(<I18nProvider><Page/></I18nProvider>);
  });
  const selector = screen.getByRole('combobox') as HTMLSelectElement;
  for (const language of ['ta', 'en', 'tl']) {
    fireEvent.change(selector, {target: {value: language}});
    await waitFor(() => expect(selector.value).toBe(language));
    expect(document.documentElement.lang).toBe(language === 'tl' ? 'ta-Latn' : language);
  }
});

it.each(['ta', 'en', 'tl'])('renders the error page in %s', async language => {
  localStorage.setItem('thirukkural.language', language);
  await act(async () => {
    render(<I18nProvider><ErrorPage error={new Error('Unavailable')} reset={vi.fn()}/></I18nProvider>);
  });
  expect(document.documentElement.lang).toBe(language === 'tl' ? 'ta-Latn' : language);
  expect(document.querySelector('main, section, h1, h2')).toBeTruthy();
});

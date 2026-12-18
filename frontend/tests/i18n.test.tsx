import React from 'react';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {fireEvent, render, screen, waitFor} from '@testing-library/react';
import {I18nProvider, useI18n} from '@/i18n';
import {messages} from '@/i18n/messages';
import {KuralVerse} from '@/components/oolaichuvadi/KuralVerse';

const state = vi.hoisted(() => ({
  user: null as null | {id: string; preferredLanguage: 'ta' | 'en' | 'tl'},
  setSessionUser: vi.fn(), api: vi.fn().mockResolvedValue({})
}));
vi.mock('@/lib/auth-context', () => ({
  useAuth: () => ({user: state.user, loading: false, setSessionUser: state.setSessionUser})
}));
vi.mock('@/lib/api', () => ({apiFetch: state.api}));

function Controls() {
  const {t, language, setLanguage, formatMonth} = useI18n();
  return <>
    <span data-testid="language">{language}</span>
    <span>{t('Home')}</span><span>{formatMonth('2026-12')}</span>
    {(['ta', 'en', 'tl'] as const).map(l => <button key={l} onClick={() => void setLanguage(l)}>{l}</button>)}
    <KuralVerse kural={{number: 1, line1Ta: 'அகர முதல எழுத்தெல்லாம் ஆதி', line2Ta: 'பகவன் முதற்றே உலகு.',
      contentStatus: 'PARTIAL', sourceUrl: 'https://example.com',
      section: {id: 1, code: 'VIRTUE', nameTa: 'அறத்துப்பால்', nameEn: 'Virtue'},
      chapter: {number: 1, nameTa: 'கடவுள் வாழ்த்து', nameEn: 'Praise'}}}/>
  </>;
}
beforeEach(() => {
  localStorage.clear();
  state.user = null;
  state.setSessionUser.mockClear();
  state.api.mockClear();
});
describe('interface languages', () => {
  it('defaults to Tamil and restores a guest choice after remount', async () => {
    const view = render(<I18nProvider><Controls/></I18nProvider>);
    expect(screen.getByTestId('language')).toHaveTextContent('ta');
    fireEvent.click(screen.getByText('en'));
    expect(screen.getByText('Home')).toBeInTheDocument();
    fireEvent.click(screen.getByText('tl'));
    expect(screen.getByText('Mugappu')).toBeInTheDocument();
    expect(screen.getByText('அகர முதல எழுத்தெல்லாம் ஆதி')).toBeInTheDocument();
    view.unmount();
    render(<I18nProvider><Controls/></I18nProvider>);
    await waitFor(() => expect(screen.getByTestId('language')).toHaveTextContent('tl'));
    expect(screen.getByText('பகவன் முதற்றே உலகு.')).toBeInTheDocument();
  });
  it('restores account preference and saves changes', async () => {
    state.user = {id: 'reader', preferredLanguage: 'en'};
    render(<I18nProvider><Controls/></I18nProvider>);
    await waitFor(() => expect(screen.getByTestId('language')).toHaveTextContent('en'));
    fireEvent.click(screen.getByText('ta'));
    await waitFor(() => expect(state.api).toHaveBeenCalledWith('/api/auth/language', {
      method: 'PATCH', body: JSON.stringify({preferredLanguage: 'ta'})
    }));
    expect(state.setSessionUser).toHaveBeenCalledWith({id: 'reader', preferredLanguage: 'ta'});
  });
  it('provides all three translations for every entry', () => {
    for (const entry of Object.values(messages)) {
      expect(entry).toHaveLength(3);
      expect(entry.every(value => value.length > 0)).toBe(true);
    }
  });
});

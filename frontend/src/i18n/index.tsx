'use client';

import React, {createContext, useCallback, useContext, useEffect, useRef, useState} from 'react';
import {messages} from './messages';
import {useAuth} from '@/lib/auth-context';
import {apiFetch} from '@/lib/api';
import {formatDisplayDate, formatMonthLabel} from '@/lib/format';

export type Language = 'ta' | 'en' | 'tl';
export type TranslationKey = keyof typeof messages;
export const languages: readonly Language[] = ['ta', 'en', 'tl'];
export const isLanguage = (value: unknown): value is Language => languages.includes(value as Language);
const storageKey = 'thirukkural.language';
const locale = {ta: 'ta-IN', en: 'en-IN', tl: 'en-IN'} as const;
const romanMonths = ['Janavari', 'Febravari', 'Maarch', 'April', 'Maey', 'Joon', 'Joolai', 'Aagast', 'Septambar', 'Octobar', 'Novambar', 'Disambar'];
function romanDate(value: string | null | undefined, monthOnly = false) {
  if (!value) return '—';
  const date = new Date(value.length === 7 ? value + '-01T00:00:00Z' : value.length === 10 ? value + 'T00:00:00Z' : value);
  if (Number.isNaN(date.getTime())) return value;
  const parts = new Intl.DateTimeFormat('en-IN', {timeZone: 'Asia/Kolkata', day: 'numeric', month: 'numeric', year: 'numeric'}).formatToParts(date);
  const part = (name: string) => parts.find(p => p.type === name)?.value ?? '';
  const month = romanMonths[Number(part('month')) - 1] ?? '';
  return [monthOnly ? '' : part('day'), month, part('year')].filter(Boolean).join(' ');
}
function translate(language: Language, key: string, values?: Record<string, string | number>) {
  const entry = (messages as Record<string, readonly [string, string, string]>)[key];
  const text = entry?.[languages.indexOf(language)] ?? key;
  return text.replace(/\{(\w+)\}/g, (match, name: string) => String(values?.[name] ?? match));
}
function toolsFor(language: Language) {
  return {
    language,
    t: (key: TranslationKey | string, values?: Record<string, string | number>) => translate(language, key, values),
    errorKey: (message: string) => Object.hasOwn(messages, message) ? message : 'Something went wrong. Please try again.',
    formatDate: (date: string | null | undefined) => language === 'tl' ? romanDate(date) : formatDisplayDate(date, locale[language]),
    formatMonth: (month: string) => language === 'tl' ? romanDate(month, true) : formatMonthLabel(month, locale[language]),
    number: (n: number) => new Intl.NumberFormat(locale[language]).format(n)
  };
}
type I18nValue = ReturnType<typeof toolsFor> & {setLanguage: (language: Language) => Promise<void>; preferenceError: boolean};
const I18nContext = createContext<I18nValue>({...toolsFor('ta'), setLanguage: async () => {}, preferenceError: false});

export function I18nProvider({children}: {children: React.ReactNode}) {
  const {user, loading, setSessionUser} = useAuth();
  const [language, setCurrent] = useState<Language>('ta');
  const [preferenceError, setPreferenceError] = useState(false);
  const activeUser = useRef<string | null | undefined>(undefined);
  const request = useRef(0);
  const savedLanguage = useRef<Language>('ta');
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  const languageRef = useRef<Language>(language);
  languageRef.current = language;
  // Stable translator identities keep page callbacks (and their data-loading
  // effects) from re-running when the provider re-renders for unrelated state.
  const t = useCallback(
    (key: TranslationKey | string, values?: Record<string, string | number>) =>
      translate(languageRef.current, key, values),
    []
  );
  const errorKey = useCallback(
    (message: string) =>
      Object.hasOwn(messages, message) ? message : 'Something went wrong. Please try again.',
    []
  );
  useEffect(() => {
    if (loading) return;
    const id = user?.id ?? null;
    if (activeUser.current === id) return;
    activeUser.current = id;
    request.current++;
    let saved: string | null = null;
    try { saved = localStorage.getItem(storageKey); } catch {}
    const next = user && isLanguage(user.preferredLanguage) ? user.preferredLanguage : isLanguage(saved) ? saved : 'ta';
    setCurrent(next);
    savedLanguage.current = next;
    setPreferenceError(false);
    if (user) { try { localStorage.setItem(storageKey, next); } catch {} }
  }, [user, loading]);
  useEffect(() => { document.documentElement.lang = language === 'tl' ? 'ta-Latn' : language; }, [language]);
  async function setLanguage(next: Language) {
    if (!isLanguage(next)) return;
    const sequence = ++request.current;
    setCurrent(next);
    setPreferenceError(false);
    try { localStorage.setItem(storageKey, next); } catch {}
    if (!user) { savedLanguage.current = next; return; }
    try {
      const userId = user.id;
      const save = saveQueue.current.catch(() => {}).then(async () => {
        if (activeUser.current !== userId) return;
        await apiFetch('/api/auth/language', {method: 'PATCH', body: JSON.stringify({preferredLanguage: next})});
        savedLanguage.current = next;
      });
      saveQueue.current = save;
      await save;
      if (sequence === request.current) setSessionUser({...user, preferredLanguage: next});
    } catch {
      if (sequence !== request.current) return;
      setCurrent(savedLanguage.current);
      try { localStorage.setItem(storageKey, savedLanguage.current); } catch {}
      setPreferenceError(true);
    }
  }
  return <I18nContext.Provider value={{...toolsFor(language), t, errorKey, setLanguage, preferenceError}}>{children}</I18nContext.Provider>;
}
export const useI18n = () => useContext(I18nContext);

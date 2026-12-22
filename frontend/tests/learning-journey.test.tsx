import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '@/i18n';
import Journey from '@/app/journey/page';
import Chapter from '@/app/journey/[chapter]/page';
import type {
  ChapterJourneyResponse,
  ChapterKuralItem,
  JourneyChapterNode,
  JourneyResponse
} from '@/lib/types';

const state = vi.hoisted(() => ({
  api: vi.fn(),
  completed: false,
  calls: [] as Array<{ url: string; options?: RequestInit }>,
  testUser: {
    id: 'reader-1',
    username: 'reader',
    timezone: 'Asia/Kolkata',
    preferredLanguage: 'en',
    journeyStartDate: '2026-12-01',
    createdAt: '2026-12-01T00:00:00.000Z'
  }
}));

vi.mock('@/lib/auth-context', () => ({
  useAuth: () => ({
    user: state.testUser,
    loading: false,
    stats: null,
    setSessionUser: vi.fn(),
    refresh: vi.fn(),
    logout: vi.fn()
  })
}));

vi.mock('@/lib/api', () => ({
  ApiError: class ApiError extends Error {
    status = 400;
    code = 'ERROR';
  },
  apiFetch: (url: string, options?: RequestInit) => {
    state.calls.push({ url, options });
    return state.api(url, options);
  }
}));

vi.mock('next/navigation', () => ({
  usePathname: () => '/journey',
  useParams: () => ({ chapter: '1' }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() })
}));

function makeChapters(): JourneyChapterNode[] {
  const chapters: JourneyChapterNode[] = [];
  for (let number = 1; number <= 133; number++) {
    const sectionId = number <= 38 ? 1 : number <= 108 ? 2 : 3;
    const startKural = (number - 1) * 10 + 1;
    let status: JourneyChapterNode['status'] = 'LOCKED';
    if (number === 1) status = 'CURRENT';
    chapters.push({
      number,
      sectionId,
      nameTa: number === 1 ? 'கடவுள் வாழ்த்து' : `அதிகாரம் ${number}`,
      nameEn: number === 1 ? 'The Praise of God' : `Chapter ${number}`,
      startKural,
      endKural: startKural + 9,
      totalKurals: 10,
      completedKurals: 0,
      remainingKurals: 10,
      progressPercent: 0,
      status,
      isAssigned: number === 1,
      unlocksOn: status === 'LOCKED' ? '2026-12-11' : '2026-12-01',
      completedDate: null
    });
  }
  return chapters;
}

function journeyFixture(): JourneyResponse {
  const chapters = makeChapters();
  const sectionDefs = [
    { id: 1, code: 'VIRTUE', nameTa: 'அறத்துப்பால்', nameEn: 'Virtue', chapterCount: 38, startKural: 1, endKural: 380 },
    { id: 2, code: 'WEALTH', nameTa: 'பொருட்பால்', nameEn: 'Wealth', chapterCount: 70, startKural: 381, endKural: 1080 },
    { id: 3, code: 'LOVE', nameTa: 'காமத்துப்பால்', nameEn: 'Love', chapterCount: 25, startKural: 1081, endKural: 1330 }
  ];
  return {
    todayDate: '2026-12-01',
    timezone: 'Asia/Kolkata',
    journeyStartDate: '2026-12-01',
    journeyEnded: false,
    totalSections: 3,
    totalChapters: 133,
    totalKurals: 1330,
    completedChapters: 0,
    completedKurals: 0,
    remainingKurals: 1330,
    progressPercent: 0,
    todayKuralNumber: 1,
    todayCompleted: false,
    todayChapterNumber: 1,
    currentChapterNumber: 1,
    nextUnlockChapterNumber: 2,
    nextUnlockDate: '2026-12-11',
    chapters,
    sections: sectionDefs.map((def) => ({
      ...def,
      kuralCount: def.chapterCount * 10,
      startChapter: Math.floor(def.startKural / 10) - (def.startKural === 1 ? 0 : 0),
      endChapter: 0,
      completedChapters: 0,
      completedKurals: 0,
      totalKurals: def.chapterCount * 10,
      progressPercent: 0,
      status: def.id === 1 ? 'CURRENT' : 'LOCKED',
      currentChapterNumber: def.id === 1 ? 1 : null
    })),
    streak: { currentStreak: 0, longestStreak: 0, todayCompleted: false, pendingCount: 0 }
  };
}

function makeKural(number: number, done: boolean): ChapterKuralItem {
  return {
    number,
    line1Ta: `அகர முதல எழுத்தெல்லாம் ஆதி ${number}`,
    line2Ta: 'பகவன் முதற்றே உலகு.',
    contentStatus: 'PARTIAL',
    sourceUrl: 'https://www.ytamizh.com/thirukural/',
    rightsVerified: false,
    section: { id: 1, code: 'VIRTUE', nameTa: 'அறத்துப்பால்', nameEn: 'Virtue' },
    chapter: { number: 1, nameTa: 'கடவுள் வாழ்த்து', nameEn: 'The Praise of God' },
    explanations: [
      {
        author: 'PARIMELAZHAGAR',
        authorLabelTa: 'பரிமேலழகர் உரை',
        authorLabelEn: 'Parimelazhagar Urai',
        textTa: null,
        status: 'AWAITING_AUTHORISED_IMPORT',
        sourceName: 'Tamil Wikisource',
        sourceUrl: 'https://ta.wikisource.org/',
        licenseName: 'Share-Alike',
        licenseUrl: 'https://creativecommons.org/',
        attributionText: 'Attribution',
        shareAlikeRequired: true,
        headerRetained: false,
        rightsVerified: false,
        licenseNote: null
      }
    ],
    prevKural: number > 1 ? number - 1 : null,
    nextKural: number < 10 ? number + 1 : null,
    reading: {
      assignmentId: number === 1 ? 'assignment-1' : `assignment-${number}`,
      assignedDate: '2026-12-01',
      isAssigned: true,
      isToday: number === 1,
      completed: done,
      completedDate: done ? '2026-12-01' : null,
      completedAt: done ? '2026-12-01T04:00:00.000Z' : null,
      wasOnTime: done ? true : null,
      canComplete: number === 1 && !done
    }
  };
}

function chapterFixture(): ChapterJourneyResponse {
  const completed = state.completed;
  const doneCount = completed ? 10 : 9;
  return {
    chapter: {
      number: 1,
      nameTa: 'கடவுள் வாழ்த்து',
      nameEn: 'The Praise of God',
      startKural: 1,
      endKural: 10,
      totalKurals: 10,
      completedKurals: doneCount,
      remainingKurals: 10 - doneCount,
      progressPercent: doneCount * 10,
      status: completed ? 'COMPLETED' : 'CURRENT',
      isAssigned: true,
      unlocksOn: '2026-12-01',
      completedDate: completed ? '2026-12-01' : null,
      section: { id: 1, code: 'VIRTUE', nameTa: 'அறத்துப்பால்', nameEn: 'Virtue' }
    },
    todayDate: '2026-12-01',
    timezone: 'Asia/Kolkata',
    todayKuralNumber: 1,
    todayChapterNumber: 1,
    kurals: Array.from({ length: 10 }, (_, index) =>
      makeKural(index + 1, index === 0 ? completed : true)
    )
  };
}

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('thirukkural.language', 'en');
  state.completed = false;
  state.calls = [];
  state.api.mockReset();
  state.api.mockImplementation(async (url: string) => {
    if (url === '/api/notifications/unread-count') return { unreadCount: 0 };
    if (url === '/api/journey') return journeyFixture();
    if (url === '/api/journey/chapters/1') return chapterFixture();
    if (url === '/api/readings/complete') {
      state.completed = true;
      return { completion: {}, streak: {} };
    }
    throw new Error(`Unexpected request: ${url}`);
  });
});

afterEach(() => cleanup());

describe('Learning journey map', () => {
  it('renders all 133 chapters in 3 sections with truthful states and unlock dates', async () => {
    await act(async () => {
      render(
        <I18nProvider>
          <Journey />
        </I18nProvider>
      );
    });

    await waitFor(() => expect(screen.getByText('Chapter 0 of 133')).toBeInTheDocument());
    expect(screen.getByRole('heading', { name: /அறத்துப்பால்/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /பொருட்பால்/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /காமத்துப்பால்/ })).toBeInTheDocument();

    const chapterLinks = document.querySelectorAll('a[aria-label^="Chapter "]');
    expect(chapterLinks).toHaveLength(133);
    expect(
      screen.getByRole('link', { name: 'Chapter 1 · கடவுள் வாழ்த்து · Current' })
    ).toHaveAttribute('href', '/journey/1');
    expect(
      screen.getByRole('link', { name: 'Chapter 2 · அதிகாரம் 2 · Locked' })
    ).toHaveAttribute('href', '/journey/2');
    expect(screen.getAllByText(/Unlocks/).length).toBeGreaterThan(0);
    expect(
      screen.getByText(/Next chapter unlocks naturally on/)
    ).toBeInTheDocument();
  });
});

describe('Chapter learning view', () => {
  it('shows all 10 Kurals with authorised commentary slots and records reading completion', async () => {
    await act(async () => {
      render(
        <I18nProvider>
          <Chapter />
        </I18nProvider>
      );
    });

    await waitFor(() => expect(screen.getByText('Kural 1 of 10')).toBeInTheDocument());
    expect(screen.getAllByText(/அகர முதல எழுத்தெல்லாம் ஆதி/)).toHaveLength(10);
    expect(screen.getAllByText('This commentary will be available soon').length).toBe(10);
    // Unauthorised commentary text is never rendered.
    expect(screen.getByText('9 / 10 Kurals completed')).toBeInTheDocument();

    const markButton = screen.getByRole('button', { name: 'Mark as Read' });
    fireEvent.click(markButton);

    await waitFor(() => {
      const completeCall = state.calls.find((c) => c.url === '/api/readings/complete');
      expect(completeCall).toBeTruthy();
      expect(JSON.parse(String(completeCall!.options?.body))).toEqual({
        assignmentId: 'assignment-1'
      });
    });
    // Simulate the reloaded progress after the POST resolves.
    await waitFor(() =>
      expect(screen.getByText('Reading recorded. Your learning journey has been updated.')).toBeInTheDocument()
    );
    expect(screen.getByText('You have read all 10 Kurals in கடவுள் வாழ்த்து. Your learning map has been updated.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mark as Read' })).not.toBeInTheDocument();
  });
});

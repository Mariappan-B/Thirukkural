import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  CommentarySection,
  DailyReadingCard,
  KuralVerse,
  ReadingProgress,
  StreakCalendar
} from '@/components/oolaichuvadi';
import { formatProgressFraction, getMonthDaysGrid, shiftMonth } from '@/lib/format';
import type { KuralItem } from '@/lib/types';

const sampleKural: KuralItem = {
  number: 1,
  line1Ta: 'அகர முதல எழுத்தெல்லாம் ஆதி',
  line2Ta: 'பகவன் முதற்றே உலகு.',
  contentStatus: 'PARTIAL',
  sourceUrl: 'https://www.ytamizh.com/thirukural/kural-1/',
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
      sourceUrl: 'https://ta.wikisource.org/wiki/திருக்குறள்_பரிமேலழகர்_உரை',
      licenseName: 'CC BY-SA 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
      attributionText: 'Tamil Wikisource — திருக்குறள் பரிமேலழகர் உரை (CC BY-SA 4.0).',
      shareAlikeRequired: true,
      headerRetained: false,
      rightsVerified: false,
      licenseNote: 'Awaiting verified import.'
    },
    {
      author: 'MANAKKUDAVAR',
      authorLabelTa: 'மணக்குடவர் உரை',
      authorLabelEn: 'Manakkudavar Urai',
      textTa: null,
      status: 'AWAITING_AUTHORISED_IMPORT',
      sourceName: 'Project Madurai',
      sourceUrl: 'https://www.projectmadurai.org/pm_etexts/pdf/pm0650.pdf',
      licenseName: 'Project Madurai distribution terms',
      licenseUrl: 'https://www.projectmadurai.org/pm_etexts/pdf/pm0650.pdf',
      attributionText: 'Project Madurai (pm0650.pdf) — original header page must be retained.',
      shareAlikeRequired: false,
      headerRetained: false,
      rightsVerified: false,
      licenseNote: 'Verify reuse terms before import.'
    }
  ],
  prevKural: null,
  nextKural: 2
};

describe('Oolaichuvadi UI components', () => {
  it('renders the Tamil Kural couplet with section and chapter metadata', () => {
    render(<KuralVerse kural={sampleKural} />);
    expect(screen.getByText('அகர முதல எழுத்தெல்லாம் ஆதி')).toBeInTheDocument();
    expect(screen.getByText('பகவன் முதற்றே உலகு.')).toBeInTheDocument();
    expect(screen.getByText(/குறள் 1/)).toBeInTheDocument();
    expect(screen.getByText('அறத்துப்பால்')).toBeInTheDocument();
    expect(screen.getByText(/கடவுள் வாழ்த்து/)).toBeInTheDocument();
  });

  it('displays strictly the two classical commentaries with attribution, licences, and pending notices', () => {
    render(<CommentarySection explanations={sampleKural.explanations} />);
    expect(screen.getByText('பரிமேலழகர் உரை')).toBeInTheDocument();
    expect(screen.getByText('மணக்குடவர் உரை')).toBeInTheDocument();
    expect(screen.getByText('தமிழ் விக்கிமூலம்')).toBeInTheDocument();
    expect(screen.getByText('CC BY-SA 4.0')).toBeInTheDocument();
    expect(screen.getByText('மதுரைத் திட்டம்')).toBeInTheDocument();
    expect(
      screen.getAllByText('இந்த உரை விரைவில் கிடைக்கும்')
    ).toHaveLength(2);
  });

  it('requires explicit Mark as Read button click on DailyReadingCard', () => {
    const onMarkAsRead = vi.fn();
    render(
      <DailyReadingCard
        dayNumber={1}
        assignedDate="2026-12-01"
        kural={sampleKural}
        completed={false}
        completedAt={null}
        submitting={false}
        onMarkAsRead={onMarkAsRead}
      />
    );
    expect(onMarkAsRead).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'படித்து முடித்தேன்' }));
    expect(onMarkAsRead).toHaveBeenCalledTimes(1);
  });

  it('renders ReadingProgress and StreakCalendar accurately', () => {
    render(<ReadingProgress completed={3} total={4} label="Group Progress" />);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '3');
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuemax', '4');

    render(
      <StreakCalendar
        month="2026-12"
        todayDate="2026-12-02"
        days={[
          { date: '2026-12-01', kuralNumber: 1, status: 'COMPLETED_ON_TIME', completedDate: '2026-12-01' },
          { date: '2026-12-02', kuralNumber: 2, status: 'TODAY_PENDING', completedDate: null }
        ]}
      />
    );
    expect(screen.getByText('டிசம்பர் 2026')).toBeInTheDocument();
    expect(screen.getByText('#1')).toBeInTheDocument();
    expect(screen.getByText('#2')).toBeInTheDocument();
  });

  it('formats month shifts and grids accurately', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(formatProgressFraction(3, 4)).toBe('3 / 4');
    const decGrid = getMonthDaysGrid('2026-12');
    expect(decGrid.filter(Boolean)).toHaveLength(31);
  });
});

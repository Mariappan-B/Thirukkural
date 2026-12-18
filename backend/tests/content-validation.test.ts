import { describe, expect, it } from 'vitest';
import {
  AUTHOR_LABELS,
  CHAPTERS,
  SECTIONS,
  TOTAL_CHAPTERS,
  TOTAL_KURALS,
  TOTAL_SECTIONS,
  buildKuralSourceUrl,
  getChapterForKural
} from '../src/content/catalog.js';
import { validateContentDataset, type KuralValidationRecord } from '../src/content/validate.js';

function buildCompleteMockDataset(): KuralValidationRecord[] {
  return Array.from({ length: TOTAL_KURALS }, (_, idx) => {
    const number = idx + 1;
    const chapter = getChapterForKural(number);
    return {
      number,
      sectionId: chapter.sectionId,
      chapterId: chapter.number,
      line1Ta: `குறள் ${number} முதல் அடி`,
      line2Ta: `குறள் ${number} இரண்டாம் அடி`,
      sourceUrl: buildKuralSourceUrl(number),
      explanations: [
        {
          author: 'PARIMELAZHAGAR',
          textTa: 'பரிமேலழகர் உரை',
          status: 'VERIFIED',
          rightsVerified: true,
          sourceName: AUTHOR_LABELS.PARIMELAZHAGAR.sourceName,
          sourceUrl: AUTHOR_LABELS.PARIMELAZHAGAR.sourceUrl,
          licenseName: AUTHOR_LABELS.PARIMELAZHAGAR.licenseName,
          attributionText: AUTHOR_LABELS.PARIMELAZHAGAR.attributionText,
          shareAlikeRequired: true,
          headerRetained: false
        },
        {
          author: 'MANAKKUDAVAR',
          textTa: 'மணக்குடவர் உரை',
          status: 'VERIFIED',
          rightsVerified: true,
          sourceName: AUTHOR_LABELS.MANAKKUDAVAR.sourceName,
          sourceUrl: AUTHOR_LABELS.MANAKKUDAVAR.sourceUrl,
          licenseName: AUTHOR_LABELS.MANAKKUDAVAR.licenseName,
          attributionText: AUTHOR_LABELS.MANAKKUDAVAR.attributionText,
          shareAlikeRequired: false,
          headerRetained: true
        }
      ]
    };
  });
}

describe('Thirukkural catalog structure', () => {
  it('contains exact canonical section and chapter counts', () => {
    expect(SECTIONS).toHaveLength(TOTAL_SECTIONS);
    expect(CHAPTERS).toHaveLength(TOTAL_CHAPTERS);

    expect(SECTIONS[0]!.nameTa).toBe('அறத்துப்பால்');
    expect(SECTIONS[0]!.chapterCount).toBe(38);
    expect(SECTIONS[0]!.kuralCount).toBe(380);

    expect(SECTIONS[1]!.nameTa).toBe('பொருட்பால்');
    expect(SECTIONS[1]!.chapterCount).toBe(70);
    expect(SECTIONS[1]!.kuralCount).toBe(700);

    expect(SECTIONS[2]!.nameTa).toBe('காமத்துப்பால்');
    expect(SECTIONS[2]!.chapterCount).toBe(25);
    expect(SECTIONS[2]!.kuralCount).toBe(250);

    const chapterCountsBySection = [1, 2, 3].map(
      (id) => CHAPTERS.filter((c) => c.sectionId === id).length
    );
    expect(chapterCountsBySection).toEqual([38, 70, 25]);
    expect(CHAPTERS[0]!.nameTa).toBe('கடவுள் வாழ்த்து');
    expect(CHAPTERS[132]!.nameTa).toBe('ஊடலுவகை');
  });

  it('passes validation when all 1,330 Kurals and both rights-verified commentaries exist', () => {
    const report = validateContentDataset({
      sectionCount: 3,
      chapterCount: 133,
      kurals: buildCompleteMockDataset()
    });
    expect(report.isStructurallyValid).toBe(true);
    expect(report.isComplete).toBe(true);
    expect(report.summary.totalKurals).toBe(1330);
    expect(report.summary.kuralsWithBothAuthorisedCommentaries).toBe(1330);
    expect(report.summary.unauthorizedAuthorsFound).toBe(0);
  });

  it('marks dataset incomplete when commentaries await authorised import', () => {
    const kurals = buildCompleteMockDataset();
    kurals[0]!.explanations[0]!.textTa = null;
    kurals[0]!.explanations[0]!.status = 'AWAITING_AUTHORISED_IMPORT';
    kurals[0]!.explanations[0]!.rightsVerified = false;

    const report = validateContentDataset({
      sectionCount: 3,
      chapterCount: 133,
      kurals
    });
    expect(report.isStructurallyValid).toBe(true);
    expect(report.isComplete).toBe(false);
    expect(report.missingParimelazhagarNumbers).toEqual([1]);
    expect(report.summary.kuralsAwaitingImport).toBe(1);
  });

  it('requires CC BY-SA 4.0 share-alike for Parimelazhagar and header retention for Manakkudavar', () => {
    const kurals = buildCompleteMockDataset();
    kurals[0]!.explanations[0]!.shareAlikeRequired = false;
    kurals[1]!.explanations[1]!.headerRetained = false;

    const report = validateContentDataset({
      sectionCount: 3,
      chapterCount: 133,
      kurals
    });
    expect(report.isStructurallyValid).toBe(false);
    expect(report.isComplete).toBe(false);
    expect(report.issues.some((i) => i.code === 'MISSING_SHARE_ALIKE_FLAG' && i.kuralNumber === 1)).toBe(true);
    expect(report.issues.some((i) => i.code === 'MISSING_HEADER_RETENTION_FLAG' && i.kuralNumber === 2)).toBe(true);
  });

  it('rejects old removed authors and any third unauthorized commentary author', () => {
    const kurals = buildCompleteMockDataset();
    kurals[4]!.explanations.push({
      author: 'KALAIGNAR',
      textTa: 'Legacy author text',
      status: 'VERIFIED',
      rightsVerified: true
    });

    const report = validateContentDataset({
      sectionCount: 3,
      chapterCount: 133,
      kurals
    });
    expect(report.isStructurallyValid).toBe(false);
    expect(report.isComplete).toBe(false);
    expect(report.summary.unauthorizedAuthorsFound).toBe(1);
  });

  it('detects duplicate Kural numbers and wrong chapter associations', () => {
    const kurals = buildCompleteMockDataset();
    kurals[1] = { ...kurals[0]! }; // duplicate #1, missing #2
    kurals[9]!.chapterId = 2; // #10 should be chapter 1

    const report = validateContentDataset({
      sectionCount: 3,
      chapterCount: 133,
      kurals
    });
    expect(report.isStructurallyValid).toBe(false);
    expect(report.summary.duplicateKuralNumbers).toBe(1);
    expect(report.issues.some((i) => i.code === 'MISSING_KURAL_RECORD' && i.kuralNumber === 2)).toBe(true);
    expect(report.issues.some((i) => i.code === 'CHAPTER_ASSOCIATION_MISMATCH' && i.kuralNumber === 10)).toBe(true);
  });
});

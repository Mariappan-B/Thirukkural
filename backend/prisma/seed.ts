import 'dotenv/config';
import { ContentStatus, PrismaClient } from '#prisma';
import {
  AUTHORISED_AUTHORS,
  AUTHOR_LABELS,
  CHAPTERS,
  SECTIONS,
  TOTAL_KURALS,
  buildKuralSourceUrl,
  getChapterForKural
} from '../src/content/catalog.js';

const prisma = new PrismaClient();

/**
 * Seeds the canonical structural catalog of Thirukkural:
 * - 3 Sections (அறத்துப்பால், பொருட்பால், காமத்துப்பால்)
 * - 133 Chapters with exact Tamil titles & Kural ranges
 * - 1,330 Kural records mapped to their reference URLs
 * - 2 commentary slots per Kural (PARIMELAZHAGAR, MANAKKUDAVAR)
 *
 * IMPORTANT: Classical commentary text is NEVER fabricated.
 * All unimported couplets and commentaries remain explicitly marked as
 * AWAITING_AUTHORISED_IMPORT with canonical source attribution & licence metadata
 * until an authorised rights-verified bundle is imported via `npm run content:import`.
 */
async function main(): Promise<void> {
  console.log('Seeding Thirukkural structural catalog...');

  for (const section of SECTIONS) {
    await prisma.section.upsert({
      where: { id: section.id },
      update: {
        code: section.code,
        nameTa: section.nameTa,
        nameEn: section.nameEn,
        chapterCount: section.chapterCount,
        kuralCount: section.kuralCount,
        startKural: section.startKural,
        endKural: section.endKural
      },
      create: section
    });
  }

  for (const chapter of CHAPTERS) {
    await prisma.chapter.upsert({
      where: { number: chapter.number },
      update: {
        sectionId: chapter.sectionId,
        nameTa: chapter.nameTa,
        nameEn: chapter.nameEn,
        startKural: chapter.startKural,
        endKural: chapter.endKural
      },
      create: {
        id: chapter.number,
        number: chapter.number,
        sectionId: chapter.sectionId,
        nameTa: chapter.nameTa,
        nameEn: chapter.nameEn,
        startKural: chapter.startKural,
        endKural: chapter.endKural
      }
    });
  }

  const kuralRows = [];
  for (let number = 1; number <= TOTAL_KURALS; number++) {
    const chapter = getChapterForKural(number);
    kuralRows.push({
      id: number,
      number,
      sectionId: chapter.sectionId,
      chapterId: chapter.number,
      line1Ta: null,
      line2Ta: null,
      contentStatus: ContentStatus.AWAITING_AUTHORISED_IMPORT,
      sourceUrl: buildKuralSourceUrl(number),
      rightsVerified: false
    });
  }

  await prisma.kural.createMany({
    data: kuralRows,
    skipDuplicates: true
  });

  const explanationRows = [];
  for (let number = 1; number <= TOTAL_KURALS; number++) {
    for (const author of AUTHORISED_AUTHORS) {
      const meta = AUTHOR_LABELS[author];
      explanationRows.push({
        kuralId: number,
        author,
        textTa: null,
        status: ContentStatus.AWAITING_AUTHORISED_IMPORT,
        sourceName: meta.sourceName,
        sourceUrl: meta.sourceUrl,
        licenseName: meta.licenseName,
        licenseUrl: meta.licenseUrl,
        attributionText: meta.attributionText,
        shareAlikeRequired: meta.shareAlikeRequired,
        headerRetained: false,
        rightsVerified: false,
        licenseNote: meta.defaultLicenseNote
      });
    }
  }

  await prisma.explanation.createMany({
    data: explanationRows,
    skipDuplicates: true
  });

  console.log(
    `Seed complete: ${SECTIONS.length} sections, ${CHAPTERS.length} chapters, ${TOTAL_KURALS} Kural slots, ${explanationRows.length} commentary slots (awaiting authorised import).`
  );
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

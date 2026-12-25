/**
 * Official Algerian 1AS-ST Mathematics Textbook (ONPS) — 9 Chapters, 279 Pages
 * (السنة الأولى ثانوي — جذع مشترك علوم وتكنولوجيا)
 */

export interface Textbook1ASChapter {
  chapterNumber: number;
  titleAr: string;
  sectionAr: 'الأنشطة العددية والدوال والإحصاء' | 'الأنشطة الهندسية';
  startPage: number;
  endPage: number;
  introPageId: string;
  knowledgePageId: string;
  methodsPageId: string;
  exercisesPageId: string;
}

export const TEXTBOOK_1AS_CHAPTERS: Textbook1ASChapter[] = [
  {
    chapterNumber: 1,
    titleAr: 'الأعداد والحساب',
    sectionAr: 'الأنشطة العددية والدوال والإحصاء',
    startPage: 1,
    endPage: 24,
    introPageId: 'page-p001',
    knowledgePageId: 'page-p010',
    methodsPageId: 'page-p014',
    exercisesPageId: 'page-p018',
  },
  {
    chapterNumber: 2,
    titleAr: 'الترتيب - المجالات - القيمة المطلقة',
    sectionAr: 'الأنشطة العددية والدوال والإحصاء',
    startPage: 26,
    endPage: 48,
    introPageId: 'page-p026',
    knowledgePageId: 'page-p036',
    methodsPageId: 'page-p039',
    exercisesPageId: 'page-p043',
  },
  {
    chapterNumber: 3,
    titleAr: 'عموميات على الدوال',
    sectionAr: 'الأنشطة العددية والدوال والإحصاء',
    startPage: 49,
    endPage: 83,
    introPageId: 'page-p049',
    knowledgePageId: 'page-p063',
    methodsPageId: 'page-p069',
    exercisesPageId: 'page-p074',
  },
  {
    chapterNumber: 4,
    titleAr: 'الدّوال المرجعية',
    sectionAr: 'الأنشطة العددية والدوال والإحصاء',
    startPage: 84,
    endPage: 113,
    introPageId: 'page-p084',
    knowledgePageId: 'page-p092',
    methodsPageId: 'page-p101',
    exercisesPageId: 'page-p106',
  },
  {
    chapterNumber: 5,
    titleAr: 'المعادلات والمتراجحات',
    sectionAr: 'الأنشطة العددية والدوال والإحصاء',
    startPage: 114,
    endPage: 139,
    introPageId: 'page-p114',
    knowledgePageId: 'page-p125',
    methodsPageId: 'page-p129',
    exercisesPageId: 'page-p134',
  },
  {
    chapterNumber: 6,
    titleAr: 'الإحصاء',
    sectionAr: 'الأنشطة العددية والدوال والإحصاء',
    startPage: 141,
    endPage: 183,
    introPageId: 'page-p141',
    knowledgePageId: 'page-p150',
    methodsPageId: 'page-p166',
    exercisesPageId: 'page-p174',
  },
  {
    chapterNumber: 7,
    titleAr: 'الهندسة الفضائية',
    sectionAr: 'الأنشطة الهندسية',
    startPage: 185,
    endPage: 215,
    introPageId: 'page-p185',
    knowledgePageId: 'page-p188',
    methodsPageId: 'page-p195',
    exercisesPageId: 'page-p206',
  },
  {
    chapterNumber: 8,
    titleAr: 'الهندسة المستوية',
    sectionAr: 'الأنشطة الهندسية',
    startPage: 216,
    endPage: 251,
    introPageId: 'page-p216',
    knowledgePageId: 'page-p226',
    methodsPageId: 'page-p236',
    exercisesPageId: 'page-p242',
  },
  {
    chapterNumber: 9,
    titleAr: 'الحساب الشعاعي والهندسة التحليلية',
    sectionAr: 'الأنشطة الهندسية',
    startPage: 252,
    endPage: 279,
    introPageId: 'page-p252',
    knowledgePageId: 'page-p264',
    methodsPageId: 'page-p269',
    exercisesPageId: 'page-p274',
  },
];

export function normalizeTextbook1ASPageId(raw?: string | null): string {
  if (!raw) return 'page-cover';
  const clean = raw.trim().replace(/^#/, '');
  if (!clean) return 'page-cover';
  if (
    clean === 'page-cover' ||
    clean === 'page-preface-1' ||
    clean === 'page-preface-2' ||
    clean === 'page-preface-3' ||
    clean === 'page-sommaire' ||
    clean === 'page-toc'
  ) {
    return clean;
  }
  const m = clean.match(/^page-p0*(\d+)$/i);
  if (m) return `page-p${String(Number(m[1])).padStart(3, '0')}`;
  const numOnly = clean.match(/^p?0*(\d+)$/i);
  if (numOnly) return `page-p${String(Number(numOnly[1])).padStart(3, '0')}`;
  return clean;
}

export function resolve1ASChapterNumForPage(pageId?: string | null): number {
  const norm = normalizeTextbook1ASPageId(pageId);
  if (
    norm === 'page-cover' ||
    norm === 'page-preface-1' ||
    norm === 'page-preface-2' ||
    norm === 'page-preface-3' ||
    norm === 'page-sommaire' ||
    norm === 'page-toc'
  ) {
    return 0;
  }
  const m = norm.match(/^page-p0*(\d+)$/i);
  if (!m) return 1;
  const p = Number(m[1]);
  for (const ch of TEXTBOOK_1AS_CHAPTERS) {
    if (p >= ch.startPage && p <= ch.endPage) return ch.chapterNumber;
  }
  return 1;
}

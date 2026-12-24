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
    introPageId: 'page-p1',
    knowledgePageId: 'page-p6',
    methodsPageId: 'page-p14',
    exercisesPageId: 'page-p19',
  },
  {
    chapterNumber: 2,
    titleAr: 'الترتيب - المجالات - القيمة المطلقة',
    sectionAr: 'الأنشطة العددية والدوال والإحصاء',
    startPage: 25,
    endPage: 48,
    introPageId: 'page-p25',
    knowledgePageId: 'page-p30',
    methodsPageId: 'page-p39',
    exercisesPageId: 'page-p43',
  },
  {
    chapterNumber: 3,
    titleAr: 'عموميات على الدوال',
    sectionAr: 'الأنشطة العددية والدوال والإحصاء',
    startPage: 49,
    endPage: 82,
    introPageId: 'page-p49',
    knowledgePageId: 'page-p56',
    methodsPageId: 'page-p69',
    exercisesPageId: 'page-p74',
  },
  {
    chapterNumber: 4,
    titleAr: 'الدّوال المرجعية',
    sectionAr: 'الأنشطة العددية والدوال والإحصاء',
    startPage: 83,
    endPage: 112,
    introPageId: 'page-p83',
    knowledgePageId: 'page-p89',
    methodsPageId: 'page-p101',
    exercisesPageId: 'page-p106',
  },
  {
    chapterNumber: 5,
    titleAr: 'المعادلات والمتراجحات',
    sectionAr: 'الأنشطة العددية والدوال والإحصاء',
    startPage: 113,
    endPage: 140,
    introPageId: 'page-p113',
    knowledgePageId: 'page-p119',
    methodsPageId: 'page-p129',
    exercisesPageId: 'page-p134',
  },
  {
    chapterNumber: 6,
    titleAr: 'الإحصاء',
    sectionAr: 'الأنشطة العددية والدوال والإحصاء',
    startPage: 141,
    endPage: 184,
    introPageId: 'page-p141',
    knowledgePageId: 'page-p149',
    methodsPageId: 'page-p166',
    exercisesPageId: 'page-p174',
  },
  {
    chapterNumber: 7,
    titleAr: 'الهندسة الفضائية',
    sectionAr: 'الأنشطة الهندسية',
    startPage: 185,
    endPage: 212,
    introPageId: 'page-p185',
    knowledgePageId: 'page-p191',
    methodsPageId: 'page-p202',
    exercisesPageId: 'page-p206',
  },
  {
    chapterNumber: 8,
    titleAr: 'الهندسة المستوية',
    sectionAr: 'الأنشطة الهندسية',
    startPage: 213,
    endPage: 250,
    introPageId: 'page-p213',
    knowledgePageId: 'page-p221',
    methodsPageId: 'page-p236',
    exercisesPageId: 'page-p242',
  },
  {
    chapterNumber: 9,
    titleAr: 'الحساب الشعاعي والهندسة التحليلية',
    sectionAr: 'الأنشطة الهندسية',
    startPage: 251,
    endPage: 279,
    introPageId: 'page-p251',
    knowledgePageId: 'page-p257',
    methodsPageId: 'page-p269',
    exercisesPageId: 'page-p274',
  },
];

export function normalizeTextbook1ASPageId(raw?: string | null): string {
  if (!raw) return 'page-p1';
  const clean = raw.trim().replace(/^#/, '');
  if (!clean) return 'page-p1';
  if (clean === 'page-cover' || clean === 'page-toc') return clean;
  const m = clean.match(/^page-p0*(\d+)$/i);
  if (m) return `page-p${Number(m[1])}`;
  const numOnly = clean.match(/^p?0*(\d+)$/i);
  if (numOnly) return `page-p${Number(numOnly[1])}`;
  return clean;
}

export function resolve1ASChapterNumForPage(pageId?: string | null): number {
  const norm = normalizeTextbook1ASPageId(pageId);
  if (norm === 'page-cover' || norm === 'page-toc') return 0;
  const m = norm.match(/^page-p(\d+)$/i);
  if (!m) return 1;
  const p = Number(m[1]);
  for (const ch of TEXTBOOK_1AS_CHAPTERS) {
    if (p >= ch.startPage && p <= ch.endPage) return ch.chapterNumber;
  }
  return 1;
}

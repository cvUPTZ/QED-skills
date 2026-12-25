/**
 * Official Algerian 2AS Mathematics Textbook (ONPS) — 14 Chapters, 387 Pages
 * (السنة الثانية ثانوي — علوم تجريبية · رياضيات · تقني رياضي)
 */

export interface Textbook2ASChapter {
  chapterNumber: number;
  titleAr: string;
  sectionAr: 'الدوال والتحليل' | 'الهندسة المستوية والفضائية' | 'الإحصاء والاحتمالات';
  startPage: number;
  endPage: number;
  introPageId: string;
  activitiesPageId: string;
  lessonsPageId: string;
  guidedPageId: string;
  solvedPageId: string;
  practicalPageId: string;
  exercisesPageId: string;
}

export const TEXTBOOK_2AS_CHAPTERS: Textbook2ASChapter[] = [
  {
    chapterNumber: 1,
    titleAr: 'الدوال العددية',
    sectionAr: 'الدوال والتحليل',
    startPage: 7,
    endPage: 34,
    introPageId: 'page-p007',
    activitiesPageId: 'page-p008',
    lessonsPageId: 'page-p010',
    guidedPageId: 'page-p020',
    solvedPageId: 'page-p022',
    practicalPageId: 'page-p024',
    exercisesPageId: 'page-p026',
  },
  {
    chapterNumber: 2,
    titleAr: 'الدوال كثيرات الحدود',
    sectionAr: 'الدوال والتحليل',
    startPage: 35,
    endPage: 60,
    introPageId: 'page-p035',
    activitiesPageId: 'page-p036',
    lessonsPageId: 'page-p038',
    guidedPageId: 'page-p046',
    solvedPageId: 'page-p048',
    practicalPageId: 'page-p050',
    exercisesPageId: 'page-p052',
  },
  {
    chapterNumber: 3,
    titleAr: 'الاشتقاقية',
    sectionAr: 'الدوال والتحليل',
    startPage: 61,
    endPage: 90,
    introPageId: 'page-p061',
    activitiesPageId: 'page-p062',
    lessonsPageId: 'page-p064',
    guidedPageId: 'page-p076',
    solvedPageId: 'page-p078',
    practicalPageId: 'page-p080',
    exercisesPageId: 'page-p082',
  },
  {
    chapterNumber: 4,
    titleAr: 'تطبيقات الاشتقاقية',
    sectionAr: 'الدوال والتحليل',
    startPage: 91,
    endPage: 108,
    introPageId: 'page-p091',
    activitiesPageId: 'page-p092',
    lessonsPageId: 'page-p094',
    guidedPageId: 'page-p098',
    solvedPageId: 'page-p100',
    practicalPageId: 'page-p102',
    exercisesPageId: 'page-p103',
  },
  {
    chapterNumber: 5,
    titleAr: 'النهايات',
    sectionAr: 'الدوال والتحليل',
    startPage: 109,
    endPage: 142,
    introPageId: 'page-p109',
    activitiesPageId: 'page-p110',
    lessonsPageId: 'page-p112',
    guidedPageId: 'page-p126',
    solvedPageId: 'page-p128',
    practicalPageId: 'page-p130',
    exercisesPageId: 'page-p131',
  },
  {
    chapterNumber: 6,
    titleAr: 'المتتاليات العددية',
    sectionAr: 'الدوال والتحليل',
    startPage: 143,
    endPage: 176,
    introPageId: 'page-p143',
    activitiesPageId: 'page-p144',
    lessonsPageId: 'page-p146',
    guidedPageId: 'page-p158',
    solvedPageId: 'page-p160',
    practicalPageId: 'page-p162',
    exercisesPageId: 'page-p166',
  },
  {
    chapterNumber: 7,
    titleAr: 'المرجح في المستوي',
    sectionAr: 'الهندسة المستوية والفضائية',
    startPage: 177,
    endPage: 208,
    introPageId: 'page-p177',
    activitiesPageId: 'page-p178',
    lessonsPageId: 'page-p180',
    guidedPageId: 'page-p188',
    solvedPageId: 'page-p190',
    practicalPageId: 'page-p192',
    exercisesPageId: 'page-p193',
  },
  {
    chapterNumber: 8,
    titleAr: 'الزوايا الموجّهة',
    sectionAr: 'الهندسة المستوية والفضائية',
    startPage: 209,
    endPage: 236,
    introPageId: 'page-p209',
    activitiesPageId: 'page-p210',
    lessonsPageId: 'page-p212',
    guidedPageId: 'page-p222',
    solvedPageId: 'page-p224',
    practicalPageId: 'page-p226',
    exercisesPageId: 'page-p227',
  },
  {
    chapterNumber: 9,
    titleAr: 'المقاطع المستوية — الأشعة في الفضاء',
    sectionAr: 'الهندسة المستوية والفضائية',
    startPage: 237,
    endPage: 258,
    introPageId: 'page-p237',
    activitiesPageId: 'page-p238',
    lessonsPageId: 'page-p240',
    guidedPageId: 'page-p248',
    solvedPageId: 'page-p250',
    practicalPageId: 'page-p252',
    exercisesPageId: 'page-p253',
  },
  {
    chapterNumber: 10,
    titleAr: 'التعليم في الفضاء',
    sectionAr: 'الهندسة المستوية والفضائية',
    startPage: 259,
    endPage: 278,
    introPageId: 'page-p259',
    activitiesPageId: 'page-p260',
    lessonsPageId: 'page-p262',
    guidedPageId: 'page-p268',
    solvedPageId: 'page-p270',
    practicalPageId: 'page-p270',
    exercisesPageId: 'page-p272',
  },
  {
    chapterNumber: 11,
    titleAr: 'الجداء السلمي',
    sectionAr: 'الهندسة المستوية والفضائية',
    startPage: 279,
    endPage: 310,
    introPageId: 'page-p279',
    activitiesPageId: 'page-p280',
    lessonsPageId: 'page-p282',
    guidedPageId: 'page-p292',
    solvedPageId: 'page-p294',
    practicalPageId: 'page-p296',
    exercisesPageId: 'page-p298',
  },
  {
    chapterNumber: 12,
    titleAr: 'التحويلات النقطية في المستوي (التحاكي)',
    sectionAr: 'الهندسة المستوية والفضائية',
    startPage: 311,
    endPage: 336,
    introPageId: 'page-p311',
    activitiesPageId: 'page-p312',
    lessonsPageId: 'page-p314',
    guidedPageId: 'page-p320',
    solvedPageId: 'page-p322',
    practicalPageId: 'page-p324',
    exercisesPageId: 'page-p327',
  },
  {
    chapterNumber: 13,
    titleAr: 'الإحصاء',
    sectionAr: 'الإحصاء والاحتمالات',
    startPage: 337,
    endPage: 366,
    introPageId: 'page-p337',
    activitiesPageId: 'page-p338',
    lessonsPageId: 'page-p340',
    guidedPageId: 'page-p350',
    solvedPageId: 'page-p352',
    practicalPageId: 'page-p354',
    exercisesPageId: 'page-p359',
  },
  {
    chapterNumber: 14,
    titleAr: 'الاحتمالات',
    sectionAr: 'الإحصاء والاحتمالات',
    startPage: 367,
    endPage: 387,
    introPageId: 'page-p367',
    activitiesPageId: 'page-p368',
    lessonsPageId: 'page-p370',
    guidedPageId: 'page-p378',
    solvedPageId: 'page-p380',
    practicalPageId: 'page-p382',
    exercisesPageId: 'page-p385',
  },
];

export function normalizeTextbook2ASPageId(pageId?: string): string {
  if (!pageId) return 'page-cover';
  const clean = pageId.trim();
  if (
    clean === 'page-cover' ||
    clean === 'page-title' ||
    clean === 'page-intro' ||
    clean === 'page-guide' ||
    clean === 'page-toc' ||
    clean === 'page-toc-1' ||
    clean === 'page-toc-2'
  ) {
    return clean === 'page-toc' ? 'page-toc-1' : clean;
  }
  const m = clean.match(/^(?:page-)?p?(\d{1,3})$/i);
  if (m) {
    const n = Number(m[1]);
    if (n >= 7 && n <= 387) return `page-p${String(n).padStart(3, '0')}`;
  }
  return 'page-cover';
}

export function resolve2ASChapterNumForPage(pageId?: string): number {
  const norm = normalizeTextbook2ASPageId(pageId);
  if (
    norm === 'page-cover' ||
    norm === 'page-title' ||
    norm === 'page-intro' ||
    norm === 'page-guide' ||
    norm === 'page-toc-1' ||
    norm === 'page-toc-2'
  ) {
    return 0;
  }
  const m = norm.match(/^page-p(\d{3})$/);
  if (!m) return 0;
  const num = Number(m[1]);
  for (const ch of TEXTBOOK_2AS_CHAPTERS) {
    if (num >= ch.startPage && num <= ch.endPage) return ch.chapterNumber;
  }
  return 1;
}

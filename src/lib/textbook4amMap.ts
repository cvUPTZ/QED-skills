// Canonical bidirectional mapping between QED 4AM skills (diagnostic_runner.json)
// and the Algerian 4AM Digital Textbook (14 chapters, 170 A4 pages in /textbook-4am/).

export interface Textbook4AMChapter {
  chapterNumber: number;
  titleAr: string;
  sectionAr: 'الأنشطة العددية وتنظيم المعطيات' | 'الأنشطة الهندسية';
  startPage: number;
  endPage: number;
  introPageId: string;
  knowledgePageId: string;
  methodsPageId: string;
  exercisesPageId: string;
  checkPageId: string;
  skillIds: string[];
  unitNumbers: number[];
}

export interface Textbook4AMSkillRef {
  skillId: string;
  chapterNumber: number;
  chapterTitleAr: string;
  introPageId: string;
  introPageNumber: number;
  methodsPageId: string;
  methodsPageNumber: number;
  exercisesPageId: string;
  exercisesPageNumber: number;
  checkPageId: string;
  checkPageNumber: number;
  shortLabelAr: string;
}

export const TEXTBOOK_4AM_CHAPTERS: Textbook4AMChapter[] = [
  {
    chapterNumber: 1,
    titleAr: 'الأعداد الطبيعية والأعداد الناطقة',
    sectionAr: 'الأنشطة العددية وتنظيم المعطيات',
    startPage: 7,
    endPage: 18,
    introPageId: 'page-p07',
    knowledgePageId: 'page-p10',
    methodsPageId: 'page-p11',
    exercisesPageId: 'page-p14',
    checkPageId: 'page-p16',
    skillIds: ['4AM-001'],
    unitNumbers: [1],
  },
  {
    chapterNumber: 2,
    titleAr: 'الحساب على الجذور',
    sectionAr: 'الأنشطة العددية وتنظيم المعطيات',
    startPage: 19,
    endPage: 30,
    introPageId: 'page-p19',
    knowledgePageId: 'page-p22',
    methodsPageId: 'page-p23',
    exercisesPageId: 'page-p26',
    checkPageId: 'page-p28',
    skillIds: ['4AM-002', '4AM-003'],
    unitNumbers: [1],
  },
  {
    chapterNumber: 3,
    titleAr: 'الحساب الحرفي',
    sectionAr: 'الأنشطة العددية وتنظيم المعطيات',
    startPage: 31,
    endPage: 42,
    introPageId: 'page-p31',
    knowledgePageId: 'page-p34',
    methodsPageId: 'page-p35',
    exercisesPageId: 'page-p37',
    checkPageId: 'page-p40',
    skillIds: ['4AM-006'],
    unitNumbers: [3],
  },
  {
    chapterNumber: 4,
    titleAr: 'المعادلات والمتراجحات من الدرجة الأولى بمجهول واحد',
    sectionAr: 'الأنشطة العددية وتنظيم المعطيات',
    startPage: 43,
    endPage: 54,
    introPageId: 'page-p43',
    knowledgePageId: 'page-p46',
    methodsPageId: 'page-p47',
    exercisesPageId: 'page-p50',
    checkPageId: 'page-p52',
    skillIds: ['4AM-007'],
    unitNumbers: [3],
  },
  {
    chapterNumber: 5,
    titleAr: 'جمل معادلتين من الدرجة الأولى بمجهولين',
    sectionAr: 'الأنشطة العددية وتنظيم المعطيات',
    startPage: 55,
    endPage: 64,
    introPageId: 'page-p55',
    knowledgePageId: 'page-p58',
    methodsPageId: 'page-p59',
    exercisesPageId: 'page-p60',
    checkPageId: 'page-p62',
    skillIds: ['4AM-010'],
    unitNumbers: [5],
  },
  {
    chapterNumber: 6,
    titleAr: 'الدالة الخطية والتناسبية',
    sectionAr: 'الأنشطة العددية وتنظيم المعطيات',
    startPage: 65,
    endPage: 76,
    introPageId: 'page-p65',
    knowledgePageId: 'page-p68',
    methodsPageId: 'page-p69',
    exercisesPageId: 'page-p72',
    checkPageId: 'page-p74',
    skillIds: ['4AM-011'],
    unitNumbers: [5],
  },
  {
    chapterNumber: 7,
    titleAr: 'الدالة التآلفية',
    sectionAr: 'الأنشطة العددية وتنظيم المعطيات',
    startPage: 77,
    endPage: 90,
    introPageId: 'page-p77',
    knowledgePageId: 'page-p80',
    methodsPageId: 'page-p81',
    exercisesPageId: 'page-p86',
    checkPageId: 'page-p88',
    skillIds: ['4AM-012', '4AM-017'],
    unitNumbers: [5, 7],
  },
  {
    chapterNumber: 8,
    titleAr: 'الإحصاء',
    sectionAr: 'الأنشطة العددية وتنظيم المعطيات',
    startPage: 91,
    endPage: 102,
    introPageId: 'page-p91',
    knowledgePageId: 'page-p94',
    methodsPageId: 'page-p95',
    exercisesPageId: 'page-p98',
    checkPageId: 'page-p100',
    skillIds: ['4AM-015', '4AM-016'],
    unitNumbers: [7],
  },
  {
    chapterNumber: 9,
    titleAr: 'خاصية طالس',
    sectionAr: 'الأنشطة الهندسية',
    startPage: 103,
    endPage: 114,
    introPageId: 'page-p103',
    knowledgePageId: 'page-p106',
    methodsPageId: 'page-p107',
    exercisesPageId: 'page-p110',
    checkPageId: 'page-p112',
    skillIds: ['4AM-004'],
    unitNumbers: [2],
  },
  {
    chapterNumber: 10,
    titleAr: 'حساب المثلثات في المثلث القائم',
    sectionAr: 'الأنشطة الهندسية',
    startPage: 115,
    endPage: 126,
    introPageId: 'page-p115',
    knowledgePageId: 'page-p118',
    methodsPageId: 'page-p119',
    exercisesPageId: 'page-p122',
    checkPageId: 'page-p124',
    skillIds: ['4AM-005'],
    unitNumbers: [2],
  },
  {
    chapterNumber: 11,
    titleAr: 'الأشعة والانسحاب',
    sectionAr: 'الأنشطة الهندسية',
    startPage: 127,
    endPage: 138,
    introPageId: 'page-p127',
    knowledgePageId: 'page-p130',
    methodsPageId: 'page-p131',
    exercisesPageId: 'page-p134',
    checkPageId: 'page-p136',
    skillIds: ['4AM-008'],
    unitNumbers: [4],
  },
  {
    chapterNumber: 12,
    titleAr: 'الأشعة في معلم',
    sectionAr: 'الأنشطة الهندسية',
    startPage: 139,
    endPage: 150,
    introPageId: 'page-p139',
    knowledgePageId: 'page-p142',
    methodsPageId: 'page-p143',
    exercisesPageId: 'page-p146',
    checkPageId: 'page-p148',
    skillIds: ['4AM-009'],
    unitNumbers: [4],
  },
  {
    chapterNumber: 13,
    titleAr: 'الدوران — الزوايا والمضلعات المنتظمة',
    sectionAr: 'الأنشطة الهندسية',
    startPage: 151,
    endPage: 162,
    introPageId: 'page-p151',
    knowledgePageId: 'page-p154',
    methodsPageId: 'page-p155',
    exercisesPageId: 'page-p158',
    checkPageId: 'page-p160',
    skillIds: ['4AM-013'],
    unitNumbers: [6],
  },
  {
    chapterNumber: 14,
    titleAr: 'الهندسة في الفضاء',
    sectionAr: 'الأنشطة الهندسية',
    startPage: 163,
    endPage: 174,
    introPageId: 'page-p163',
    knowledgePageId: 'page-p166',
    methodsPageId: 'page-p167',
    exercisesPageId: 'page-p172',
    checkPageId: 'page-p174',
    skillIds: ['4AM-014'],
    unitNumbers: [6],
  },
];

export const TEXTBOOK_4AM_BY_SKILL: Record<string, Textbook4AMSkillRef> = {
  '4AM-001': {
    skillId: '4AM-001',
    chapterNumber: 1,
    chapterTitleAr: 'الأعداد الطبيعية والأعداد الناطقة',
    introPageId: 'page-p07',
    introPageNumber: 7,
    methodsPageId: 'page-p11',
    methodsPageNumber: 11,
    exercisesPageId: 'page-p14',
    exercisesPageNumber: 14,
    checkPageId: 'page-p16',
    checkPageNumber: 16,
    shortLabelAr: 'الباب 1 · ص 10–16 (PGCD والاختزال)',
  },
  '4AM-002': {
    skillId: '4AM-002',
    chapterNumber: 2,
    chapterTitleAr: 'الحساب على الجذور',
    introPageId: 'page-p19',
    introPageNumber: 19,
    methodsPageId: 'page-p23',
    methodsPageNumber: 23,
    exercisesPageId: 'page-p26',
    exercisesPageNumber: 26,
    checkPageId: 'page-p28',
    checkPageNumber: 28,
    shortLabelAr: 'الباب 2 · ص 22–26 (المعادلة x² = a والجذر التربيعي)',
  },
  '4AM-003': {
    skillId: '4AM-003',
    chapterNumber: 2,
    chapterTitleAr: 'الحساب على الجذور',
    introPageId: 'page-p19',
    introPageNumber: 19,
    methodsPageId: 'page-p25',
    methodsPageNumber: 25,
    exercisesPageId: 'page-p27',
    exercisesPageNumber: 27,
    checkPageId: 'page-p28',
    checkPageNumber: 28,
    shortLabelAr: 'الباب 2 · ص 24–28 (تبسيط a√b وتنطيق المقام)',
  },
  '4AM-004': {
    skillId: '4AM-004',
    chapterNumber: 9,
    chapterTitleAr: 'خاصية طالس',
    introPageId: 'page-p103',
    introPageNumber: 103,
    methodsPageId: 'page-p107',
    methodsPageNumber: 107,
    exercisesPageId: 'page-p110',
    exercisesPageNumber: 110,
    checkPageId: 'page-p112',
    checkPageNumber: 112,
    shortLabelAr: 'الباب 9 · ص 106–112 (خاصية طالس وعكسها)',
  },
  '4AM-005': {
    skillId: '4AM-005',
    chapterNumber: 10,
    chapterTitleAr: 'حساب المثلثات في المثلث القائم',
    introPageId: 'page-p115',
    introPageNumber: 115,
    methodsPageId: 'page-p119',
    methodsPageNumber: 119,
    exercisesPageId: 'page-p122',
    exercisesPageNumber: 122,
    checkPageId: 'page-p124',
    checkPageNumber: 124,
    shortLabelAr: 'الباب 10 · ص 118–124 (النسب المثلثية)',
  },
  '4AM-006': {
    skillId: '4AM-006',
    chapterNumber: 3,
    chapterTitleAr: 'الحساب الحرفي',
    introPageId: 'page-p31',
    introPageNumber: 31,
    methodsPageId: 'page-p35',
    methodsPageNumber: 35,
    exercisesPageId: 'page-p37',
    exercisesPageNumber: 37,
    checkPageId: 'page-p40',
    checkPageNumber: 40,
    shortLabelAr: 'الباب 3 · ص 34–40 (المتطابقات الشهيرة والتحليل)',
  },
  '4AM-007': {
    skillId: '4AM-007',
    chapterNumber: 4,
    chapterTitleAr: 'المعادلات والمتراجحات',
    introPageId: 'page-p43',
    introPageNumber: 43,
    methodsPageId: 'page-p47',
    methodsPageNumber: 47,
    exercisesPageId: 'page-p50',
    exercisesPageNumber: 50,
    checkPageId: 'page-p52',
    checkPageNumber: 52,
    shortLabelAr: 'الباب 4 · ص 46–52 (الجداء المعدوم والمتراجحات)',
  },
  '4AM-008': {
    skillId: '4AM-008',
    chapterNumber: 11,
    chapterTitleAr: 'الأشعة والانسحاب',
    introPageId: 'page-p127',
    introPageNumber: 127,
    methodsPageId: 'page-p131',
    methodsPageNumber: 131,
    exercisesPageId: 'page-p134',
    exercisesPageNumber: 134,
    checkPageId: 'page-p136',
    checkPageNumber: 136,
    shortLabelAr: 'الباب 11 · ص 130–136 (الأشعة وعلاقة شال)',
  },
  '4AM-009': {
    skillId: '4AM-009',
    chapterNumber: 12,
    chapterTitleAr: 'الأشعة في معلم',
    introPageId: 'page-p139',
    introPageNumber: 139,
    methodsPageId: 'page-p143',
    methodsPageNumber: 143,
    exercisesPageId: 'page-p146',
    exercisesPageNumber: 146,
    checkPageId: 'page-p148',
    checkPageNumber: 148,
    shortLabelAr: 'الباب 12 · ص 142–148 (المركبات والمنتصف والمسافة)',
  },
  '4AM-010': {
    skillId: '4AM-010',
    chapterNumber: 5,
    chapterTitleAr: 'جمل معادلتين من الدرجة الأولى بمجهولين',
    introPageId: 'page-p55',
    introPageNumber: 55,
    methodsPageId: 'page-p59',
    methodsPageNumber: 59,
    exercisesPageId: 'page-p60',
    exercisesPageNumber: 60,
    checkPageId: 'page-p62',
    checkPageNumber: 62,
    shortLabelAr: 'الباب 5 · ص 58–62 (جمل معادلتين وترييض مشكلات)',
  },
  '4AM-011': {
    skillId: '4AM-011',
    chapterNumber: 6,
    chapterTitleAr: 'الدالة الخطية والتناسبية',
    introPageId: 'page-p65',
    introPageNumber: 65,
    methodsPageId: 'page-p69',
    methodsPageNumber: 69,
    exercisesPageId: 'page-p72',
    exercisesPageNumber: 72,
    checkPageId: 'page-p74',
    checkPageNumber: 74,
    shortLabelAr: 'الباب 6 · ص 68–74 (الدالة الخطية والنسبة المئوية)',
  },
  '4AM-012': {
    skillId: '4AM-012',
    chapterNumber: 7,
    chapterTitleAr: 'الدالة التآلفية',
    introPageId: 'page-p77',
    introPageNumber: 77,
    methodsPageId: 'page-p81',
    methodsPageNumber: 81,
    exercisesPageId: 'page-p86',
    exercisesPageNumber: 86,
    checkPageId: 'page-p88',
    checkPageNumber: 88,
    shortLabelAr: 'الباب 7 · ص 80–88 (الدالة التآلفية ومقارنة صيغتين)',
  },
  '4AM-013': {
    skillId: '4AM-013',
    chapterNumber: 13,
    chapterTitleAr: 'الدوران — الزوايا والمضلعات المنتظمة',
    introPageId: 'page-p151',
    introPageNumber: 151,
    methodsPageId: 'page-p155',
    methodsPageNumber: 155,
    exercisesPageId: 'page-p158',
    exercisesPageNumber: 158,
    checkPageId: 'page-p160',
    checkPageNumber: 160,
    shortLabelAr: 'الباب 13 · ص 154–160 (الدوران والزوايا والمضلعات)',
  },
  '4AM-014': {
    skillId: '4AM-014',
    chapterNumber: 14,
    chapterTitleAr: 'الهندسة في الفضاء',
    introPageId: 'page-p163',
    introPageNumber: 163,
    methodsPageId: 'page-p167',
    methodsPageNumber: 167,
    exercisesPageId: 'page-p172',
    exercisesPageNumber: 172,
    checkPageId: 'page-p174',
    checkPageNumber: 174,
    shortLabelAr: 'الباب 14 · ص 166–174 (الكرة والجلة والمقاطع والتكبير)',
  },
  '4AM-015': {
    skillId: '4AM-015',
    chapterNumber: 8,
    chapterTitleAr: 'الإحصاء',
    introPageId: 'page-p91',
    introPageNumber: 91,
    methodsPageId: 'page-p95',
    methodsPageNumber: 95,
    exercisesPageId: 'page-p98',
    exercisesPageNumber: 98,
    checkPageId: 'page-p100',
    checkPageNumber: 100,
    shortLabelAr: 'الباب 8 · ص 94–98 (التكرار والتواتر المجمع)',
  },
  '4AM-016': {
    skillId: '4AM-016',
    chapterNumber: 8,
    chapterTitleAr: 'الإحصاء',
    introPageId: 'page-p91',
    introPageNumber: 91,
    methodsPageId: 'page-p97',
    methodsPageNumber: 97,
    exercisesPageId: 'page-p99',
    exercisesPageNumber: 99,
    checkPageId: 'page-p100',
    checkPageNumber: 100,
    shortLabelAr: 'الباب 8 · ص 96–100 (الوسيط والمدى والمتوسط)',
  },
  '4AM-017': {
    skillId: '4AM-017',
    chapterNumber: 7,
    chapterTitleAr: 'الوضعيات الإدماجية الشاملة (BEM)',
    introPageId: 'page-p88',
    introPageNumber: 88,
    methodsPageId: 'page-p88',
    methodsPageNumber: 88,
    exercisesPageId: 'page-p112',
    exercisesPageNumber: 112,
    checkPageId: 'page-p174',
    checkPageNumber: 174,
    shortLabelAr: 'وضعيات إدماجية (BEM) · ص 88، ص 112، ص 174',
  },
};

export function getTextbook4amRefForSkill(skillId?: string | null): Textbook4AMSkillRef | null {
  if (!skillId) return null;
  return TEXTBOOK_4AM_BY_SKILL[skillId.trim().toUpperCase()] ?? null;
}

export function inferTextbook4amRefFromText(
  track: string | undefined,
  titleAr?: string,
  unit?: number
): Textbook4AMSkillRef | null {
  if (track !== '4AM') return null;
  const t = (titleAr || '').toLowerCase();

  if (t.includes('pgcd') || t.includes('إقليدس') || t.includes('اختزال') || t.includes('قاسم')) {
    return TEXTBOOK_4AM_BY_SKILL['4AM-001'];
  }
  if (t.includes('x²') || t.includes('غير الناطقة') || t.includes('المعادلة')) {
    if (t.includes('جذر') || t.includes('x²') || t.includes('ناطقة')) {
      return TEXTBOOK_4AM_BY_SKILL['4AM-002'];
    }
  }
  if (t.includes('a√b') || t.includes('تنطيق') || t.includes('جذر') || t.includes('الجذور')) {
    return TEXTBOOK_4AM_BY_SKILL['4AM-003'];
  }
  if (t.includes('طالس') || t.includes('الفراشة')) {
    return TEXTBOOK_4AM_BY_SKILL['4AM-004'];
  }
  if (t.includes('مثلثي') || t.includes('sin') || t.includes('cos') || t.includes('tan')) {
    return TEXTBOOK_4AM_BY_SKILL['4AM-005'];
  }
  if (t.includes('متطابقات') || t.includes('النشر') || t.includes('التحليل') || t.includes('حرفي')) {
    return TEXTBOOK_4AM_BY_SKILL['4AM-006'];
  }
  if (t.includes('جداء') || t.includes('متراجح')) {
    return TEXTBOOK_4AM_BY_SKILL['4AM-007'];
  }
  if (t.includes('شال') || t.includes('انسحاب') || t.includes('تساوي شعاع')) {
    return TEXTBOOK_4AM_BY_SKILL['4AM-008'];
  }
  if (t.includes('مركبتي') || t.includes('معلم') || t.includes('منتصف') || t.includes('مسافة')) {
    return TEXTBOOK_4AM_BY_SKILL['4AM-009'];
  }
  if (t.includes('جملة') || t.includes('ترييض')) {
    return TEXTBOOK_4AM_BY_SKILL['4AM-010'];
  }
  if (t.includes('خطية') || t.includes('تناسبية') || t.includes('نسبة مئوية')) {
    return TEXTBOOK_4AM_BY_SKILL['4AM-011'];
  }
  if (t.includes('تآلفية') || t.includes('صيغتين')) {
    return TEXTBOOK_4AM_BY_SKILL['4AM-012'];
  }
  if (t.includes('دوران') || t.includes('محيطية') || t.includes('مضلع')) {
    return TEXTBOOK_4AM_BY_SKILL['4AM-013'];
  }
  if (t.includes('كرة') || t.includes('جلة') || t.includes('فضاء') || t.includes('مقطع') || t.includes('تكبير')) {
    return TEXTBOOK_4AM_BY_SKILL['4AM-014'];
  }
  if (t.includes('تكرار') || t.includes('تواتر')) {
    return TEXTBOOK_4AM_BY_SKILL['4AM-015'];
  }
  if (t.includes('وسيط') || t.includes('مدى') || t.includes('إحصا')) {
    return TEXTBOOK_4AM_BY_SKILL['4AM-016'];
  }
  if (t.includes('إدماجية') || t.includes('bem')) {
    return TEXTBOOK_4AM_BY_SKILL['4AM-017'];
  }

  // Fallback by unit number
  const byUnit = TEXTBOOK_4AM_CHAPTERS.find((c) => unit && c.unitNumbers.includes(unit));
  if (byUnit && byUnit.skillIds[0]) {
    return TEXTBOOK_4AM_BY_SKILL[byUnit.skillIds[0]] ?? null;
  }
  return null;
}

export function normalizeTextbookPageId(raw?: string | null): string {
  if (!raw) return 'page-cover';
  const clean = raw.trim().replace(/^#/, '');
  if (!clean) return 'page-cover';
  if (clean.startsWith('page-')) return clean;
  if (/^p\d+$/i.test(clean)) return `page-${clean.toLowerCase()}`;
  if (/^\d+$/.test(clean)) {
    const padded = clean.length === 1 ? `0${clean}` : clean;
    return `page-p${padded}`;
  }
  return clean;
}

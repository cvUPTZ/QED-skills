import primaryFourLayerRaw from '../data/primaryFourLayer.json';
import primaryRemediationRaw from '../data/primaryRemediation.json';
import { GRADE_LABELS_AR, NODE_BY_ID, StreamCode } from './curriculum';
import { DEFAULT_DECORTIQUEUR_EXERCISES, stripHtml } from './decortiqueur';

export const VALID_QA_STATES = [
  'draft',
  'mathematically-checked',
  'mapping-reviewed',
  'teacher-reviewed',
  'approved',
  'published',
  'rejected',
  'retired',
] as const;

export type QAState = (typeof VALID_QA_STATES)[number];

export const QA_STATE_LABELS_AR: Record<QAState, string> = {
  draft: 'مسودة',
  'mathematically-checked': 'مدقّق رياضياً',
  'mapping-reviewed': 'مدقّق الربط',
  'teacher-reviewed': 'مُراجَع من الأستاذ',
  approved: 'مُعتمَد للنشر',
  published: 'منشور للتلاميذ',
  rejected: 'مرفوض',
  retired: 'مُؤرشَف',
};

export interface QAChecklist {
  math_ok: boolean;
  mapping_ok: boolean;
  rubric_ok: boolean;
  language_ok: boolean;
}

export interface QAReviewMeta {
  reviewer: string;
  reviewed_at: string;
  notes: string;
  checklist: QAChecklist;
}

export interface ExerciseStep {
  step_id: string;
  order: number;
  depends_on_steps: string[];
  step_skills: string[];
  gate: QAState;
}

export interface BankItem {
  id: string;
  grade: string;
  stream: StreamCode;
  unit_code: string;
  unit_title: string;
  source_bank: string;
  domain: 'DOM-NUM' | 'DOM-GEO' | 'DOM-MEA' | 'DOM-DAT';
  diff: 'low' | 'medium' | 'high';
  gate: QAState;
  prompt: string;
  expected: string;
  skills: string[];
  steps: ExerciseStep[];
  distractor_note?: string;
  rubric?: Record<string, string | number>;
  points_official?: number;
  sympy_verified?: boolean;
  qa_review?: QAReviewMeta;
}

export interface QAOverride {
  gate: QAState;
  reviewer: string;
  reviewed_at: string;
  notes: string;
  checklist: QAChecklist;
  verified_expected?: string;
}

export interface QAAuditLogEntry {
  timestamp: string;
  item_id: string;
  grade: string;
  from_state: QAState;
  to_state: QAState;
  reviewer: string;
  notes: string;
  checklist: QAChecklist;
}

const OVERRIDES_KEY = 'qed_qa_overrides_v1';
const AUDIT_LOG_KEY = 'qed_qa_audit_log_v1';

/**
 * Curated, mathematically verified published K-12 Algerian exam bank
 * covering 1AP..3AS (including all 5 BAC streams) so Exam Generator & QA Review
 * operate across every grade immediately out of the box.
 */
const CURATED_PUBLISHED_BANK: BankItem[] = [
  // --- 1AP ---
  {
    id: 'QED-1AP-001',
    grade: '1AP',
    stream: 'ALL',
    unit_code: '1AP-U1',
    unit_title: 'الأعداد إلى 10 والعدّ',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-NUM',
    diff: 'low',
    gate: 'published',
    prompt: 'عدّ القريصات في كل علبة ثم اكتب العدد المناسب: علبة أ بها \\(6\\) قريصات، علبة ب بها \\(9\\) قريصات، علبة ج فارغة.',
    expected: 'العلبة أ: \\(6\\) · العلبة ب: \\(9\\) · العلبة ج: \\(0\\).',
    skills: ['1AP-001', '1AP-002'],
    steps: [],
    distractor_note: 'كتابة \\(1\\) بدل \\(0\\) للعلبة الفارغة يدل على عدم تمثل مفهوم الصفر.',
    sympy_verified: true,
  },
  {
    id: 'QED-1AP-002',
    grade: '1AP',
    stream: 'ALL',
    unit_code: '1AP-U1',
    unit_title: 'الإكمال والجمع إلى 10',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-NUM',
    diff: 'medium',
    gate: 'published',
    prompt: 'في الصندوق \\(4\\) قريصات، نريد أن يصبح العدد \\(9\\). كم قريصة نضيف؟ احسب \\(4 + 5\\) و \\(7 + 3\\).',
    expected: 'نضيف \\(5\\) قريصات (\\(4+5=9\\)) · \\(7+3=10\\).',
    skills: ['1AP-005', '1AP-010'],
    steps: [],
    distractor_note: 'إضافة \\(9\\) قريصات بدل \\(5\\) تكشف عدم العدّ التصاعدي انطلاقاً من الموجود.',
    sympy_verified: true,
  },
  {
    id: 'QED-1AP-003',
    grade: '1AP',
    stream: 'ALL',
    unit_code: '1AP-U2',
    unit_title: 'التموضع في الفضاء والمقارنة',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-GEO',
    diff: 'low',
    gate: 'published',
    prompt: 'رتّب الأعداد الآتية من الأصغر إلى الأكبر: \\(8, 3, 10, 0, 5\\)، ثم عيّن الكرة التي تقع فوق الطاولة والكتاب الذي تحتها.',
    expected: 'الترتيب التصاعدي: \\(0 < 3 < 5 < 8 < 10\\).',
    skills: ['1AP-006', '1AP-007'],
    steps: [],
    sympy_verified: true,
  },
  {
    id: 'QED-1AP-004',
    grade: '1AP',
    stream: 'ALL',
    unit_code: '1AP-U3',
    unit_title: 'الوضعية الإدماجية البسيطة',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-NUM',
    diff: 'high',
    gate: 'published',
    prompt: 'الوضعية الإدماجية: لدى أمين \\(5\\) كريات حمراء وأهداه صديقه \\(3\\) كريات زرقاء. كم كرية صار عند أمين؟',
    expected: '\\(5 + 3 = 8\\) كريات.',
    skills: ['1AP-010', '1AP-024'],
    steps: [],
    sympy_verified: true,
  },

  // --- 2AP ---
  {
    id: 'QED-2AP-001',
    grade: '2AP',
    stream: 'ALL',
    unit_code: '2AP-U1',
    unit_title: 'الأعداد إلى 99',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-NUM',
    diff: 'low',
    gate: 'published',
    prompt: 'فكّك الأعداد الآتية إلى عشرات ووحدات: \\(68\\) و \\(84\\)، ثم اكتب العدد الذي يلي \\(25\\) مباشرة.',
    expected: '\\(68 = 60 + 8\\) · \\(84 = 80 + 4\\) · العدد الذي يلي \\(25\\) هو \\(26\\).',
    skills: ['2AP-001', '2AP-002'],
    steps: [],
    distractor_note: 'الخطأ في العدد الموالي أو قلب مرتبتي العشرات والوحدات.',
    sympy_verified: true,
  },
  {
    id: 'QED-2AP-002',
    grade: '2AP',
    stream: 'ALL',
    unit_code: '2AP-U2',
    unit_title: 'الجمع والطرح العمودي',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-NUM',
    diff: 'medium',
    gate: 'published',
    prompt: 'ضع وأنجز العمليات العمودية الآتية: \\(43 + 36\\) و \\(87 - 55\\) و \\(48 + 18\\).',
    expected: '\\(43+36=79\\) · \\(87-55=32\\) · \\(48+18=66\\).',
    skills: ['2AP-006', '2AP-007'],
    steps: [],
    distractor_note: 'نسيان الاحتفاظ في \\(48 + 18\\) يعطي \\(56\\) بدل \\(66\\).',
    sympy_verified: true,
  },
  {
    id: 'QED-2AP-003',
    grade: '2AP',
    stream: 'ALL',
    unit_code: '2AP-U3',
    unit_title: 'المرصوفة والقياس',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-GEO',
    diff: 'medium',
    gate: 'published',
    prompt: 'نريد نقل نقطة على مرصوفة انطلاقاً من الخانة \\((2,1)\\) بخطوتين إلى اليمين و\\(3\\) خطوات إلى الأعلى. ما إحداثيات الخانة الجديدة؟',
    expected: 'الخانة الجديدة هي \\((4,4)\\).',
    skills: ['2AP-010'],
    steps: [],
    sympy_verified: true,
  },
  {
    id: 'QED-2AP-004',
    grade: '2AP',
    stream: 'ALL',
    unit_code: '2AP-U4',
    unit_title: 'وضعية النادي الرياضي',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-NUM',
    diff: 'high',
    gate: 'published',
    prompt: 'الوضعية الإدماجية: في نادٍ رياضي \\(47\\) ولداً و\\(32\\) بنتاً. 1) ما العدد الإجمالي للأطفال؟ 2) غاب منهم \\(15\\) طفلاً، كم طفلاً حضر؟',
    expected: '1) \\(47 + 32 = 79\\) طفلاً. 2) \\(79 - 15 = 64\\) طفلاً.',
    skills: ['2AP-006', '2AP-007', '2AP-015'],
    steps: [],
    sympy_verified: true,
  },

  // --- 3AP ---
  {
    id: 'QED-3AP-001',
    grade: '3AP',
    stream: 'ALL',
    unit_code: '3AP-U1',
    unit_title: 'الأعداد إلى 999 والمراتب',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-NUM',
    diff: 'low',
    gate: 'published',
    prompt: 'في العدد \\(967\\): ما هو رقم العشرات؟ وما هو عدد العشرات؟ احصر \\(967\\) بين مئتين متتاليتين.',
    expected: 'رقم العشرات هو \\(6\\)، عدد العشرات هو \\(96\\)، الحصر: \\(900 < 967 < 1000\\).',
    skills: ['3AP-001', '3AP-002'],
    steps: [],
    distractor_note: 'الخلط بين «رقم العشرات» (6) و«عدد العشرات» (96) هو الخطأ الأكثر شيوعاً.',
    sympy_verified: true,
  },
  {
    id: 'QED-3AP-002',
    grade: '3AP',
    stream: 'ALL',
    unit_code: '3AP-U2',
    unit_title: 'الجمع والطرح إلى 999',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-NUM',
    diff: 'medium',
    gate: 'published',
    prompt: 'أنجز العمليات الآتية عمودياً: \\(348 + 174\\) و \\(834 - 415\\).',
    expected: '\\(348 + 174 = 522\\) · \\(834 - 415 = 419\\).',
    skills: ['3AP-005', '3AP-006'],
    steps: [],
    distractor_note: 'نسيان استعارة العشرة يعطي \\(416\\) أو \\(429\\) بدل \\(419\\).',
    sympy_verified: true,
  },
  {
    id: 'QED-3AP-003',
    grade: '3AP',
    stream: 'ALL',
    unit_code: '3AP-U3',
    unit_title: 'السعات والتحويلات',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-MEA',
    diff: 'medium',
    gate: 'published',
    prompt: 'حوّل إلى السنتيلتر (\\(cL\\)): \\(2 L = ... cL\\) · \\(5 L\\) و \\(40 cL = ... cL\\) · ثم رتّب \\(200 cL, 7 L, 450 cL\\) تصاعدياً.',
    expected: '\\(200 cL\\) · \\(540 cL\\) · الترتيب: \\(200 cL < 450 cL < 7 L\\).',
    skills: ['3AP-010'],
    steps: [],
    sympy_verified: true,
  },
  {
    id: 'QED-3AP-004',
    grade: '3AP',
    stream: 'ALL',
    unit_code: '3AP-U4',
    unit_title: 'وضعية إدماجية (مرحلتان)',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-NUM',
    diff: 'high',
    gate: 'published',
    prompt: 'الوضعية الإدماجية: جمعت مريم \\(345 DA\\) في الشهر الأول و\\(255 DA\\) في الشهر الثاني، ثم اشترت قصة بثمن \\(180 DA\\). كم بقي معها؟',
    expected: 'المجموع: \\(345 + 255 = 600 DA\\). الباقي: \\(600 - 180 = 420 DA\\).',
    skills: ['3AP-005', '3AP-006', '3AP-016'],
    steps: [],
    sympy_verified: true,
  },

  // --- 4AP ---
  {
    id: 'QED-4AP-001',
    grade: '4AP',
    stream: 'ALL',
    unit_code: '4AP-U1',
    unit_title: 'الأعداد إلى 999999 والحصر',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-NUM',
    diff: 'low',
    gate: 'published',
    prompt: 'احصر العدد \\(58629\\) بين عشرتين متتاليتين، ثم بين مئتين متتاليتين، ثم بين ألفين متتاليين.',
    expected: '\\(58620 < 58629 < 58630\\) · \\(58600 < 58629 < 58700\\) · \\(58000 < 58629 < 59000\\).',
    skills: ['4AP-001', '4AP-002'],
    steps: [],
    distractor_note: 'إسقاط رقم الآحاد وحصر \\(5862\\) بدل \\(58629\\) من الأخطاء المرصودة.',
    sympy_verified: true,
  },
  {
    id: 'QED-4AP-002',
    grade: '4AP',
    stream: 'ALL',
    unit_code: '4AP-U2',
    unit_title: 'تحويل وترتيب الكتل',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-MEA',
    diff: 'medium',
    gate: 'published',
    prompt: 'حوّل الكتل الآتية إلى الغرام ثم رتّبها تنازلياً: \\(25 kg\\) · \\(4230 g\\) · \\(50 hg\\) · \\(150 dag\\).',
    expected: 'التحويل: \\(25000 g, 4230 g, 5000 g, 1500 g\\). الترتيب التنازلي: \\(25000 g > 5000 g > 4230 g > 1500 g\\).',
    skills: ['4AP-006'],
    steps: [],
    distractor_note: 'عكس رمز المقارنة أو عدم توحيد الوحدة إلى الغرام قبل المقارنة.',
    sympy_verified: true,
  },
  {
    id: 'QED-4AP-003',
    grade: '4AP',
    stream: 'ALL',
    unit_code: '4AP-U3',
    unit_title: 'المنتصف والتعامد والزاوية القائمة',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-GEO',
    diff: 'medium',
    gate: 'published',
    prompt: 'ارسم قطعة مستقيم \\([AB]\\) طولها \\(6 cm\\)، عيّن منتصفها \\(O\\)، ثم ارسم المستقيم \\((d)\\) العمودي على \\([AB]\\) في النقطة \\(O\\). ما طول \\(OA\\)؟',
    expected: '\\(OA = OB = 3 cm\\)، والمستقيم \\((d)\\) يصنع زاوية قائمة \\(90°\\) مع \\([AB]\\).',
    skills: ['4AP-008'],
    steps: [],
    sympy_verified: true,
  },
  {
    id: 'QED-4AP-004',
    grade: '4AP',
    stream: 'ALL',
    unit_code: '4AP-U4',
    unit_title: 'وضعية إدماجية (3 مراحل)',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-NUM',
    diff: 'high',
    gate: 'published',
    prompt: 'الوضعية الإدماجية: اشترى تاجر \\(6\\) كراسٍ بسعر \\(1450 DA\\) للكرسي الواحد وطاولة بسعر \\(8300 DA\\). دفع للتاجر \\(20000 DA\\). 1) ما ثمن الكراسي؟ 2) ما الثمن الإجمالي؟ 3) كم يرجع له البائع؟',
    expected: '1) \\(1450 × 6 = 8700 DA\\). 2) \\(8700 + 8300 = 17000 DA\\). 3) \\(20000 - 17000 = 3000 DA\\).',
    skills: ['4AP-004', '4AP-005', '4AP-016'],
    steps: [],
    sympy_verified: true,
  },

  // --- 5AP ---
  {
    id: 'QED-5AP-001',
    grade: '5AP',
    stream: 'ALL',
    unit_code: '5AP-U1',
    unit_title: 'الأعداد إلى الملايين',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-NUM',
    diff: 'low',
    gate: 'published',
    prompt: 'اكتب العدد \\(29600450\\) بالحروف، ثم حدّد عدد الآلاف فيه واحصره بين مليونين متتاليين.',
    expected: 'تسعة وعشرون مليوناً وستمائة ألف وأربعمائة وخمسون · عدد الآلاف: \\(29600\\) · \\(29000000 < 29600450 < 30000000\\).',
    skills: ['5AP-001', '5AP-002'],
    steps: [],
    sympy_verified: true,
  },
  {
    id: 'QED-5AP-002',
    grade: '5AP',
    stream: 'ALL',
    unit_code: '5AP-U2',
    unit_title: 'الضرب في رقمين والقسمة الإقليدية',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-NUM',
    diff: 'medium',
    gate: 'published',
    prompt: 'أنجز العمليات الآتية: \\(245 × 36\\) و القسمة الإقليدية للعدد \\(875\\) على \\(25\\).',
    expected: '\\(245 × 36 = 8820\\) · \\(875 = 25 × 35 + 0\\) (الحاصل \\(35\\) والباقي \\(0\\)).',
    skills: ['5AP-004', '5AP-006'],
    steps: [],
    distractor_note: 'نسيان وضع الصفر (إزاحة العشرات) عند الضرب في الرقم الثاني.',
    sympy_verified: true,
  },
  {
    id: 'QED-5AP-003',
    grade: '5AP',
    stream: 'ALL',
    unit_code: '5AP-U3',
    unit_title: 'الكسور والأعداد العشرية',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-NUM',
    diff: 'medium',
    gate: 'published',
    prompt: 'اكتب الكسر \\(\\frac{19}{4}\\) على شكل مجموع عدد طبيعي وكسر أصغر من \\(1\\)، ثم احسب \\(12,5 × 10\\) و \\(48 × 0,1\\).',
    expected: '\\(\\frac{19}{4} = 4 + \\frac{3}{4}\\) · \\(12,5 × 10 = 125\\) · \\(48 × 0,1 = 4,8\\).',
    skills: ['5AP-009', '5AP-011'],
    steps: [],
    sympy_verified: true,
  },
  {
    id: 'QED-5AP-004',
    grade: '5AP',
    stream: 'ALL',
    unit_code: '5AP-U4',
    unit_title: 'التناسبية والوضعية الإدماجية',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-DAT',
    diff: 'high',
    gate: 'published',
    prompt: 'الوضعية الإدماجية: ينتج معمل \\(210\\) قارورة زيت يومياً ويبيعها بسعر \\(270 DA\\) للقارورة. إذا كانت مصاريف النقل \\(2500 DA\\) يومياً، ما المداخيل اليومية الصافية؟',
    expected: 'ثمن البيع: \\(210 × 270 = 56700 DA\\). الصافي: \\(56700 - 2500 = 54200 DA\\).',
    skills: ['5AP-004', '5AP-015', '5AP-017'],
    steps: [],
    sympy_verified: true,
  },

  // --- 1AM ---
  {
    id: 'QED-1AM-001',
    grade: '1AM',
    stream: 'ALL',
    unit_code: '1AM-U1',
    unit_title: 'الأعداد العشرية والضرب في 0.1',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-NUM',
    diff: 'low',
    gate: 'published',
    prompt: 'احسب ذهنياً: \\(48 × 0,1\\) و \\(3,25 × 100\\)، ثم أعطِ المدوّر إلى الوحدة للعدد \\(7,49\\).',
    expected: '\\(4,8\\) · \\(325\\) · المدوّر إلى الوحدة للعدد \\(7,49\\) هو \\(7\\).',
    skills: ['1AM-002', '1AM-009'],
    steps: [],
    distractor_note: 'التدوير المتسلسل (7,49→7,5→8) أو الخلط بين ×0,1 و ×10.',
    sympy_verified: true,
  },
  {
    id: 'QED-1AM-002',
    grade: '1AM',
    stream: 'ALL',
    unit_code: '1AM-U2',
    unit_title: 'المحيط والمساحة والدائرة',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-MEA',
    diff: 'medium',
    gate: 'published',
    prompt: 'دائرة نصف قطرها \\(r = 5 cm\\). احسب محيطها بأخذ \\(\\pi ≈ 3,14\\)، ثم احسب سعة متوازي مستطيلات أبعاده \\(1,5 m\\) و\\(8 dm\\) و\\(5 dm\\) باللتر.',
    expected: 'المحيط: \\(P = 2 × 5 × 3,14 = 31,4 cm\\). الحجم: \\(15 × 8 × 5 = 600 dm³ = 600 L\\).',
    skills: ['1AM-006', '1AM-019'],
    steps: [],
    distractor_note: 'الخلط بين نصف القطر والقطر أو عدم تحويل \\(1,5 m\\) إلى \\(15 dm\\).',
    sympy_verified: true,
  },
  {
    id: 'QED-1AM-003',
    grade: '1AM',
    stream: 'ALL',
    unit_code: '1AM-U3',
    unit_title: 'الزوايا والمنقلة',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-GEO',
    diff: 'medium',
    gate: 'published',
    prompt: 'زاوية حادة \\(\\widehat{AOB}\\) قيسها \\(55°\\). أنشئ منصفها \\([OC)\\)، ثم استنتج قيس الزاوية \\(\\widehat{AOC}\\).',
    expected: '\\(\\widehat{AOC} = 55° ÷ 2 = 27,5°\\).',
    skills: ['1AM-010'],
    steps: [],
    sympy_verified: true,
  },
  {
    id: 'QED-1AM-004',
    grade: '1AM',
    stream: 'ALL',
    unit_code: '1AM-U4',
    unit_title: 'المعادلات البسيطة والنسبة المئوية',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-DAT',
    diff: 'high',
    gate: 'published',
    prompt: 'الوضعية الإدماجية: أوجد العدد المجهول \\(□\\) في \\(14,5 + □ = 20\\). وإذا كان ثمن معطف \\(4000 DA\\) وخُفّض بنسبة \\(15\\%\\)، فما ثمنه الجديد؟',
    expected: '\\(□ = 20 - 14,5 = 5,5\\). التخفيض: \\(600 DA\\)، الثمن الجديد: \\(3400 DA\\).',
    skills: ['1AM-015', '1AM-017'],
    steps: [],
    sympy_verified: true,
  },

  // --- 2AM ---
  {
    id: 'QED-2AM-001',
    grade: '2AM',
    stream: 'ALL',
    unit_code: '2AM-U1',
    unit_title: 'أولوية العمليات والكسور',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-NUM',
    diff: 'low',
    gate: 'published',
    prompt: 'احسب العبارتين مع إبراز خطوات الأولوية: \\(A = 12 + 3 × 7\\) و \\(B = \\frac{1}{3} + \\frac{1}{6}\\).',
    expected: '\\(A = 12 + 21 = 33\\) · \\(B = \\frac{2}{6} + \\frac{1}{6} = \\frac{3}{6} = \\frac{1}{2}\\).',
    skills: ['2AM-001', '2AM-003'],
    steps: [],
    distractor_note: 'الجمع قبل الضرب يعطي \\(105\\)؛ جمع البسطين والمقامين يعطي \\(2/9\\).',
    sympy_verified: true,
  },
  {
    id: 'QED-2AM-002',
    grade: '2AM',
    stream: 'ALL',
    unit_code: '2AM-U2',
    unit_title: 'الأعداد النسبية',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-NUM',
    diff: 'medium',
    gate: 'published',
    prompt: 'احسب المجاميع الجبرية الآتية: \\(C = (-4) + (-5)\\) و \\(D = (+7) - (-3) + (-12)\\).',
    expected: '\\(C = -9\\) · \\(D = 7 + 3 - 12 = -2\\).',
    skills: ['2AM-009'],
    steps: [],
    distractor_note: 'تطبيق قاعدة إشارات الضرب (- × - = +) خطأً على جمع عددين سالبين.',
    sympy_verified: true,
  },
  {
    id: 'QED-2AM-003',
    grade: '2AM',
    stream: 'ALL',
    unit_code: '2AM-U3',
    unit_title: 'المساحات والقرص ومتوازي الأضلاع',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-MEA',
    diff: 'medium',
    gate: 'published',
    prompt: 'احسب مساحة قرص نصف قطره \\(r = 4 cm\\) (\\(\\pi ≈ 3,14\\))، ثم مساحة متوازي أضلاع قاعدته \\(8 cm\\) وارتفاعه المتعلق بها \\(4 cm\\) وطول ضلعه المائل \\(5 cm\\).',
    expected: 'القرص: \\(S = 3,14 × 16 = 50,24 cm²\\). متوازي الأضلاع: \\(8 × 4 = 32 cm²\\).',
    skills: ['2AM-008', '2AM-013'],
    steps: [],
    distractor_note: 'ضرب القاعدة في الضلع المائل (\\(8×5=40\\)) بدل الارتفاع.',
    sympy_verified: true,
  },
  {
    id: 'QED-2AM-004',
    grade: '2AM',
    stream: 'ALL',
    unit_code: '2AM-U4',
    unit_title: 'المخطط الدائري والتناسبية',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-DAT',
    diff: 'high',
    gate: 'published',
    prompt: 'الوضعية الإدماجية: في قسم يضم \\(40\\) تلميذاً، يفضّل \\(25\\%\\) منهم كرة القدم و\\(35\\%\\) السباحة. احسب عدد التلاميذ وزاوية القطاع الدائري (من \\(360°\\)) لكل رياضة.',
    expected: 'كرة القدم: \\(10\\) تلاميذ، الزاوية \\(90°\\). السباحة: \\(14\\) تلميذاً، الزاوية \\(126°\\).',
    skills: ['2AM-015'],
    steps: [],
    sympy_verified: true,
  },

  // --- 3AM ---
  {
    id: 'QED-3AM-001',
    grade: '3AM',
    stream: 'ALL',
    unit_code: '3AM-U1',
    unit_title: 'الناطق والمقلوب والقوى',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-NUM',
    diff: 'low',
    gate: 'published',
    prompt: 'أعطِ مقلوب العدد \\(-4\\) ومعاكسه، ثم احسب \\(B = -2 + 3 × 5^2\\) واكتب \\(0,00045\\) كتابة علمية.',
    expected: 'المقلوب: \\(-1/4\\) · المعاكس: \\(+4\\) · \\(B = -2 + 75 = 73\\) · \\(4,5 × 10^{-4}\\).',
    skills: ['3AM-002', '3AM-007'],
    steps: [],
    distractor_note: 'تغيير الإشارة عند أخذ المقلوب، أو ضرب \\(3×5\\) قبل التربيع.',
    sympy_verified: true,
  },
  {
    id: 'QED-3AM-002',
    grade: '3AM',
    stream: 'ALL',
    unit_code: '3AM-U2',
    unit_title: 'الحساب الحرفي وحذف الأقواس',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-NUM',
    diff: 'medium',
    gate: 'published',
    prompt: 'انشر وبسّط العبارتين: \\(E = 5x - (2x - 3)\\) و \\(F = (2x + 1)(x - 4)\\).',
    expected: '\\(E = 3x + 3\\) · \\(F = 2x^2 - 7x - 4\\).',
    skills: ['3AM-011'],
    steps: [],
    distractor_note: 'نسيان توزيع الإشارة السالبة على الحد الثاني داخل القوس (\\(3x-3\\)).',
    sympy_verified: true,
  },
  {
    id: 'QED-3AM-003',
    grade: '3AM',
    stream: 'ALL',
    unit_code: '3AM-U3',
    unit_title: 'فيثاغورس والحجوم',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-GEO',
    diff: 'medium',
    gate: 'published',
    prompt: 'مثلث \\(ABC\\) قائم في \\(A\\) حيث وتره \\(BC = 10 cm\\) و \\(AB = 6 cm\\). 1) احسب \\(AC\\). 2) احسب حجم هرم مساحة قاعدته \\(30 cm²\\) وارتفاعه \\(6 cm\\).',
    expected: '1) \\(AC^2 = 100 - 36 = 64 \\implies AC = 8 cm\\). 2) \\(V = \\frac{1}{3} × 30 × 6 = 60 cm³\\).',
    skills: ['3AM-009', '3AM-014'],
    steps: [],
    distractor_note: 'جمع مربعي الضلعين بدل الطرح عند البحث عن ضلع قائم، أو نسيان القسمة على 3 في حجم الهرم.',
    sympy_verified: true,
  },
  {
    id: 'QED-3AM-004',
    grade: '3AM',
    stream: 'ALL',
    unit_code: '3AM-U4',
    unit_title: 'السرعة المتوسطة والزمن الستيني',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-MEA',
    diff: 'high',
    gate: 'published',
    prompt: 'الوضعية الإدماجية: قطعت سيارة مسافة \\(120 km\\) في مدة \\(1 h 30 min\\)، ثم واصلت بسرعة \\(90 km/h\\) لمدة \\(40 min\\). احسب السرعة المتوسطة في المرحلة الأولى والمسافة الكلية.',
    expected: '\\(1 h 30 min = 1,5 h\\) · السرعة: \\(120 ÷ 1,5 = 80 km/h\\). المرحلة الثانية: \\(90 × \\frac{2}{3} = 60 km\\). الكلية: \\(180 km\\).',
    skills: ['3AM-015'],
    steps: [],
    distractor_note: 'كتابة \\(1 h 30 min = 1,3 h\\) بدل \\(1,5 h\\).',
    sympy_verified: true,
  },

  // --- 4AM (BEM) ---
  {
    id: 'QED-4AM-001',
    grade: '4AM',
    stream: 'ALL',
    unit_code: '4AM-U1',
    unit_title: 'القاسم المشترك الأكبر والجذور',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-NUM',
    diff: 'low',
    gate: 'published',
    prompt: '1) احسب \\(PGCD(540, 360)\\) ثم اختزل الكسر \\(\\frac{360}{540}\\). 2) اكتب على الشكل \\(a\\sqrt{3}\\): \\(C = \\sqrt{75} - 2\\sqrt{12} + \\sqrt{27}\\).',
    expected: '1) \\(PGCD = 180\\)، الكسر المختزل \\(\\frac{2}{3}\\). 2) \\(C = 5\\sqrt{3} - 4\\sqrt{3} + 3\\sqrt{3} = 4\\sqrt{3}\\).',
    skills: ['4AM-001', '4AM-003'],
    steps: [],
    distractor_note: 'جمع ما تحت الجذور مباشرة (\\(\\sqrt{75-12+27}\\)).',
    sympy_verified: true,
  },
  {
    id: 'QED-4AM-002',
    grade: '4AM',
    stream: 'ALL',
    unit_code: '4AM-U2',
    unit_title: 'المعادلات والمتراجحات',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-NUM',
    diff: 'medium',
    gate: 'published',
    prompt: '1) حل في \\(\\mathbb{R}\\) المعادلة \\(x^2 = 49\\). 2) حل المتراجحة \\(-3x + 5 \\leq 11\\) ومثّل حلولها بيانياً.',
    expected: '1) \\(x = 7\\) أو \\(x = -7\\). 2) \\(-3x \\leq 6 \\implies x \\geq -2\\) (تُقلب المتباينة عند القسمة على عدد سالب).',
    skills: ['4AM-002', '4AM-007'],
    steps: [],
    distractor_note: 'نسيان قلب اتجاه المتباينة عند القسمة على \\(-3\\)، أو نسيان الحل السالب \\(-7\\).',
    sympy_verified: true,
  },
  {
    id: 'QED-4AM-003',
    grade: '4AM',
    stream: 'ALL',
    unit_code: '4AM-U3',
    unit_title: 'النسب المثلثية والتصغير',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-GEO',
    diff: 'medium',
    gate: 'published',
    prompt: '1) إذا كان \\(\\cos \\alpha = 0,6\\) لزاوية حادة \\(\\alpha\\)، احسب \\(\\sin \\alpha\\) و \\(\\tan \\alpha\\). 2) مجسم حجمه \\(80 cm³\\) صُغّر بنسبة \\(k = \\frac{1}{2}\\). ما حجمه الجديد؟',
    expected: '1) \\(\\sin \\alpha = \\sqrt{1 - 0,36} = 0,8\\) و \\(\\tan \\alpha = \\frac{4}{3}\\). 2) \\(V\' = 80 × (\\frac{1}{2})^3 = 10 cm³\\).',
    skills: ['4AM-005', '4AM-014'],
    steps: [],
    distractor_note: 'الضرب في \\(k\\) أو \\(k^2\\) بدل \\(k^3\\) عند تصغير الحجوم.',
    sympy_verified: true,
  },
  {
    id: 'QED-4AM-004',
    grade: '4AM',
    stream: 'ALL',
    unit_code: '4AM-U4',
    unit_title: 'الدالة التآلفية والوضعية الإدماجية BEM',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-DAT',
    diff: 'high',
    gate: 'published',
    prompt: 'الوضعية الإدماجية: لتكن الدالة التآلفية \\(g(x) = 3x + 2\\) والدالة الخطية \\(f(x) = 4x\\). 1) أوجد العدد الذي صورته \\(17\\) بالدالة \\(g\\). 2) حل المتراجحة \\(g(x) < f(x)\\) وفسّر النتيجة.',
    expected: '1) \\(3x + 2 = 17 \\implies x = 5\\). 2) \\(3x + 2 < 4x \\implies x > 2\\).',
    skills: ['4AM-012', '4AM-007'],
    steps: [],
    distractor_note: 'حساب صورة \\(17\\) (\\(53\\)) بدل البحث عن السابقة.',
    sympy_verified: true,
  },

  // --- 1AS ---
  {
    id: 'QED-1AS-001',
    grade: '1AS',
    stream: 'ALL',
    unit_code: '1AS-U1',
    unit_title: 'المجالات والقيمة المطلقة',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-NUM',
    diff: 'low',
    gate: 'published',
    prompt: 'حل في \\(\\mathbb{R}\\) المعادلة \\(|x - 3| = 5\\) والمتراجحة \\(|x - 3| \\leq 2\\)، ثم اكتب مجموعة الحلول على شكل مجال.',
    expected: 'المعادلة: \\(S = \\{-2, 8\\}\\). المتراجحة: \\(S = [1, 5]\\).',
    skills: ['1AS-004', '1AS-005'],
    steps: [],
    sympy_verified: true,
  },
  {
    id: 'QED-1AS-002',
    grade: '1AS',
    stream: 'ALL',
    unit_code: '1AS-U2',
    unit_title: 'عموميات على الدوال وشفعية الدالة',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-DAT',
    diff: 'medium',
    gate: 'published',
    prompt: 'لتكن الدالة \\(f(x) = x^2 - 4x + 3\\) المعرفة على \\(\\mathbb{R}\\). 1) بيّن أن \\(f(x) = (x - 2)^2 - 1\\). 2) استنتج القيمة الحدية الصغرى وجدول التغيرات.',
    expected: 'الشكل النموذجي متحقق؛ القيمة الصغرى هي \\(-1\\) وتبلغها عند \\(x = 2\\). متناقصة على \\(]-\\infty, 2]\\) ومتزايدة على \\([2, +\\infty[\\).',
    skills: ['1AS-008', '1AS-010'],
    steps: [],
    sympy_verified: true,
  },
  {
    id: 'QED-1AS-003',
    grade: '1AS',
    stream: 'ALL',
    unit_code: '1AS-U3',
    unit_title: 'الأشعة ومعادلة مستقيم',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-GEO',
    diff: 'medium',
    gate: 'published',
    prompt: 'في معلم متعامد ومتجانس، نعتبر \\(A(1, 2)\\) و \\(B(4, 8)\\). احسب مركبتي الشعاع \\(\\vec{AB}\\) واكتب المعادلة الديكارتية للمستقيم \\((AB)\\).',
    expected: '\\(\\vec{AB}(3, 6)\\)، ومعادلة \\((AB)\\) هي \\(y = 2x\\).',
    skills: ['1AS-014'],
    steps: [],
    sympy_verified: true,
  },
  {
    id: 'QED-1AS-004',
    grade: '1AS',
    stream: 'ALL',
    unit_code: '1AS-U4',
    unit_title: 'العبارات الجبرية والإشارة',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-NUM',
    diff: 'high',
    gate: 'published',
    prompt: 'ادرس إشارة الجداء \\(P(x) = (2x - 4)(-x + 3)\\) ثم استنتج حلول المتراجحة \\(P(x) \\geq 0\\).',
    expected: 'ينعدم عند \\(x=2\\) و \\(x=3\\). مجموعة حلول \\(P(x) \\geq 0\\) هي المجال \\([2, 3]\\).',
    skills: ['1AS-012'],
    steps: [],
    sympy_verified: true,
  },

  // --- 2AS ---
  {
    id: 'QED-2AS-001',
    grade: '2AS',
    stream: 'ALL',
    unit_code: '2AS-U1',
    unit_title: 'كثيرات الحدود والمميز',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-NUM',
    diff: 'low',
    gate: 'published',
    prompt: 'حل في \\(\\mathbb{R}\\) المعادلة \\(2x^2 - 5x + 2 = 0\\)، ثم حلّل العبارة وادرس إشارتها.',
    expected: '\\(\\Delta = 25 - 16 = 9\\) · الحلان \\(x_1 = 1/2\\) و \\(x_2 = 2\\) · التحليل \\(2(x - 1/2)(x - 2)\\).',
    skills: ['2AS-002'],
    steps: [],
    sympy_verified: true,
  },
  {
    id: 'QED-2AS-002',
    grade: '2AS',
    stream: 'ALL',
    unit_code: '2AS-U2',
    unit_title: 'الاشتقاق وتطبيقاته',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-DAT',
    diff: 'medium',
    gate: 'published',
    prompt: 'لتكن \\(f(x) = x^3 - 3x + 1\\). احسب \\(f\'(x)\\)، ادرس اتجاه التغير، واكتب معادلة المماس عند \\(x_0 = 0\\).',
    expected: '\\(f\'(x) = 3x^2 - 3 = 3(x-1)(x+1)\\). المماس عند \\(0\\): \\(y = -3x + 1\\).',
    skills: ['2AS-005', '2AS-006'],
    steps: [],
    sympy_verified: true,
  },
  {
    id: 'QED-2AS-003',
    grade: '2AS',
    stream: 'ALL',
    unit_code: '2AS-U3',
    unit_title: 'المتتاليات العددية',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-DAT',
    diff: 'medium',
    gate: 'published',
    prompt: '\\((u_n)\\) متتالية حسابية حدها الأول \\(u_0 = 3\\) وأساسها \\(r = 4\\). اكتب عبارة الحد العام \\(u_n\\) واحسب المجموع \\(S = u_0 + u_1 + ... + u_9\\).',
    expected: '\\(u_n = 3 + 4n\\) · \\(u_9 = 39\\) · \\(S = 10 × \\frac{3+39}{2} = 210\\).',
    skills: ['2AS-012'],
    steps: [],
    sympy_verified: true,
  },
  {
    id: 'QED-2AS-004',
    grade: '2AS',
    stream: 'ALL',
    unit_code: '2AS-U4',
    unit_title: 'الجداء السلمي والمرجح',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-GEO',
    diff: 'high',
    gate: 'published',
    prompt: 'في معلم متعامد ومتجانس، نعتبر \\(\\vec{u}(2, -1)\\) و \\(\\vec{v}(3, 6)\\). احسب \\(\\vec{u}·\\vec{v}\\) واستنتج وضعية الشعاعين، ثم حدّد إحداثيي مرجح الجملة \\(\\{(A(0,2), 1), (B(3,5), 2)\\}\\).',
    expected: '\\(\\vec{u}·\\vec{v} = 6 - 6 = 0\\) (متعامدان). المرجح \\(G(2, 4)\\).',
    skills: ['2AS-009', '2AS-014'],
    steps: [],
    sympy_verified: true,
  },

  // --- 3AS (SE / M / TM / GE / LP) ---
  ...(['SE', 'M', 'TM'] as StreamCode[]).flatMap((st): BankItem[] => [
    {
      id: `QED-3AS-${st}-001`,
      grade: '3AS',
      stream: st,
      unit_code: `3AS-${st}-U1`,
      unit_title: 'النهايات ومبرهنة القيم المتوسطة',
      source_bank: 'curated-qed-v2.2',
      domain: 'DOM-DAT',
      diff: 'medium',
      gate: 'published',
      prompt: 'لتكن \\(g(x) = x^3 + x - 1\\) معرفة على \\(\\mathbb{R}\\). 1) ادرس تغيرات \\(g\\). 2) بيّن أن المعادلة \\(g(x) = 0\\) تقبل حلاً وحيداً \\(\\alpha \\in ]0,6; 0,7[\\).',
      expected: '\\(g\'(x) = 3x^2 + 1 > 0\\) فالدالة مستمرة ومتزايدة تماماً، و \\(g(0,6)=-0,184 < 0\\) و \\(g(0,7)=0,043 > 0\\)؛ حسب TVI يوجد حل وحيد \\(\\alpha\\).',
      skills: [`3AS-${st}-001`],
      steps: [],
      sympy_verified: true,
    },
    {
      id: `QED-3AS-${st}-002`,
      grade: '3AS',
      stream: st,
      unit_code: `3AS-${st}-U2`,
      unit_title: 'الدالة الأسية واللوغاريتمية',
      source_bank: 'curated-qed-v2.2',
      domain: 'DOM-DAT',
      diff: 'high',
      gate: 'published',
      prompt: 'لتكن \\(f(x) = (x - 1)e^x\\) على \\(\\mathbb{R}\\). 1) احسب النهايات عند \\(-\\infty\\) و \\(+\\infty\\). 2) احسب \\(f\'(x)\\) وشكّل جدول التغيرات.',
      expected: 'عند \\(-\\infty\\): \\(0\\) · عند \\(+\\infty\\): \\(+\\infty\\) · \\(f\'(x) = x e^x\\)، قيمة صغرى \\(-1\\) عند \\(x=0\\).',
      skills: [`3AS-${st}-003`],
      steps: [],
      sympy_verified: true,
    },
    {
      id: `QED-3AS-${st}-003`,
      grade: '3AS',
      stream: st,
      unit_code: `3AS-${st}-U3`,
      unit_title: 'المتتاليات والتكامل',
      source_bank: 'curated-qed-v2.2',
      domain: 'DOM-NUM',
      diff: 'medium',
      gate: 'published',
      prompt: 'لتكن \\(u_0 = 2\\) و \\(u_{n+1} = \\frac{1}{2}u_n + 3\\). 1) برهن بالتراجع أن \\(u_n < 6\\). 2) نضع \\(v_n = u_n - 6\\)، أثبت أن \\((v_n)\\) هندسية واستنتج \\(\\lim u_n\\).',
      expected: '\\((v_n)\\) هندسية أساسها \\(q = 1/2\\) وحدها الأول \\(v_0 = -4\\)، ومنه \\(u_n = 6 - 4(1/2)^n\\) ونهايتها \\(6\\).',
      skills: [`3AS-${st}-005`],
      steps: [],
      sympy_verified: true,
    },
    {
      id: `QED-3AS-${st}-004`,
      grade: '3AS',
      stream: st,
      unit_code: `3AS-${st}-U4`,
      unit_title: 'الأعداد المركبة أو الاحتمالات',
      source_bank: 'curated-qed-v2.2',
      domain: 'DOM-GEO',
      diff: 'high',
      gate: 'published',
      prompt: 'حل في \\(\\mathbb{C}\\) المعادلة \\(z^2 - 2z + 4 = 0\\)، ثم اكتب الحلين على الشكل الأسي واستنتج طبيعة المثلث \\(OAB\\).',
      expected: '\\(\\Delta = -12 = (2i\\sqrt{3})^2\\) · \\(z_1 = 1 + i\\sqrt{3} = 2e^{i\\pi/3}\\) و \\(z_2 = 2e^{-i\\pi/3}\\) · المثلث \\(OAB\\) متقايس الأضلاع.',
      skills: [`3AS-${st}-008`],
      steps: [],
      sympy_verified: true,
    },
  ]),
  // 3AS-GE
  {
    id: 'QED-3AS-GE-001',
    grade: '3AS',
    stream: 'GE',
    unit_code: '3AS-GE-U1',
    unit_title: 'المتتاليات الاقتصادية',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-DAT',
    diff: 'medium',
    gate: 'published',
    prompt: 'يودع مستثمر مبلغ \\(100000 DA\\) بفائدة مركبة سنوية \\(5\\%\\). عبّر عن الرصيد \\(u_n\\) بعد \\(n\\) سنة واحسب \\(u_3\\).',
    expected: '\\(u_n = 100000 × (1,05)^n\\) · \\(u_3 = 115762,5 DA\\).',
    skills: ['3AS-GE-001'],
    steps: [],
    sympy_verified: true,
  },
  {
    id: 'QED-3AS-GE-002',
    grade: '3AS',
    stream: 'GE',
    unit_code: '3AS-GE-U2',
    unit_title: 'الدوال اللوغاريتمية والأسية (تسيير)',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-DAT',
    diff: 'high',
    gate: 'published',
    prompt: 'لتكن \\(f(x) = x - 1 + \\ln(x)\\) على \\(]0, +\\infty[\\). ادرس تغيرات \\(f\\) واحسب \\(f(1)\\) ثم استنتج إشارة \\(f(x)\\).',
    expected: '\\(f\'(x) = 1 + 1/x > 0\\) متزايدة تماماً، \\(f(1) = 0\\)، ومنه سالبة على \\(]0,1[\\) وموجبة على \\(]1,+\\infty[\\).',
    skills: ['3AS-GE-004'],
    steps: [],
    sympy_verified: true,
  },
  {
    id: 'QED-3AS-GE-003',
    grade: '3AS',
    stream: 'GE',
    unit_code: '3AS-GE-U3',
    unit_title: 'الإحصاء والانحدار الخطي',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-DAT',
    diff: 'medium',
    gate: 'published',
    prompt: 'لسلسلة إحصائية مزدوجة نقطة متوسطة \\(G(3; 14)\\) ومستقيم انحدار بالمربعات الدنيا \\(y = 2,5x + b\\). أوجد \\(b\\) وقدّر \\(y\\) عند \\(x = 6\\).',
    expected: '\\(b = 14 - 7,5 = 6,5\\) · عند \\(x=6\\): \\(y = 21,5\\).',
    skills: ['3AS-GE-007'],
    steps: [],
    sympy_verified: true,
  },
  // 3AS-LP
  {
    id: 'QED-3AS-LP-001',
    grade: '3AS',
    stream: 'LP',
    unit_code: '3AS-LP-U1',
    unit_title: 'القسمة الإقليدية والموافقات في Z',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-NUM',
    diff: 'medium',
    gate: 'published',
    prompt: '1) عيّن باقي القسمة الإقليدية للعددين \\(2026\\) و \\(1447\\) على \\(7\\). 2) استنتج باقي \\(2026 + 1447\\) على \\(7\\).',
    expected: '\\(2026 \\equiv 3 [7]\\) و \\(1447 \\equiv 5 [7]\\)، ومنه المجموع يوافق \\(8 \\equiv 1 [7]\\).',
    skills: ['3AS-LP-001'],
    steps: [],
    sympy_verified: true,
  },
  {
    id: 'QED-3AS-LP-002',
    grade: '3AS',
    stream: 'LP',
    unit_code: '3AS-LP-U2',
    unit_title: 'المتتاليات الحسابية والهندسية (آداب)',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-DAT',
    diff: 'medium',
    gate: 'published',
    prompt: '\\((u_n)\\) متتالية حسابية حيث \\(u_1 = 5\\) و \\(u_4 = 17\\). أوجد الأساس \\(r\\)، الحد الأول \\(u_0\\)، ومجموع الحدود العشرة الأولى.',
    expected: '\\(r = (17-5)/3 = 4\\) · \\(u_0 = 1\\) · \\(S_{10} = 10 × \\frac{1+37}{2} = 190\\).',
    skills: ['3AS-LP-003'],
    steps: [],
    sympy_verified: true,
  },
  {
    id: 'QED-3AS-LP-003',
    grade: '3AS',
    stream: 'LP',
    unit_code: '3AS-LP-U3',
    unit_title: 'الدوال كثيرات الحدود (آداب)',
    source_bank: 'curated-qed-v2.2',
    domain: 'DOM-DAT',
    diff: 'medium',
    gate: 'published',
    prompt: 'لتكن \\(f(x) = x^3 - 3x^2 + 2\\) على \\(\\mathbb{R}\\). احسب \\(f\'(x)\\)، عيّن القيم الحدية المحلية، واكتب معادلة المماس عند \\(x = 1\\).',
    expected: '\\(f\'(x) = 3x(x-2)\\) · قيمة عظمى \\(2\\) عند \\(0\\) وصغرى \\(-2\\) عند \\(2\\). المماس عند \\(1\\): \\(y = -3x + 3\\).',
    skills: ['3AS-LP-005'],
    steps: [],
    sympy_verified: true,
  },
];

interface RawFourLayerDoc {
  doc_id: string;
  grade: string;
  kind: string;
  audit_score_35: number;
  qa_flags: string[];
  items: Array<{
    id: string;
    gate: QAState;
    skills: string[];
    expected: string;
    prompt?: string;
    steps?: ExerciseStep[];
  }>;
}

interface RawRemediationEntry {
  entry_index: number;
  grade: string;
  misconception_id: string;
  target_skills: string[];
  title_ar: string;
  suggested_exercises: Array<{
    id: string;
    activity_type: string;
    prompt_ar: string;
    expected_ar: string;
    sympy_verified: boolean;
    gate: QAState;
  }>;
}

export function cleanExpectedText(raw: string | undefined): string {
  const s = (raw ?? '').trim();
  if (!s || s.includes('PENDING_TEACHER')) return '';
  return s;
}

export function formatDocKindAr(docId: string, kind: string): string {
  if (docId.includes('T1D')) return 'الوقفة التقييمية (ف1)';
  if (docId.includes('T1E')) return 'اختبار الفصل الأول';
  return kind === 'exam' ? 'اختبار ف1' : 'فرض ف1';
}

export function humanItemTitle(item: BankItem): string {
  const gradeAr = GRADE_LABELS_AR[item.grade] ?? item.grade;
  if (item.source_bank === 'primary-4layer-draft') {
    const match = item.id.match(/E(\d+)/i);
    const exNum = match ? Number(match[1]) : null;
    const docKind = formatDocKindAr(item.unit_code, item.unit_title.includes('اختبار') ? 'exam' : 'devoir');
    return exNum ? `${gradeAr} · ${docKind} — التمرين ${exNum}` : `${gradeAr} · ${docKind}`;
  }
  if (item.source_bank === 'primary-remediation-draft') {
    return `${gradeAr} · ${item.unit_title}`;
  }
  return `${gradeAr} · ${item.unit_title}`;
}

function buildFourLayerItems(): BankItem[] {
  const docs = (primaryFourLayerRaw as { documents: RawFourLayerDoc[] }).documents ?? [];
  const items: BankItem[] = [];
  for (const doc of docs) {
    const grade = String(doc.grade || '1AP').toUpperCase();
    const gradeAr = GRADE_LABELS_AR[grade] ?? grade;
    const kindAr = formatDocKindAr(doc.doc_id, doc.kind);
    for (const it of doc.items ?? []) {
      const skillNames = (it.skills ?? []).map((sid) => NODE_BY_ID.get(sid)?.name ?? sid);
      const exMatch = it.id.match(/E(\d+)/i);
      const exLabel = exMatch ? `التمرين ${Number(exMatch[1])}` : it.id;
      const flagNote = doc.qa_flags?.length ? `ملاحظات التحكيم: ${doc.qa_flags.join(' · ')}` : '';
      const stepsCount = it.steps?.length ?? 0;

      // Derive domain from primary skill if available
      const primaryNode = it.skills?.[0] ? NODE_BY_ID.get(it.skills[0]) : undefined;
      const derivedDomain: BankItem['domain'] =
        primaryNode?.d === 'GEO'
          ? 'DOM-GEO'
          : primaryNode?.d === 'MEA'
          ? 'DOM-MEA'
          : primaryNode?.d === 'DAT'
          ? 'DOM-DAT'
          : 'DOM-NUM';

      const readablePrompt =
        it.prompt ||
        `${exLabel} من ${kindAr} (${gradeAr}) — يقيس الكفاءات: ${skillNames.join('، ')}${
          stepsCount > 0 ? ` عبر ${stepsCount} خطوات متسلسلة.` : '.'
        }`;

      items.push({
        id: it.id,
        grade,
        stream: 'ALL',
        unit_code: doc.doc_id,
        unit_title: `${kindAr} · تقييم الوثيقة ${doc.audit_score_35}/35`,
        source_bank: 'primary-4layer-draft',
        domain: derivedDomain,
        diff: stepsCount > 1 ? 'high' : 'medium',
        gate: (it.gate as QAState) || 'draft',
        prompt: readablePrompt,
        expected: cleanExpectedText(it.expected),
        skills: it.skills ?? [],
        steps: (it.steps ?? []).map((st) => ({ ...st })),
        distractor_note: flagNote,
        rubric: {
          observable_criteria: `التحقق من سلامة المنهجية ودقة النتيجة في ${skillNames[0] ?? 'المهارة المستهدفة'} (${stepsCount || 1} معيار)`,
        },
      });
    }
  }
  return items;
}

function buildRemediationBankItems(): BankItem[] {
  const entries =
    (primaryRemediationRaw as { remediation_entries: RawRemediationEntry[] })
      .remediation_entries ?? [];
  const out: BankItem[] = [];
  for (const entry of entries) {
    for (const ex of entry.suggested_exercises ?? []) {
      out.push({
        id: ex.id,
        grade: entry.grade,
        stream: 'ALL',
        unit_code: entry.misconception_id,
        unit_title: `معالجة: ${entry.title_ar}`,
        source_bank: 'primary-remediation-draft',
        domain: 'DOM-NUM',
        diff: ex.activity_type === 'independent-practice' ? 'medium' : 'low',
        gate: (ex.gate as QAState) || 'draft',
        prompt: ex.prompt_ar,
        expected: ex.expected_ar,
        skills: entry.target_skills ?? [],
        steps: [],
        distractor_note: entry.title_ar,
        sympy_verified: Boolean(ex.sympy_verified),
      });
    }
  }
  return out;
}

function parseGradeAndStreamFromTrack(track?: string): { grade: string; stream: StreamCode } {
  const t = (track || '4AM').toUpperCase();
  const parts = t.split('-');
  const grade = parts[0] || '4AM';
  const suffix = parts[1];
  if (
    grade === '3AS' &&
    (suffix === 'SE' || suffix === 'M' || suffix === 'TM' || suffix === 'GE' || suffix === 'LP')
  ) {
    return { grade, stream: suffix };
  }
  return { grade, stream: 'ALL' };
}

function buildK12CorpusBankItems(): BankItem[] {
  return DEFAULT_DECORTIQUEUR_EXERCISES.map((ex) => {
    const { grade, stream } = parseGradeAndStreamFromTrack(ex.gradeTrack);
    const skillIds =
      ex.skillIds && ex.skillIds.length > 0
        ? ex.skillIds
        : Array.from(
            new Set(ex.steps.map((s) => s.skillId).filter((sid): sid is string => Boolean(sid)))
          );
    const primaryNode = skillIds[0] ? NODE_BY_ID.get(skillIds[0]) : undefined;
    const derivedDomain: BankItem['domain'] =
      primaryNode?.d === 'GEO'
        ? 'DOM-GEO'
        : primaryNode?.d === 'MEA'
          ? 'DOM-MEA'
          : primaryNode?.d === 'DAT'
            ? 'DOM-DAT'
            : 'DOM-NUM';

    const gate: QAState =
      ex.gate && (VALID_QA_STATES as readonly string[]).includes(ex.gate)
        ? (ex.gate as QAState)
        : 'draft';

    const expected = ex.steps
      .map((s) => (s.result ? `${s.num}) ${s.result}` : ''))
      .filter(Boolean)
      .join(' · ');

    const traps = ex.steps
      .map((s) => s.trap)
      .filter(Boolean)
      .slice(0, 2);
    const notesParts = [ex.sourceNotesAr, ...traps].filter(Boolean);

    return {
      id: ex.id,
      grade,
      stream,
      unit_code: [ex.gradeTrack, ex.term, ex.level].filter(Boolean).join(' · ') || ex.id,
      unit_title: ex.docType ? `${ex.title} (${ex.docType})` : ex.title,
      source_bank: 'k12-sympy-v2.9.1',
      domain: derivedDomain,
      diff:
        ex.steps.length >= 3 || ex.itemType === 'وضعية إدماجية'
          ? 'high'
          : ex.steps.length === 2
            ? 'medium'
            : 'low',
      gate,
      prompt: stripHtml(ex.statement),
      expected,
      skills: skillIds,
      steps: ex.steps.map((s, idx) => ({
        step_id: s.id,
        order: idx + 1,
        depends_on_steps: s.deps,
        step_skills: s.skillId ? [s.skillId] : [],
        gate,
      })),
      distractor_note: notesParts.join(' · ') || undefined,
      points_official: ex.points,
      sympy_verified: Boolean(ex.sympyVerified),
    };
  });
}

export function loadQAOverrides(): Record<string, QAOverride> {
  try {
    const raw = localStorage.getItem(OVERRIDES_KEY);
    return raw ? (JSON.parse(raw) as Record<string, QAOverride>) : {};
  } catch {
    return {};
  }
}

export function loadQAAuditLog(): QAAuditLogEntry[] {
  try {
    const raw = localStorage.getItem(AUDIT_LOG_KEY);
    return raw ? (JSON.parse(raw) as QAAuditLogEntry[]) : [];
  } catch {
    return [];
  }
}

export function getAllBankItems(): BankItem[] {
  const overrides = loadQAOverrides();
  const combined: BankItem[] = [
    ...CURATED_PUBLISHED_BANK.map((x) => ({ ...x, steps: x.steps.map((s) => ({ ...s })) })),
    ...buildK12CorpusBankItems(),
    ...buildFourLayerItems(),
    ...buildRemediationBankItems(),
  ];

  const seenIds = new Set<string>();
  const base = combined.filter((item) => {
    if (seenIds.has(item.id)) return false;
    seenIds.add(item.id);
    return true;
  });

  return base.map((it) => {
    const ov = overrides[it.id];
    if (!ov) return it;
    return {
      ...it,
      gate: ov.gate,
      expected: ov.verified_expected ? ov.verified_expected : it.expected,
      qa_review: {
        reviewer: ov.reviewer,
        reviewed_at: ov.reviewed_at,
        notes: ov.notes,
        checklist: ov.checklist,
      },
      steps: it.steps.map((st) => ({ ...st, gate: ov.gate })),
    };
  });
}

export interface TransitionPayload {
  itemId: string;
  toState: QAState;
  reviewer: string;
  notes: string;
  checklist: QAChecklist;
  verifiedExpected: string;
}

export function transitionQAItem(payload: TransitionPayload): {
  ok: boolean;
  error?: string;
  entry?: QAAuditLogEntry;
} {
  const reviewer = payload.reviewer.trim();
  const notes = payload.notes.trim();
  const verifiedExpected = payload.verifiedExpected.trim();

  if (!reviewer) {
    return { ok: false, error: 'يرجى إدخال اسم الأستاذ / المراجع لتوثيق القرار.' };
  }

  const allItems = getAllBankItems();
  const item = allItems.find((i) => i.id === payload.itemId);
  if (!item) {
    return { ok: false, error: `لم يتم العثور على البند: ${payload.itemId}` };
  }

  const effectiveExpected = verifiedExpected || (item.expected ?? '').trim();

  if (payload.toState === 'published') {
    const { math_ok, mapping_ok, rubric_ok, language_ok } = payload.checklist;
    if (!math_ok || !mapping_ok || !rubric_ok || !language_ok) {
      return {
        ok: false,
        error:
          'لا يمكن النشر قبل تأكيد بنود قائمة التحقق الأربعة (الصحة الرياضية، الربط بالمهارات، سلم التنقيط، سلامة الصياغة).',
      };
    }
    if (!effectiveExpected || effectiveExpected.includes('PENDING_TEACHER')) {
      return {
        ok: false,
        error: 'لا يمكن نشر تمرين قبل كتابة الحل النموذجي المُتحقَّق منه (Expected Solution).',
      };
    }
  }

  if (payload.toState === 'rejected' && !notes) {
    return { ok: false, error: 'يرجى توثيق سبب الرفض في حقل الملاحظات قبل المتابعة.' };
  }

  const now = new Date().toISOString();
  const overrides = loadQAOverrides();
  overrides[payload.itemId] = {
    gate: payload.toState,
    reviewer,
    reviewed_at: now,
    notes,
    checklist: payload.checklist,
    verified_expected: verifiedExpected || overrides[payload.itemId]?.verified_expected || '',
  };

  const entry: QAAuditLogEntry = {
    timestamp: now,
    item_id: payload.itemId,
    grade: item.grade,
    from_state: item.gate,
    to_state: payload.toState,
    reviewer,
    notes,
    checklist: payload.checklist,
  };

  const log = loadQAAuditLog();
  log.unshift(entry);

  try {
    localStorage.setItem(OVERRIDES_KEY, JSON.stringify(overrides));
    localStorage.setItem(AUDIT_LOG_KEY, JSON.stringify(log.slice(0, 120)));
  } catch {
    // Ignore storage quota errors gracefully
  }

  return { ok: true, entry };
}

export function resetAllQAOverrides(): void {
  try {
    localStorage.removeItem(OVERRIDES_KEY);
    localStorage.removeItem(AUDIT_LOG_KEY);
  } catch {
    // ignore
  }
}

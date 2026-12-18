export interface PrimaryAuditDoc {
  docId: string;
  grade: string;
  titleAr: string;
  sourceAr: string;
  score35: number;
  status: 'ok' | 'warn' | 'bad';
  statusLabelAr: string;
  summaryAr: string;
  findingAr?: string;
}

export interface RubricAxis {
  labelAr: string;
  score: number;
  max: number;
}

export interface StepMapGrade {
  grade: string;
  titleAr: string;
  pointsAr: string;
  hasQualityFlag?: boolean;
  scopeAr: string;
  steps: Array<{
    code: string;
    dependsOn: number[]; // 1-based indices within steps
  }>;
}

export const PRIMARY_AUDIT_SUMMARY = {
  dateAr: '6 ديسمبر 2026',
  averageScore35: 29.8,
  totalDocs: 10,
  totalPages: 31,
  totalItems: 48,
  totalSteps: 61,
  explicitErrorsCount: 4,
  missingRubricDocs: 8,
};

export const PRIMARY_AUDIT_DOCS: PrimaryAuditDoc[] = [
  {
    docId: 'DZ-1AP-T1D',
    grade: '1AP',
    titleAr: '1 ابتدائي · الوقفة التقييمية',
    sourceAr: 'مؤسسة أوبينيا تر · نوفمبر 2025',
    score35: 31.5,
    status: 'ok',
    statusLabelAr: 'سليم',
    summaryAr: 'الشريط 0–10 · العدّ (6، 7، 10، 0) · إكمال القريصات (+3، +4، +3، +8) · أكثر/أقل · فوق/تحت الطاولة.',
  },
  {
    docId: 'DZ-1AP-T1E',
    grade: '1AP',
    titleAr: '1 ابتدائي · اختبار الفصل الأول',
    sourceAr: 'مؤسسة أوبينيا تر · ديسمبر 2025',
    score35: 31.0,
    status: 'ok',
    statusLabelAr: 'سليم',
    summaryAr: 'العدّ (6، 9، 10) · الجمع (9، 6، 4، 10) · ترتيب الأشرطة · التموضع الفضائي · الوضعية 5+3=8.',
  },
  {
    docId: 'DZ-2AP-T1D',
    grade: '2AP',
    titleAr: '2 ابتدائي · تقويم الفصل الأول',
    sourceAr: 'الأستاذ محمد الأزهر زوزو',
    score35: 29.0,
    status: 'warn',
    statusLabelAr: 'خطأ في الحل',
    summaryAr: 'أعداد 63–80 · جمع وطرح ذهني · مقارنة.',
    findingAr: 'خطأ مطبعي في الحل (النشاط 5): كُتب 27 بدل 26 كعدد يلي 25، وتكرّر ترقيم النشاط 6.',
  },
  {
    docId: 'DZ-2AP-T1E',
    grade: '2AP',
    titleAr: '2 ابتدائي · اختبار الفصل الأول',
    sourceAr: 'مكتبة الأستاذ الناجح — نصر رابح',
    score35: 34.5,
    status: 'ok',
    statusLabelAr: 'مرجعي',
    summaryAr: 'نموذج مرجعي بامتياز: تنقيط رسمي كامل على 10/10، عموديات (43، 87، 66)، نقل شجرة على مرصوفة، وضعية النادي (79، 32).',
  },
  {
    docId: 'DZ-3AP-T1D',
    grade: '3AP',
    titleAr: '3 ابتدائي · فرض الفصل الأول',
    sourceAr: 'مؤسسة أوبينيا تر · نوفمبر 2026',
    score35: 31.0,
    status: 'ok',
    statusLabelAr: 'سليم',
    summaryAr: 'تفكيك ومراتب (967 ← 96 عشرة) · عمليات (522، 834، 460) · مرصوفة · وضعية مريم (500، 100 DA).',
  },
  {
    docId: 'DZ-3AP-T1E',
    grade: '3AP',
    titleAr: '3 ابتدائي · اختبار الفصل الأول',
    sourceAr: 'الأستاذ محمد الأزهر زوزو',
    score35: 30.0,
    status: 'warn',
    statusLabelAr: 'خطأ في الحل',
    summaryAr: 'السعات (200 cL–700 cL) · مخطط أعمدة · مسلك على مرصوفة · وضعية البيض (665، 122).',
    findingAr: 'خطأ في الحل (ت1 ب): كُتب 416 بدل 419.',
  },
  {
    docId: 'DZ-4AP-T1D',
    grade: '4AP',
    titleAr: '4 ابتدائي · فرض الفصل الأول',
    sourceAr: 'مؤسسة أوبينيا تر · نوفمبر 2025',
    score35: 27.5,
    status: 'bad',
    statusLabelAr: 'سقوط رقم',
    summaryAr: 'مخطط الكتب (200) · عمليات (48044، 47358، 54041) · تحويلات · وضعية الأثاث (4800، 62455، 545).',
    findingAr: 'خطأ مزدوج (نص + حل، ت2): المعطى 58629 لكن الحصر طُبّق على 5862 فقط بعد سقوط الرقم 9.',
  },
  {
    docId: 'DZ-4AP-T1E',
    grade: '4AP',
    titleAr: '4 ابتدائي · اختبار الفصل الأول',
    sourceAr: 'مدرسة الرجاء والتفوق — بوزريعة',
    score35: 26.5,
    status: 'bad',
    statusLabelAr: 'خطأ في الحل',
    summaryAr: 'عمليات (16065، 7911، 38481) · سكان الولايات · منتصف وعمودي · وضعية المشتريات (13050، 51050، 258950 DA).',
    findingAr: 'خطأ مزدوج في الحل (ت3): كُتب 25000g < 4230g < 5000g < 1500g (عكس الرمز + قلب الترتيب).',
  },
  {
    docId: 'DZ-5AP-T1D',
    grade: '5AP',
    titleAr: '5 ابتدائي · فرض الفصل الأول',
    sourceAr: 'مؤسسة أوبينيا تر · نوفمبر 2026',
    score35: 29.0,
    status: 'warn',
    statusLabelAr: 'عشري ف1',
    summaryAr: 'العدد 245680 · تحويلات · جدول الزيت (6010) · الوضعية (55575، 278025، 311975).',
    findingAr: 'إدراج عدد عشري (4,57 m) في الفصل الأول خارج التدرج المعتاد.',
  },
  {
    docId: 'DZ-5AP-T1E',
    grade: '5AP',
    titleAr: '5 ابتدائي · اختبار الفصل الأول',
    sourceAr: 'مدونة بوخشم مريم',
    score35: 28.0,
    status: 'warn',
    statusLabelAr: 'أخطاء طباعية',
    summaryAr: 'تنقيط كامل 10/10 · عمليات (76063، 35173، 60960) · 29600450 · تعامد 3 cm · الوضعية (210، 56700، 59200، 5800 DA).',
    findingAr: 'أخطاء طباعية: كُتب 5000 بدل 65000 في النص، و5200 بدل 59200 في سطر الحل، مع كسر وعشري في الفصل الأول.',
  },
];

export const PRIMARY_RUBRIC_AXES: RubricAxis[] = [
  { labelAr: 'الهيكلة الرسمية', score: 4.3, max: 5 },
  { labelAr: 'السلامة الرياضية', score: 3.8, max: 5 },
  { labelAr: 'التوافق مع المنهاج', score: 4.5, max: 5 },
  { labelAr: 'التدرج الديداكتيكي', score: 4.7, max: 5 },
  { labelAr: 'القيمة التشخيصية', score: 4.6, max: 5 },
  { labelAr: 'عدالة التنقيط', score: 3.6, max: 5 },
  { labelAr: 'الإخراج والطباعة', score: 4.3, max: 5 },
];

export const PRIMARY_CORRECTION_ACTIONS = [
  {
    priority: 'mandatory' as const,
    titleAr: 'تصويب الأخطاء الحسابية في مفاتيح التصحيح (4 مواضيع)',
    detailAr: 'إصلاح ترتيب الكتل في اختبار 4 ابتدائي، واستكمال الرقم 9 في حصر 58629 بفرض 4 ابتدائي، وتصحيح 416 إلى 419 في اختبار 3 ابتدائي، و27 إلى 26 في تقويم 2 ابتدائي، و5000/5200 في اختبار 5 ابتدائي.',
  },
  {
    priority: 'mandatory' as const,
    titleAr: 'تعميم سلّم التنقيط الرسمي على 10 نقاط',
    detailAr: 'موضوعان فقط (اختبار 2 ابتدائي واختبار 5 ابتدائي) التزما بإظهار توزيع النقاط على 10؛ يجب إضافة سلّم تنقيط صريح لباقي المواضيع الثمانية.',
  },
  {
    priority: 'recommended' as const,
    titleAr: 'ضبط التدرّج الفصلي في الخامسة ابتدائي',
    detailAr: 'مراجعة إدراج الأعداد العشرية (4,57 m و3,5 km) والكسور (19/4) في الفصل الأول بما يوافق التوزيع السنوي المعتمد.',
  },
  {
    priority: 'recommended' as const,
    titleAr: 'مراجعة واقعية الأسعار وتواريخ الترويسة',
    detailAr: 'تصحيح تاريخ «2015/12/04» إلى «2025/12/04» وثمن الطابعة المبالغ فيه (258950 DA) في اختبار 4 ابتدائي.',
  },
];

export const STEP_NODE_NAMES: Record<string, string> = {
  'NUM-COUNT': 'العدّ والكميات',
  'NUM-PLACE': 'المراتب والحصر',
  'NUM-COMP': 'المقارنة والترتيب',
  'OPS-ADD': 'الجمع',
  'OPS-SUB': 'الطرح',
  'OPS-MUL': 'الضرب',
  'OPS-DIV': 'القسمة',
  'MEAS-LEN': 'الأطوال',
  'MEAS-CAP': 'السعات',
  'MEAS-MASS': 'الكتل',
  'GEO-SPACE': 'الفضاء',
  'GEO-GRID': 'المرصوفة',
  'GEO-PERP': 'التعامد والتوازي',
  'DATA-CHART': 'الجداول والمخططات',
};

export const PRIMARY_STEP_MAP: StepMapGrade[] = [
  {
    grade: '1AP',
    titleAr: 'السنة الأولى ابتدائي (فرض + اختبار)',
    pointsAr: '10 ن',
    scopeAr: 'العدّ 0–10 · المقارنة · الجمع البسيط (5+3=8) · فوق/تحت وأمام/وراء',
    steps: [
      { code: 'NUM-COUNT', dependsOn: [] },
      { code: 'NUM-COMP', dependsOn: [1] },
      { code: 'OPS-ADD', dependsOn: [2] },
      { code: 'GEO-SPACE', dependsOn: [] },
      { code: 'MEAS-LEN', dependsOn: [] },
    ],
  },
  {
    grade: '2AP',
    titleAr: 'السنة الثانية ابتدائي (تقويم + اختبار)',
    pointsAr: '10 ن',
    hasQualityFlag: true,
    scopeAr: 'الأعداد إلى 99 · العدّ عشرة عشرة · الجمع والطرح العمودي (79، 32) · نقل على مرصوفة',
    steps: [
      { code: 'NUM-PLACE', dependsOn: [] },
      { code: 'NUM-COMP', dependsOn: [1] },
      { code: 'OPS-ADD', dependsOn: [1] },
      { code: 'OPS-SUB', dependsOn: [3] },
      { code: 'GEO-GRID', dependsOn: [] },
    ],
  },
  {
    grade: '3AP',
    titleAr: 'السنة الثالثة ابتدائي (فرض + اختبار)',
    pointsAr: '10 ن',
    hasQualityFlag: true,
    scopeAr: 'الأعداد إلى 999 · عدد العشرات · السعات (L/cL) · المرصوفة · مخطط الأعمدة · وضعية مرحلتين',
    steps: [
      { code: 'NUM-PLACE', dependsOn: [] },
      { code: 'OPS-ADD', dependsOn: [1] },
      { code: 'OPS-SUB', dependsOn: [2] },
      { code: 'MEAS-CAP', dependsOn: [] },
      { code: 'GEO-GRID', dependsOn: [] },
      { code: 'DATA-CHART', dependsOn: [] },
    ],
  },
  {
    grade: '4AP',
    titleAr: 'السنة الرابعة ابتدائي (فرض + اختبار)',
    pointsAr: '10 ن',
    hasQualityFlag: true,
    scopeAr: 'الأعداد إلى 999999 · الضرب في رقم · الكتل (g/dag/hg/kg) · المنتصف والتعامد · وضعية 3 مراحل',
    steps: [
      { code: 'NUM-PLACE', dependsOn: [] },
      { code: 'OPS-MUL', dependsOn: [1] },
      { code: 'OPS-ADD', dependsOn: [2] },
      { code: 'OPS-SUB', dependsOn: [3] },
      { code: 'MEAS-MASS', dependsOn: [] },
      { code: 'GEO-PERP', dependsOn: [] },
      { code: 'DATA-CHART', dependsOn: [] },
    ],
  },
  {
    grade: '5AP',
    titleAr: 'السنة الخامسة ابتدائي (فرض + اختبار)',
    pointsAr: '10 ن',
    hasQualityFlag: true,
    scopeAr: 'الملايين والحصر · الضرب في رقمين والقسمة · التحويلات · المسافة والتعامد · وضعية 4 عمليات',
    steps: [
      { code: 'NUM-PLACE', dependsOn: [] },
      { code: 'OPS-MUL', dependsOn: [1] },
      { code: 'OPS-DIV', dependsOn: [1] },
      { code: 'OPS-ADD', dependsOn: [2] },
      { code: 'OPS-SUB', dependsOn: [4] },
      { code: 'MEAS-LEN', dependsOn: [] },
      { code: 'GEO-PERP', dependsOn: [] },
      { code: 'DATA-CHART', dependsOn: [] },
    ],
  },
];

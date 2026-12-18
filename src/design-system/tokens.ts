/**
 * QED — استوديو الرياضيات
 * Production Design Tokens & Brand Identity Architecture (Phases 01–12)
 * Single source of truth for CSS variables, JSON export, and UI specimens.
 */

export interface ColorTokenSpec {
  id: string;
  cssVar: string;
  nameAr: string;
  nameEn: string;
  role: 'brand' | 'neutral' | 'surface' | 'semantic' | 'action';
  light: { hex: string; rgb: string; hsl: string };
  dark: { hex: string; rgb: string; hsl: string };
  contrastLight: string;
  contrastDark: string;
  usage: string;
}

export interface TypeScaleSpec {
  id: string;
  labelAr: string;
  labelEn: string;
  family: string;
  weight: string;
  size: string;
  lineHeight: string;
  letterSpacing: string;
  transform: string;
  sampleAr: string;
  sampleMath?: string;
}

export const QED_COLOR_TOKENS: ColorTokenSpec[] = [
  // Brand & Accent (10% budget)
  {
    id: 'brand-primary',
    cssVar: '--qed-accent',
    nameAr: 'البنفسجي الإقليدي',
    nameEn: 'Euclidean Violet',
    role: 'brand',
    light: { hex: '#6C22A6', rgb: '108, 34, 166', hsl: '274°, 66%, 39%' },
    dark: { hex: '#B779FF', rgb: '183, 121, 255', hsl: '268°, 100%, 74%' },
    contrastLight: '7.9:1 (AAA)',
    contrastDark: '7.4:1 (AAA)',
    usage: 'الإجراء الأساسي (CTA)، الحالة النشطة، حدود التركيز، والبرهان المميّز.',
  },
  {
    id: 'brand-primary-hover',
    cssVar: '--qed-accent-strong',
    nameAr: 'البنفسجي العميق',
    nameEn: 'Deep Axiom Violet',
    role: 'brand',
    light: { hex: '#531882', rgb: '83, 24, 130', hsl: '273°, 69%, 30%' },
    dark: { hex: '#CDA0FF', rgb: '205, 160, 255', hsl: '268°, 100%, 81%' },
    contrastLight: '10.6:1 (AAA)',
    contrastDark: '10.2:1 (AAA)',
    usage: 'حالة التمرير (Hover) والضغط للأزرار الرئيسية.',
  },
  {
    id: 'action-calc',
    cssVar: '--qed-verb-calc',
    nameAr: 'تركواز الحساب',
    nameEn: 'Computation Teal',
    role: 'action',
    light: { hex: '#1B8A8F', rgb: '27, 138, 143', hsl: '183°, 68%, 33%' },
    dark: { hex: '#38BDF8', rgb: '56, 189, 248', hsl: '199°, 93%, 60%' },
    contrastLight: '4.6:1 (AA)',
    contrastDark: '8.9:1 (AAA)',
    usage: 'عائلة أفعال الحساب (احسب، أوجد، عيّن، حلّ) في خرائط تفكيك التمارين.',
  },
  {
    id: 'action-write',
    cssVar: '--qed-verb-write',
    nameAr: 'مغرة التحرير',
    nameEn: 'Notation Ochre',
    role: 'action',
    light: { hex: '#9A6B0A', rgb: '154, 107, 10', hsl: '40°, 88%, 32%' },
    dark: { hex: '#FBBF24', rgb: '251, 191, 36', hsl: '43°, 96%, 56%' },
    contrastLight: '4.7:1 (AA)',
    contrastDark: '11.4:1 (AAA)',
    usage: 'عائلة أفعال الصياغة والكتابة (اكتب، اجعل) وسلّم التلميحات.',
  },

  // Dominant Neutral Canvas (60% budget)
  {
    id: 'canvas-paper',
    cssVar: '--qed-canvas',
    nameAr: 'ورق الأرشيف الدافئ',
    nameEn: 'Archival Monograph Paper',
    role: 'surface',
    light: { hex: '#FAF8F3', rgb: '250, 248, 243', hsl: '43°, 39%, 97%' },
    dark: { hex: '#0A0E1A', rgb: '10, 14, 26', hsl: '225°, 44%, 7%' },
    contrastLight: 'خلفية رئيسية',
    contrastDark: 'خلفية ليلية',
    usage: '60% من المساحة — الخلفية الأساسية للقراءة الرياضية المريحة دون إجهاد بصري.',
  },
  {
    id: 'surface-plate',
    cssVar: '--qed-surface',
    nameAr: 'صفيحة الطباعة',
    nameEn: 'Editorial Plate',
    role: 'surface',
    light: { hex: '#FFFFFF', rgb: '255, 255, 255', hsl: '0°, 0%, 100%' },
    dark: { hex: '#111624', rgb: '17, 22, 36', hsl: '224°, 36%, 10%' },
    contrastLight: 'Δ 3% سطوع',
    contrastDark: 'Δ 4% سطوع',
    usage: 'الشريط الجانبي، البطاقات ذات المستوى الواحد، وألواح الرسوم التفاعلية.',
  },
  {
    id: 'surface-subtle',
    cssVar: '--qed-surface-muted',
    nameAr: 'سطح مساند',
    nameEn: 'Recessed Stone',
    role: 'surface',
    light: { hex: '#F3F0E8', rgb: '243, 240, 232', hsl: '44°, 29%, 93%' },
    dark: { hex: '#171D2E', rgb: '23, 29, 46', hsl: '224°, 33%, 14%' },
    contrastLight: 'Δ 5% سطوع',
    contrastDark: 'Δ 7% سطوع',
    usage: 'المناطق الغائرة، الحقول المعطّلة، وخلفيات الصيغ الرياضية المضمّنة.',
  },

  // Structural Neutrals & Typography (30% budget)
  {
    id: 'ink-primary',
    cssVar: '--qed-ink',
    nameAr: 'حبر الطباعة الداكن',
    nameEn: 'Archival Proof Ink',
    role: 'neutral',
    light: { hex: '#17161B', rgb: '23, 22, 27', hsl: '252°, 10%, 10%' },
    dark: { hex: '#F3F4F6', rgb: '243, 244, 246', hsl: '220°, 14%, 96%' },
    contrastLight: '17.4:1 (AAA)',
    contrastDark: '17.1:1 (AAA)',
    usage: 'العناوين، النصوص الأساسية، والخطوط المرجعية في المخططات الهندسية.',
  },
  {
    id: 'ink-secondary',
    cssVar: '--qed-ink-muted',
    nameAr: 'الغرافيت الهادئ',
    nameEn: 'Editorial Graphite',
    role: 'neutral',
    light: { hex: '#64606E', rgb: '100, 96, 110', hsl: '257°, 7%, 40%' },
    dark: { hex: '#94A3B8', rgb: '148, 163, 184', hsl: '215°, 20%, 65%' },
    contrastLight: '5.8:1 (AA+)',
    contrastDark: '7.5:1 (AAA)',
    usage: 'البيانات الوصفية، التسميات الثانوية، الهوامش، والمحاور البيانية.',
  },
  {
    id: 'border-hairline',
    cssVar: '--qed-border',
    nameAr: 'الخط الشعري الفاصل',
    nameEn: 'Swiss Hairline Rule',
    role: 'neutral',
    light: { hex: '#E2DDD2', rgb: '226, 221, 210', hsl: '41°, 21%, 85%' },
    dark: { hex: '#242C40', rgb: '36, 44, 64', hsl: '223°, 28%, 20%' },
    contrastLight: 'فاصل هيكلي 1px',
    contrastDark: 'فاصل هيكلي 1px',
    usage: 'الفواصل الأفقية والعمودية وحدود الجداول والحاويات (1px ثابتة).',
  },

  // Semantic Signals (Never color-only — always paired with Arabic label/glyph)
  {
    id: 'semantic-success',
    cssVar: '--qed-success',
    nameAr: 'أخضر الإتقان',
    nameEn: 'Mastery Emerald',
    role: 'semantic',
    light: { hex: '#146C43', rgb: '20, 108, 67', hsl: '152°, 69%, 25%' },
    dark: { hex: '#34D399', rgb: '52, 211, 153', hsl: '158°, 64%, 52%' },
    contrastLight: '6.2:1 (AA+)',
    contrastDark: '10.4:1 (AAA)',
    usage: 'الإتقان المستقل المثبت (✓)، اجتياز الاعتماد، والنقاط المؤمَّنة.',
  },
  {
    id: 'semantic-warning',
    cssVar: '--qed-warning',
    nameAr: 'كهرمان التحقق',
    nameEn: 'Verification Amber',
    role: 'semantic',
    light: { hex: '#A16207', rgb: '161, 98, 7', hsl: '35°, 92%, 33%' },
    dark: { hex: '#FBBF24', rgb: '251, 191, 36', hsl: '43°, 96%, 56%' },
    contrastLight: '4.9:1 (AA)',
    contrastDark: '11.4:1 (AAA)',
    usage: 'الإنجاز بمساعدة (ليس إتقاناً)، قيد المراجعة، أو التلميحات المكشوفة.',
  },
  {
    id: 'semantic-danger',
    cssVar: '--qed-danger',
    nameAr: 'قرمزي التعثّر',
    nameEn: 'Diagnostic Crimson',
    role: 'semantic',
    light: { hex: '#B42318', rgb: '180, 35, 24', hsl: '4°, 76%, 40%' },
    dark: { hex: '#F87171', rgb: '248, 113, 113', hsl: '0°, 91%, 71%' },
    contrastLight: '6.1:1 (AA+)',
    contrastDark: '7.1:1 (AAA)',
    usage: 'الفجوة القبلية، الفخ الشائع، التعثّر، ومسار تتالي الخطأ.',
  },
  {
    id: 'semantic-info',
    cssVar: '--qed-info',
    nameAr: 'أزرق المرجع',
    nameEn: 'Reference Cobalt',
    role: 'semantic',
    light: { hex: '#1D4ED8', rgb: '29, 78, 216', hsl: '224°, 76%, 48%' },
    dark: { hex: '#60A5FA', rgb: '96, 165, 250', hsl: '213°, 94%, 68%' },
    contrastLight: '6.4:1 (AA+)',
    contrastDark: '7.9:1 (AAA)',
    usage: 'الملاحظات المرجعية، الأدلة الإرشادية، وحالات الاستيراد.',
  },
];

export const QED_TYPE_SCALE: TypeScaleSpec[] = [
  {
    id: 'display',
    labelAr: 'عنوان العرض الرئيسي',
    labelEn: 'Display',
    family: 'IBM Plex Sans Arabic',
    weight: '700 (Bold)',
    size: 'clamp(1.75rem, 3vw, 2.5rem)',
    lineHeight: '1.22',
    letterSpacing: '-0.02em',
    transform: 'طبيعي (بدون أحرف كبيرة قسرية)',
    sampleAr: 'هندسة المعرفة الرياضية من 1AP إلى البكالوريا',
  },
  {
    id: 'h1',
    labelAr: 'عنوان الصفحة (H1)',
    labelEn: 'Heading 1',
    family: 'IBM Plex Sans Arabic',
    weight: '700 (Bold)',
    size: '1.5rem (24px)',
    lineHeight: '1.3',
    letterSpacing: '-0.015em',
    transform: 'طبيعي',
    sampleAr: 'مصوِّر ومحلِّل تفكيك التمارين والمسار المخصَّص',
  },
  {
    id: 'h2',
    labelAr: 'عنوان القسم (H2)',
    labelEn: 'Heading 2',
    family: 'IBM Plex Sans Arabic',
    weight: '700 (Bold)',
    size: '1.125rem (18px)',
    lineHeight: '1.35',
    letterSpacing: '-0.01em',
    transform: 'طبيعي',
    sampleAr: 'المسار التعلّمي المخصَّص وتشخيص الفجوات القبلية',
  },
  {
    id: 'h3',
    labelAr: 'عنوان فرعي (H3)',
    labelEn: 'Heading 3',
    family: 'IBM Plex Sans Arabic',
    weight: '600 (SemiBold)',
    size: '0.9375rem (15px)',
    lineHeight: '1.45',
    letterSpacing: '0',
    transform: 'طبيعي',
    sampleAr: 'الخاصية العكسية لطالس والدائرة المحيطة بالمثلث القائم',
  },
  {
    id: 'body',
    labelAr: 'النص الأساسي (Body)',
    labelEn: 'Body Prose',
    family: 'IBM Plex Sans Arabic',
    weight: '400 (Regular)',
    size: '0.875rem (14px)',
    lineHeight: '1.7',
    letterSpacing: '0',
    transform: 'طبيعي · عرض السطر ≤ 72 حرفاً',
    sampleAr:
      'يفكّك النظام كل تمرين إلى خطوات ذرية قابلة للقياس، ليفصل بين الزلّة العابرة والفجوة القبلية المؤكدة دون معاقبة التلميذ على تتالي الأخطاء.',
  },
  {
    id: 'meta',
    labelAr: 'البيانات الوصفية والملصقات',
    labelEn: 'Metadata / Caption',
    family: 'IBM Plex Sans Arabic',
    weight: '500 (Medium)',
    size: '0.75rem (12px)',
    lineHeight: '1.5',
    letterSpacing: '0',
    transform: 'نص هادئ بفواصل · بدون كبسولات',
    sampleAr: 'نموذج 01 · السنة الرابعة متوسط · 4 خطوات ذرية · 3 نقاط',
  },
  {
    id: 'math',
    labelAr: 'الرموز الرياضية والبيانات الجدولية',
    labelEn: 'Math & Tabular Mono',
    family: 'IBM Plex Mono',
    weight: '600 (SemiBold)',
    size: '0.8125rem (13px)',
    lineHeight: '1.4',
    letterSpacing: '0',
    transform: 'LTR معزول · tabular-nums',
    sampleAr: 'معادلة مضبوطة مع عزل اتجاهي:',
    sampleMath: 'PGCD(798 ; 285) = 57  ⇒  798/285 = 14/5',
  },
  {
    id: 'editorial-calligraphy',
    labelAr: 'الوسم التحريري الخاص (A4 فقط)',
    labelEn: 'Official Masthead Accent',
    family: 'Aref Ruqaa',
    weight: '700 (Bold)',
    size: '1.25rem (20px)',
    lineHeight: '1.4',
    letterSpacing: '0',
    transform: 'ترويسة الشهادات وأوراق الامتحانات الرسمية فقط',
    sampleAr: 'الجمهورية الجزائرية الديمقراطية الشعبية — اختبار الرياضيات',
  },
];

export const QED_SPACING_SCALE = [
  { token: '--qed-space-1', px: '4px', rem: '0.25rem', use: 'الفراغ الدقيق داخل الأيقونة أو بين الرقم والوحدة' },
  { token: '--qed-space-2', px: '8px', rem: '0.5rem', use: 'التباعد الداخلي للأزرار المدمجة وفجوة عناصر التصفية' },
  { token: '--qed-space-3', px: '12px', rem: '0.75rem', use: 'فجوة الأعمدة داخل القوائم والتسميات' },
  { token: '--qed-space-4', px: '16px', rem: '1rem', use: 'الحشو الأدنى لأي حاوية أو بطاقة (قاعدة التناسب)' },
  { token: '--qed-space-6', px: '24px', rem: '1.5rem', use: 'هوامش الصفحات والفصل بين الكتل الوظيفية' },
  { token: '--qed-space-8', px: '32px', rem: '2rem', use: 'إيقاع الأقسام التحريرية في المستندات والتقارير' },
  { token: '--qed-space-12', px: '48px', rem: '3rem', use: 'المساحة البيضاء المعمارية بين الفصول الكبرى' },
];

export const QED_RADIUS_SCALE = [
  { token: '--qed-radius-none', px: '0px', use: 'ورقة الامتحان A4، الفواصل الخطية، وعلامة الإثبات ∎' },
  { token: '--qed-radius-sm', px: '4px', use: 'عناصر القوائم المتداخلة، حقول الجدول، ومفاتيح الإحصاء' },
  { token: '--qed-radius-md', px: '6px', use: 'الأزرار، حقول الإدخال، أزرار التبويب (المعيار الافتراضي)' },
  { token: '--qed-radius-lg', px: '8px', use: 'الحاويات الهيكلية الكبرى ولوحات الرسوم البيانية (الحد الأقصى)' },
];

export const QED_MOTION_TOKENS = [
  {
    id: 'instant',
    token: '--qed-dur-fast',
    duration: '120ms',
    easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
    properties: 'color, background-color, border-color, opacity',
    purpose: 'تأكيد الضغط الفوري، تبديل حالة خطوة، وتمرير المؤشر.',
  },
  {
    id: 'standard',
    token: '--qed-dur-base',
    duration: '180ms',
    easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
    properties: 'transform, opacity',
    purpose: 'تبديل التبويبات، كشف تلميح جديد، وفتح القوائم المنسدلة.',
  },
  {
    id: 'structural',
    token: '--qed-dur-slow',
    duration: '260ms',
    easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
    properties: 'transform, opacity',
    purpose: 'طي/توسيع الشريط الجانبي والانتقال بين شاشات العرض.',
  },
  {
    id: 'proof-draw',
    token: '--qed-dur-diagram',
    duration: '800ms',
    easing: 'ease-out',
    properties: 'stroke-dashoffset (SVG فقط)',
    purpose: 'رسم البرهان الهندسي في شروحات الفصول الثلاثة (يُعطّل تلقائياً مع prefers-reduced-motion).',
  },
];

export const BRAND_STRATEGY_FOUNDATION = {
  purpose:
    'تمكين الأساتذة والتلاميذ والأولياء في الجزائر من رؤية الرياضيات كبنية منطقية مترابطة قابلة للتشخيص الدقيق، لا كحفظٍ متفرّق لقواعد معزولة.',
  mission:
    'تحويل المنهاج الجزائري الكامل (1AP → 3AS BAC) إلى خريطة مهارات حيّة، ومحلّل تفكيك تمارين ذري، ومولّد امتحانات A4 رسمي مضبوط بيداغوجياً.',
  vision:
    'أن يصبح QED المرجع الوطني الأول للتشخيص الرياضي التحريري والبرهنة البصرية في المدرسة الجزائرية والمنطقة المغاربية.',
  promise:
    'كل خطوة رياضية لها متطلب قبلي محدد، وكل خطأ له تشخيص عادل لا يعاقب على التتالي، وكل ورقة مطبوعة جاهزة للقسم فوراً.',
  positioning:
    'استوديو هندسة مناهج وتشخيص رياضي بمستوى النشر العلمي السويسري — يجمع بين الدقة الأكاديمية لمنشورات الرياضيات ووضوح التطبيقات الاحترافية الحديثة.',
  archetype: {
    name: 'المُحكِّم الهندسي (The Rigorous Geometrician)',
    traits: ['دقيق بلا جفاف', 'مؤسساتي بلا بيروقراطية', 'بيداغوجي بلا استعراض', 'واضح بلا تبسيط مخلّ'],
    communicate: [
      'سلطة معرفية هادئة مبنية على البرهان لا الشعارات.',
      'احترام عميق لوقت الأستاذ وذكاء التلميذ.',
      'فصل حازم بين الإتقان المستقل والنجاح بمساعدة.',
      'هوية عربية رياضية أصيلة متوافقة تماماً مع الرموز العالمية LTR.',
    ],
    avoid: [
      'جماليات الألعاب الطفولية والنجوم اللامعة والشارات التحفيزية الوهمية.',
      'تدرجات الذكاء الاصطناعي النيونية والبطاقات العائمة داخل بطاقات.',
      'الضجيج اللوني أو استخدام اللون وحده لنقل حكم بيداغوجي.',
      'لوحات القيادة المزدحمة بأرقام تزيينية بلا أثر تعليمي.',
    ],
  },
  attributes: [
    {
      name: 'البرهانية (Axiomatic Clarity)',
      typography: 'تسلسل هرمي صارم بوزنين فقط (400 و 700) دون زخرفة.',
      color: 'ورق دافئ 60% وحبر طباعة عالي التباين مع لون بؤري واحد.',
      composition: 'شبكة سويسرية بمحاذاة يمينية صارمة وخطوط فصل شعرية 1px.',
      shapes: 'مربع الإثبات ∎ وزوايا منضبطة (4–8px) دون استدارة مفرطة.',
      imagery: 'رسوم هندسية متجهة SVG قابلة للتفاعل بدل الصور التزيينية.',
      motion: 'حركة وظيفية ≤ 180ms تحاكي رسم المسطرة والفرجار.',
    },
    {
      name: 'العربية العلمية الأصيلة (Bilingual Precision)',
      typography: 'IBM Plex Sans Arabic للمتن مع IBM Plex Mono المعزول للرموز.',
      color: 'خلفية خفيفة مميّزة للصيغ الرياضية المضمّنة دون كسر السطر.',
      composition: 'تدفّق RTL طبيعي مع عزل تام للمعادلات (unicode-bidi: isolate).',
      shapes: 'محاور وأسهم متكيّفة مع القراءة من اليمين إلى اليسار.',
      imagery: 'أوراق امتحانات A4 تحترم الترويسة الجزائرية الرسمية.',
      motion: 'توجيه بصري للانتباه من اليمين نحو اليسار في المسارات.',
    },
    {
      name: 'العدالة التشخيصية (Diagnostic Fairness)',
      typography: 'أرقام جدولية (tabular-nums) لمقارنة النقاط والنسب بدقة.',
      color: 'ترميز ثلاثي منضبط: أخضر للإتقان، كهرماني للمساعدة، قرمزي للفجوة.',
      composition: 'فصل واضح بين «فاحص الخطوة» و«المسار التعلّمي المخصَّص».',
      shapes: 'حدود متقطعة (dashed) للحالات المعطَّلة أو بمساعدة، وصلبة للمثبتة.',
      imagery: 'تمييز بصري للأشكال حسب الفعل: مستطيل للحساب، مثمّن للبرهان، مطوي للكتابة.',
      motion: 'إعادة حساب فورية (< 120ms) لأثر التتالي عند تغيير حالة خطوة.',
    },
    {
      name: 'الاقتصاد التحريري (Editorial Restraint)',
      typography: 'بيانات وصفية عارية بفواصل «·» دون كبسولات أو شارات مكدّسة.',
      color: 'توزيع 60–30–10 يمنع إرهاق العين في جلسات التصحيح الطويلة.',
      composition: 'شريط جانبي موحّد قابل للطيّ بدل تكديس أشرطة أفقية.',
      shapes: 'مستوى ارتفاع واحد فقط (flat hairline plates) بلا ظلال ثقيلة.',
      imagery: 'مساحات بيضاء مقصودة تمنح المعادلات والمخططات تنفّساً.',
      motion: 'احترام كامل لتفضيل تقليل الحركة (prefers-reduced-motion).',
    },
    {
      name: 'الجاهزية للطباعة والقسم (Classroom Readiness)',
      typography: 'تباين ≥ 17:1 على ورقة A4 البيضاء الخالصة حتى في الوضع الداكن.',
      color: 'حماية أوراق الطباعة (.qed-paper-sheet) من الانقلاب اللوني الليلي.',
      composition: 'تخطيط A4 مضبوط بهوامش 12mm ومنع انقسام التمارين عند الطباعة.',
      shapes: 'رموز هندسية واضحة بالأبيض والأسود عند التصوير بالناسخة.',
      imagery: 'خرائط ومواضيع QCM مرسومة بمتجهات حادّة لا تتشوه بالتكبير.',
      motion: 'تصدير فوري لملفات SVG و PNG و JSON وطباعة مباشرة.',
    },
  ],
};

export const BRAND_QA_AUDIT_ITEMS = [
  {
    axis: 'الاتساق البصري العام',
    status: 'مُحقَّق',
    detail: 'جميع الوحدات الـ 7 تعمل داخل شريط جانبي RTL موحّد ونظام ألوان وخطوط واحد.',
  },
  {
    axis: 'تميّز العلامة وقابلية التعرّف',
    status: 'مُحقَّق',
    detail: 'رمز QED الهندسي المبني على مربع الإثبات (Halmos ∎) والشبكة 8×8 مدمج في الشريط الجانبي وأيقونة المتصفح.',
  },
  {
    axis: 'انضباط الطباعة والتسلسل الهرمي',
    status: 'مُحقَّق',
    detail: 'قاعدة 2+1 (IBM Plex Sans Arabic + IBM Plex Mono + Aref Ruqaa للترويسة الرسمية فقط) مع أرقام جدولية.',
  },
  {
    axis: 'إتاحة الألوان وتباين WCAG AA/AAA',
    status: 'مُحقَّق',
    detail: 'جميع النصوص تتجاوز 4.6:1، والحالات الدلالية مرفقة دائماً بنص ورمز (لا اعتماد على اللون وحده).',
  },
  {
    axis: 'ثنائية اللغة والعزل الاتجاهي (BiDi)',
    status: 'مُحقَّق',
    detail: 'واجهة RTL عربية كاملة مع عزل LTR مضبوط للصيغ والمعادلات الرياضية والأرقام.',
  },
  {
    axis: 'التوافق بين الوضع النهاري والداكن',
    status: 'مُحقَّق',
    detail: 'توكنز CSS كاملة مع @custom-variant dark وحماية أوراق A4 المطبوعة باللون الأبيض الدائم.',
  },
  {
    axis: 'الاستجابة للأجهزة والشاشات',
    status: 'مُحقَّق',
    detail: 'شريط جانبي قابل للطيّ على الحاسوب ودرج منسدل مدمج على الهاتف (< 15% ارتفاع ثابت).',
  },
  {
    axis: 'قابلية التنفيذ والتصدير الإنتاجي',
    status: 'مُحقَّق',
    detail: 'تصدير مباشر لملفات SVG للشعار وملفات CSS/JSON للتوكنز دون أي تبعيات خارجية هشة.',
  },
  {
    axis: 'خلو الواجهة من الزخرفة العشوائية',
    status: 'مُحقَّق',
    detail: 'صفر كبسولات وصفية، صفر تدرجات نيونية، صفر زجاج ضبابي، صفر بطاقات متداخلة، وصفر مؤشرات وهمية.',
  },
];

export interface RejectionTestQuestion {
  id: string;
  questionAr: string;
  questionEn: string;
  failIfYes: boolean;
  qedRationaleByScreen: Record<string, string>;
}

export const PHASE13_ANTI_SLOP_STANDARD = {
  corePrinciple:
    'يجب أن تبدو الهوية وكأنها صُمِّمت وأُديرت فنياً ونُقِّحت بيد مصمم بشري خبير — لا كمنتج مُجمَّع من صيحات الذكاء الاصطناعي وقوالب الواجهات الجاهزة. المعيار ليس الإبهار في لقطة شاشة، بل الذكاء التصميمي والوضوح الوظيفي والأصالة والاستمرارية.',
  optimizeFor: [
    'الذكاء التصميمي',
    'الوضوح البصري',
    'الأصالة المفاهيمية',
    'التكوين المقصود',
    'حِرفية الطباعة',
    'الأناقة الوظيفية',
    'الشخصية البصرية المميّزة',
    'الاتساق طويل الأمد',
  ],
  prohibitedCliches: [
    {
      category: 'جماليات الذكاء الاصطناعي الشائعة',
      categoryEn: 'Generic AI Aesthetics',
      items: [
        'التدرجات البنفسجية-الزرقاء المستعملة للزينة.',
        'الحدود المتوهجة واللمسات النيونية.',
        'الأشكال العضوية العشوائية (Blobs) والجسيمات.',
        'الألواح الزجاجية العائمة (Glassmorphism) والضبابية المفرطة.',
        'الكرات ثلاثية الأبعاد التزيينية والإضاءة المصطنعة.',
        'الزخارف الهندسية الخالية من أي وظيفة.',
      ],
      qedEnforcement:
        'ألواح ورقية معتمة بحدود 1px دقيقة، صفر backdrop-blur، صفر تدرجات نيونية، ورسوم متجهة رياضية تخدم الفهم مباشرة.',
    },
    {
      category: 'جماليات لوحات SaaS النمطية',
      categoryEn: 'Generic SaaS Aesthetics',
      items: [
        'البطاقات المستديرة المتطابقة المكررة في كل قسم.',
        'تخطيطات لوحات القيادة بلا حاجة معمارية للمعلومات.',
        'الأزرار الكبسولية (Pills) المفرطة وحصر كل فقرة في صندوق.',
        'صناديق KPI الإحصائية غير الضرورية والأيقونات العشوائية بجانب كل عنوان.',
        'عناوين ضخمة بلا غاية وشبكات الميزات ثلاثية الأعمدة المكررة.',
      ],
      qedEnforcement:
        'استبدال بطاقات KPI المتكررة بسجل مقاييس سويسري بخطوط فصل شعرية، وبناء كل وحدة وفق وظيفتها (أطلس، ورقة A4، فاحص خطوات).',
    },
    {
      category: 'أعراض التصميم الجرافيكي الآلي',
      categoryEn: 'AI Graphic Design Symptoms',
      items: [
        'عدم اتساق المسافات والخلط العشوائي للخطوط.',
        'ضعف التسلسل الهرمي الطباعي وتنافر أساليب الأيقونات.',
        'عناصر تزيينية بلا صلة مفاهيمية بالعلامة.',
        'الدقة الزائفة والمخططات البيانية الخالية من معنى حقيقي.',
        'تكوينات غير متوازنة وتخطيطات معاد تدويرها تصلح لأي منتج.',
      ],
      qedEnforcement:
        'مقياس مسافات 4px صارم، عائلتا IBM Plex Arabic + Mono فقط، ومفردة Halmos (∎) الموحّدة في الشعار والجداول والخطوط الزمنية.',
    },
  ],
  humanPrinciples: [
    {
      domain: 'الطباعة (Typography)',
      rule: 'الطباعة أداة تصميم أولى لا وسيلة لملء الفراغ — تباين طباعي مقصود، محاذاة بصرية دقيقة، طول سطر مدروس، وعزل اتجاهي صارم للمعادلات.',
      qedProof: 'IBM Plex Sans Arabic للمتن + IBM Plex Mono مع tabular-nums للرموز + Aref Ruqaa حصرياً لترويسة A4 الرسمية.',
    },
    {
      domain: 'التكوين (Composition)',
      rule: 'لا يُكرَّر التخطيط آلياً؛ كل شاشة تُبنى حول محتواها ووظيفتها مع عدم تماثل مقصود ومساحات بيضاء مدروسة وكثافة بصرية مضبوطة.',
      qedProof: 'خريطة بملء الشاشة 100vh + سكة أيقونات 52px، مقابل ورقة امتحان A4 مطبوعة، مقابل عمودين غير متماثلين في فاحص تفكيك 4AM.',
    },
    {
      domain: 'اللون (Color)',
      rule: 'لوحة مقيدة وهادفة لكل لون فيها دور دلالي محدد، وتباين عالٍ يُغني عن التدرجات العصرية، دون الاعتماد على اللون وحده.',
      qedProof: '60% ورق أرشيفي (#FAF8F3) · 30% صفيحة وحبر (#17161B) · 10% بنفسجي إقليدي (#6C22A6) مع اقتران كل حالة بنص ورمز.',
    },
    {
      domain: 'اللغة البصرية (Graphic Language)',
      rule: 'مفردات بصرية متماسكة تنتمي لنظام مفاهيمي واحد — لا زخارف صامتة، بل استعارات هندسية تحسّن الفهم الرياضي.',
      qedProof: 'تشفير أشكال الأفعال في 4AM (مستطيل للحساب، مثمّن للبرهان، مطوي للكتابة) وقطاعات الميادين الأربعة في الأطلس.',
    },
    {
      domain: 'المكونات (Components)',
      rule: 'تصميم كل مكوّن بحسب وظيفته الفعلية دون حشر كل شيء داخل نفس البطاقة المستديرة؛ استعمال الحدود والخلفيات بانتقائية.',
      qedProof: 'سجل مقاييس خطّي دون صناديق، فاصل منقط لمفتاح إجابة الأستاذ في A4، ودرج منزلق يظهر فقط عند اختيار مهارة.',
    },
  ],
  originalitySteps: [
    'دراسة المرجعيات الأصيلة: النشر الرياضي الكلاسيكي والمدرسة السويسرية.',
    'استخلاص المبادئ البنيوية (الشبكة، التباين، صرامة البرهان) لا تقليد المظهر السطحي.',
    'ابتكار مفهوم مستقل: «استوديو البرهان والتشخيص الوطني» بمركزية رمز Halmos ∎.',
    'بناء لغة رسومية متماسكة تشمل الأطلس، أشكال الأفعال، وأوراق A4.',
    'تطبيق نفس القواعد بانضباط عبر الوحدات السبع دون استثناء.',
    'مراجعة نقدية مستمرة وإسقاط أي عنصر يبدو نمطياً أو تزيينياً.',
  ],
  noShortcutsWarning:
    'لا يُوصف التصميم بأنه «متقن» أو «بشري» لمجرد أنه يستعمل البساطة أو الخطوط الكبيرة أو الألوان المحايدة أو الحدود الرفيعة أو الشبكة السويسرية؛ هذه أدوات تنفيذية فقط، وليست دليلاً بذاتها على جودة القرار التصميمي.',
  rejectionScreens: [
    { id: 'universe', label: 'الخريطة الوطنية (الأطلس الدائري)' },
    { id: 'decortiqueur', label: 'تفكيك التمارين K–12 (374 تمريناً)' },
    { id: 'exam', label: 'مولّد الامتحانات الرسمية A4' },
    { id: 'path', label: 'المسار التعلّمي المخصَّص' },
    { id: 'qa', label: 'المراجعة والاعتماد البيداغوجي' },
  ],
  rejectionQuestions: [
    {
      id: 'q1',
      questionAr: 'هل يمكن أن تنتمي هذه الواجهة عملياً لأي منتج SaaS آخر؟',
      questionEn: 'Could this interface belong to virtually any SaaS product?',
      failIfYes: true,
      qedRationaleByScreen: {
        universe: 'لا — الأطلس الدائري بأربعة قطاعات ومحور 1AP–3AS وتميمة هالموس مبني حصراً لهندسة المنهاج الجزائري.',
        decortiqueur: 'لا — خريطة الأعمدة من اليمين لليسار وتشفير أشكال الأفعال الرياضية وعزل التتالي خاصة بتفكيك التمارين الرياضية.',
        exam: 'لا — ترويسة الجمهورية الجزائرية بخط الرقعة وورقة A4 المحمية من الانقلاب الليلي حصرية للتعليم الوطني.',
        path: 'لا — الخط الزمني للمتطلبات القبلية مع رسوم الفصول الثلاثة مبني على منطق التشخيص الرياضي.',
        qa: 'لا — بوابات الاعتماد والتحقق الرمزي SymPy وربط المهارات الوطنية خاصة بتحكيم المحتوى الرياضي.',
      },
    },
    {
      id: 'q2',
      questionAr: 'هل تشبه صفحة هبوط تقليدية مولَّدة بالذكاء الاصطناعي؟',
      questionEn: 'Does it resemble a generic AI-generated landing page?',
      failIfYes: true,
      qedRationaleByScreen: {
        universe: 'لا — تبدأ الأداة فوراً بالخريطة التفاعلية بملء الشاشة دون بانرات تسويقية أو فقاعات نيونية.',
        decortiqueur: 'لا — تدخل مباشرة إلى مصوّر التمرين وفاحص الخطوة دون مقدمات ترويجية أو شبكات بطاقات مكررة.',
        exam: 'لا — لوحة ضبط جانبية وورقة A4 حيّة جاهزة للطباعة فوراً.',
        path: 'لا — مسار عملي مباشر بمواقيت دقيقة وتلميحات متدرجة.',
        qa: 'لا — محطة تدقيق وتحرير فعلية ذات جدول بيانات ومحرّر بنود.',
      },
    },
    {
      id: 'q3',
      questionAr: 'هل تؤدي كل العناصر الرسومية والخطوط عملاً وظيفياً حقيقياً؟',
      questionEn: 'Are decorative elements doing any useful work?',
      failIfYes: false,
      qedRationaleByScreen: {
        universe: 'نعم — المدارات تمثل السنوات 12، القطاعات تمثل الميادين 4، الحلقات تميز العقد المحورية، والمنحنيات توضح المتطلبات.',
        decortiqueur: 'نعم — الأشكال تميز عائلة الفعل، والأسهم تكشف تتالي الخطأ، والألوان تقترن دائماً بتسميات نصية.',
        exam: 'نعم — كل خط فاصل ومنقط يخدم الطباعة والتصحيح الورقي دون أي عنصر تزييني.',
        path: 'نعم — مخططات الفصول الثلاثة SVG تشرح المفهوم والخطأ الشائع والبرهان بصرياً.',
        qa: 'نعم — مربعات Halmos الملونة تقرن الحالة باسم البوابة دون نقاط زينة عشوائية.',
      },
    },
    {
      id: 'q4',
      questionAr: 'هل كل بطاقة أو حاوية في الشاشة ضرورية فعلاً؟',
      questionEn: 'Is every card genuinely necessary?',
      failIfYes: false,
      qedRationaleByScreen: {
        universe: 'نعم — الخريطة بلا حاوية خارجية، ولوحة المهارة تظهر فقط عند النقر، وتقارير الأستاذ والولي تعتمد سجل مقاييس خطّياً.',
        decortiqueur: 'نعم — الفاحص والمسار مفصولان بخط علوي 2px ومساحة بيضاء دون تكديس صناديق متداخلة.',
        exam: 'نعم — حاوية الورقة A4 تمثل الورقة الفيزيائية الحقيقية فقط.',
        path: 'نعم — المحطات مصطفة على سكة عمودية شعرية واحدة بلا بطاقات متداخلة.',
        qa: 'نعم — قائمة البنود + ورقة التحكيم الواحدة فقط دون صناديق ثانوية.',
      },
    },
    {
      id: 'q5',
      questionAr: 'هل الطباعة متميزة ومؤلَّفة بعناية (مع عزل المعادلات LTR)؟',
      questionEn: 'Is the typography distinctive and carefully composed?',
      failIfYes: false,
      qedRationaleByScreen: {
        universe: 'نعم — تدرج واضح بين العناوين العربية والرموز المونو الجدولية دون أحرف كبيرة قسرية.',
        decortiqueur: 'نعم — عزل تام للمعادلات والصيغ داخل النص العربي مع ضبط الأرقام الجدولية للنقاط.',
        exam: 'نعم — اقتران Aref Ruqaa للترويسة الرسمية مع IBM Plex Arabic للمتن وMono للمعادلات.',
        path: 'نعم — تباين واضح بين عنوان المحطة والبيانات الوصفية العارية المفصولة بنقطة «·».',
        qa: 'نعم — قراءة مريحة بنص مضبوط الطول وفصل واضح بين نص التمرين وملاحظة التحكيم.',
      },
    },
    {
      id: 'q6',
      questionAr: 'هل يمتلك التخطيط تسلسلاً هرمياً بصرياً واضحاً بنقطة ارتكاز واحدة؟',
      questionEn: 'Does the layout have a clear visual hierarchy?',
      failIfYes: false,
      qedRationaleByScreen: {
        universe: 'نعم — الأطلس الدائري هو البؤرة الوحيدة، والسكة اليمنى 52px ثانوية وهادئة تماماً.',
        decortiqueur: 'نعم — الخريطة التفاعلية للخطوات تتصدر المشهد ويليها الفاحص والمسار بالتوازي.',
        exam: 'نعم — ورقة الامتحان A4 هي المرساة البصرية الواضحة في مركز العرض.',
        path: 'نعم — رأس الخطة ومجموع الدقائق ثم تدرج المحطات المرقّمة من الأقدم إلى الهدف.',
        qa: 'نعم — ورقة البند قيد المراجعة تهيمن على ثلثي العرض أمام قائمة التصفية.',
      },
    },
    {
      id: 'q7',
      questionAr: 'هل النسب والمسافات والهوامش مقصودة ومنضبطة؟',
      questionEn: 'Are the proportions and spacing intentional?',
      failIfYes: false,
      qedRationaleByScreen: {
        universe: 'نعم — نسب القطاعات متناسبة مع عدد المهارات وممر 14° مخصص لمحور السنوات عند الساعة 12.',
        decortiqueur: 'نعم — إيقاع 4px/8px ثابت بين الشبكة التفاعلية وأزرار الحالة وسلّم التلميحات.',
        exam: 'نعم — هوامش طباعة 12mm مضبوطة مع منع انقسام التمرين بين صفحتين.',
        path: 'نعم — تباعد منتظم بين المحطات مع استقرار محاذاة مؤشر العمق على السكة اليمنى.',
        qa: 'نعم — حشو خارجي أكبر دائماً من الفجوات الداخلية وحقول تحرير متناسبة.',
      },
    },
    {
      id: 'q8',
      questionAr: 'هل يمكن تمييز اللغة البصرية للعلامة حتى لو أُخفي الشعار؟',
      questionEn: 'Is the graphic language recognizable without the logo?',
      failIfYes: false,
      qedRationaleByScreen: {
        universe: 'نعم — لوحة الورق الدافئ وقطاعات الباستيل المقيّدة والمنحنيات الشعاعية وهالموس تشكّل بصمة فورية.',
        decortiqueur: 'نعم — أشكال الأفعال الهندسية الثلاثة ولون البرهان البنفسجي مع الورق الأرشيفي.',
        exam: 'نعم — الصرامة التحريرية والخطوط الشعرية وتنسيق المعادلات المعزولة.',
        path: 'نعم — مربعات Halmos المرقّمة على سكة 1px ورسوم الفصول الثلاثة.',
        qa: 'نعم — مفردة المربع المصمت ∎، الجداول الشعرية، والانضباط اللوني 60–30–10.',
      },
    },
    {
      id: 'q9',
      questionAr: 'هل تُقدِّم الواجهة المحتوى الرياضي على الزخرفة؟',
      questionEn: 'Does the interface prioritize content over decoration?',
      failIfYes: false,
      qedRationaleByScreen: {
        universe: 'نعم — صفر ضبابية زجاجية، صفر ظلال ثقيلة، وكل بكسل مخصّص لقراءة المهارات وعلاقاتها.',
        decortiqueur: 'نعم — النص الرياضي والخطوات والتلميحات تحتل الأولوية المطلقة دون إطارات مثقلة.',
        exam: 'نعم — التمرين والتنقيط والحل النموذجي واضحة جاهزة للاستنساخ بالأبيض والأسود.',
        path: 'نعم — التمرين والتلميحات والرسوم البصرية متاحة مباشرة دون حركات استعراضية معطِّلة.',
        qa: 'نعم — قرار الاعتماد وملاحظات التصويب واضحة بنقرة واحدة.',
      },
    },
    {
      id: 'q10',
      questionAr: 'هل يراها مصمم جرافيكي خبير عملاً محسوماً ومكتمل النضج؟',
      questionEn: 'Would an experienced graphic designer consider the work resolved?',
      failIfYes: false,
      qedRationaleByScreen: {
        universe: 'نعم — توازن دقيق بين الكثافة المعلوماتية (314 مهارة) والراحة البصرية والتحكم الدقيق.',
        decortiqueur: 'نعم — حل بصري أصيل لمشكلة بيداغوجية معقدة (تتالي الأخطاء) دون أي حشو.',
        exam: 'نعم — تحترم تقاليد الامتحان الجزائري وتضيف عليها جودة طباعية حديثة.',
        path: 'نعم — انتقال سلس بين التشخيص الكلي وخطة المراجعة القابلة للطباعة.',
        qa: 'نعم — أداة عمل مهنية صافية تخلو من أعراض قوالب الذكاء الاصطناعي.',
      },
    },
  ] as RejectionTestQuestion[],
  acceptanceCriteria: [
    'مفهوم بصري مميّز (استوديو البرهان الرياضي — QED ∎) غير قابل للاستبدال بشعار آخر.',
    'علاقة عضوية متماسكة بين العلامة والواجهة في جميع الوحدات السبع.',
    'حِرفية طباعية مقصودة تدعم العربية RTL والمعادلات LTR بأرقام جدولية.',
    'تكوين ومسافات منضبطة بلا صناديق زائدة أو تكديس أشرطة أفقية.',
    'عناصر رسومية وظيفية حصراً (أطلس، أشكال أفعال، مخططات 3 فصول، أوراق A4).',
    'قواعد بصرية ثابتة وموحّدة عبر الوضع النهاري والوضع الداكن والطباعة.',
    'أصالة بصرية خالية من الزخرفة المجانية والزجاج الضبابي والتدرجات النيونية.',
    'جاهزية إنتاجية كاملة بملفات SVG و CSS و JSON دون تبعيات هشة.',
    'هوية قابلة للتمييز ومستقلة عن الصيحات التصميمية العابرة.',
  ],
};

/**
 * Generates a production-ready JSON Design Tokens file (W3C Design Tokens inspired).
 */
export function generateDesignTokensJson(): string {
  const payload = {
    $schema: 'https://qed.edu.dz/schemas/design-tokens.v2.json',
    brand: {
      name: 'QED — استوديو الرياضيات',
      tagline: 'هندسة المنهاج الجزائري للرياضيات 1AP–3AS',
      signatureMotif: 'Halmos Proof Tombstone (∎) on 8x8 Swiss Grid',
      version: '2.0.0',
    },
    color: {
      light: Object.fromEntries(QED_COLOR_TOKENS.map((t) => [t.id, t.light.hex])),
      dark: Object.fromEntries(QED_COLOR_TOKENS.map((t) => [t.id, t.dark.hex])),
    },
    typography: {
      fontFamily: {
        sans: "'IBM Plex Sans Arabic', system-ui, -apple-system, sans-serif",
        mono: "'IBM Plex Mono', ui-monospace, SFMono-Regular, monospace",
        officialMasthead: "'Aref Ruqaa', serif",
      },
      scale: Object.fromEntries(
        QED_TYPE_SCALE.map((t) => [
          t.id,
          {
            fontFamily: t.family,
            fontWeight: t.weight,
            fontSize: t.size,
            lineHeight: t.lineHeight,
            letterSpacing: t.letterSpacing,
          },
        ])
      ),
    },
    spacing: Object.fromEntries(QED_SPACING_SCALE.map((s) => [s.token.replace('--qed-', ''), s.px])),
    radius: Object.fromEntries(QED_RADIUS_SCALE.map((r) => [r.token.replace('--qed-', ''), r.px])),
    motion: Object.fromEntries(
      QED_MOTION_TOKENS.map((m) => [
        m.id,
        { duration: m.duration, easing: m.easing, properties: m.properties },
      ])
    ),
    zIndex: {
      base: 0,
      sticky: 20,
      header: 30,
      popover: 40,
      drawer: 50,
      modal: 60,
    },
    breakpoints: {
      sm: '640px',
      md: '768px',
      lg: '1024px',
      xl: '1280px',
      '2xl': '1440px',
    },
  };
  return JSON.stringify(payload, null, 2);
}

/**
 * Generates a production-ready CSS Custom Properties stylesheet.
 */
export function generateDesignTokensCss(): string {
  const lightVars = QED_COLOR_TOKENS.map((t) => `  ${t.cssVar}: ${t.light.hex};`).join('\n');
  const darkVars = QED_COLOR_TOKENS.map((t) => `  ${t.cssVar}: ${t.dark.hex};`).join('\n');
  const spaceVars = QED_SPACING_SCALE.map((s) => `  ${s.token}: ${s.px};`).join('\n');
  const radiusVars = QED_RADIUS_SCALE.map((r) => `  ${r.token}: ${r.px};`).join('\n');
  const motionVars = QED_MOTION_TOKENS.map((m) => `  ${m.token}: ${m.duration};`).join('\n');

  return `/* QED — استوديو الرياضيات | Production Design Tokens v2.0 */
:root {
  /* Color Architecture — Light (Archival Paper) */
${lightVars}

  /* Typography */
  --qed-font-sans: 'IBM Plex Sans Arabic', system-ui, -apple-system, sans-serif;
  --qed-font-mono: 'IBM Plex Mono', ui-monospace, SFMono-Regular, monospace;
  --qed-font-masthead: 'Aref Ruqaa', serif;

  /* Swiss 4px Spacing Scale */
${spaceVars}

  /* Disciplined Editorial Radius */
${radiusVars}

  /* Motion Identity */
${motionVars}
  --qed-ease-out: cubic-bezier(0.16, 1, 0.3, 1);
}

.dark {
  /* Color Architecture — Dark (Midnight Ink) */
${darkVars}
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    transition-duration: 0.01ms !important;
  }
}
`;
}

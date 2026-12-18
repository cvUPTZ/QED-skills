import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Maximize2,
  MoreHorizontal,
  Play,
  Square,
  X,
} from 'lucide-react';
import { NODE_BY_ID, PREREQS_MAP } from '../lib/curriculum';
import { MathText } from './MathText';

export type DiagItemStatus = 'unmeasured' | 'verified' | 'uncertain' | 'gap_suspected';
export type DiagProbeVerdict = 'gap' | 'ok';

export interface DiagExamItem {
  code: string;
  week: number;
  label: string;
  skills: string[];
  probe: string;
  propagation: string;
  plan: string[];
}

export interface DiagExamPreset {
  name: string;
  week?: number;
  states: Record<string, DiagItemStatus>;
  probes: Record<string, DiagProbeVerdict>;
}

export interface DiagExamModel {
  id: '4am-int' | '4am-full' | '3am-full';
  title: string;
  subtitle: string;
  grade: string;
  hasTimeline: boolean;
  items: DiagExamItem[];
  presets: DiagExamPreset[];
}

export const DIAGNOSTIC_EXAMS: Record<DiagExamModel['id'], DiagExamModel> = {
  '4am-int': {
    id: '4am-int',
    title: 'الوضعية الإدماجية 4AM (فيثاغورس · طالس · PGCD)',
    subtitle: 'دمج فيثاغورس والنسب المثلثية وطالس المباشرة والعكسية وPGCD مع عزل تراكم الخطأ',
    grade: '4AM',
    hasTimeline: false,
    items: [
      {
        code: 'س1',
        week: 6,
        label: 'حساب الوتر BC (فيثاغورس)',
        skills: ['3AM-009'],
        probe: 'في مثلث قائم في A حيث AB=3 و AC=4، هل BC = 5 أم 7؟',
        propagation: 'إذا أخطأ في BC ثم ضرب قيمته الخاطئة في 1/4 في س3، فطالس سليمة والخلل في فيثاغورس فقط.',
        plan: [
          'تفكيك العائق: التحقق أن الوتر أطول ضلع (BC² = AB² + AC²)',
          'تدريب موجّه: مثلث قائم (6, 8, 10)',
          'تحويل مستقل: AB=60, AC=144 ← BC=156 (0 تلميحات)',
          'احتفاظ مؤجّل (5–7 أيام): مثلث (5, 12, 13)',
        ],
      },
      {
        code: 'س2',
        week: 8,
        label: 'حساب tan(ABC) وقيس الزاوية',
        skills: ['4AM-005'],
        probe: 'في المثلث ABC القائم في A، ما الضلع المقابل وما الضلع المجاور للزاوية B؟',
        propagation: 'الخلط بين المقابل والمجاور يعكس نسبة tan (0.533 بدل 1.875).',
        plan: [
          'تفكيك العائق: تسمية الوتر والمقابل والمجاور حول الزاوية B قبل القانون',
          'تدريب موجّه: مثلث (3, 4, 5) وحساب tan و cos',
          'تحويل مستقل: tan(B)=144/60=2.4 ← 67° (0 تلميحات)',
          'احتفاظ مؤجّل: حساب زاوية في (5, 12, 13)',
        ],
      },
      {
        code: 'س3',
        week: 9,
        label: 'حساب AN و MN (طالس المباشرة)',
        skills: ['4AM-004'],
        probe: 'بفرض BC=204m جاهزة وAM=24m وAB=96m، احسب MN فقط (لعزل تراكم خطأ س1).',
        propagation: 'النجاح في المسبار يعفي التلميذ تماماً من معالجة طالس المباشرة.',
        plan: [
          'تفكيك العائق: عزل المثلث الصغير AMN فوق الكبير ABC من الرأس A',
          'تدريب موجّه: AB=8, BC=12, AM=2 ← MN=3',
          'تحويل مستقل: AB=60, BC=156, AM=20 ← MN=52',
          'احتفاظ مؤجّل: نسبة 1/5 بأطوال جديدة',
        ],
      },
      {
        code: 'س4',
        week: 10,
        label: 'إثبات توازي (MP)//(AC) (عكس طالس)',
        skills: ['4AM-004'],
        probe: 'للبرهان على (MP)//(AC)، من أي رأس نبدأ النسب: A أم B؟ وما طول BP؟',
        propagation: 'عدم طرح CP من BC يعطي 51/204 بدل 153/204.',
        plan: [
          'تفكيك العائق: توحيد الرأس المشترك B وحساب BM و BP في سطر مستقل',
          'تدريب موجّه: مقارنة BM/BA و BP/BC مع شرط الترتيب',
          'تحويل مستقل: BM=40/60 = BP=104/156 = 2/3',
          'احتفاظ مؤجّل: عكس طالس بنسبة 4/5',
        ],
      },
      {
        code: 'س5–س6',
        week: 4,
        label: 'المسافة القصوى PGCD وعدد الأشجار',
        skills: ['4AM-001', '4AM-017'],
        probe: 'على مثلث أضلاعه 3, 4, 5 ومسافة 1m، كم شجرة على المحيط: 12 أم 15؟',
        propagation: 'إضافة +1 لكل ضلع في مضلع مغلق تعطي 43 شجرة بتكرار عدّ الرؤوس الثلاثة.',
        plan: [
          'تفكيك العائق: مثال مضاد على مثلث (3, 4, 5) لإثبات قاعدة المحيط ÷ PGCD',
          'تدريب موجّه: PGCD(210; 150) وتوزيع على محيط',
          'تحويل مستقل: PGCD(60; 144; 156)=12 ← 30 شجرة',
          'احتفاظ مؤجّل: PGCD(315; 225) ومسألة تقسيم',
        ],
      },
    ],
    presets: [
      {
        name: 'مثال: تراكم خطأ فيثاغورس',
        states: {
          س1: 'gap_suspected',
          س2: 'verified',
          س3: 'uncertain',
          س4: 'verified',
          'س5–س6': 'verified',
        },
        probes: { 'س1:3AM-009': 'gap' },
      },
      {
        name: 'مثال: فجوات عكس طالس وPGCD',
        states: {
          س1: 'verified',
          س2: 'verified',
          س3: 'verified',
          س4: 'gap_suspected',
          'س5–س6': 'gap_suspected',
        },
        probes: { 'س4:4AM-004': 'gap', 'س5–س6:4AM-001': 'gap' },
      },
    ],
  },
  '4am-full': {
    id: '4am-full',
    title: 'التقويم الشامل 4AM (المقاطع 1–7)',
    subtitle: 'ربط مقاطع السنة الرابعة متوسط السبعة حسب التدرّج الزمني (الأسابيع 1–32)',
    grade: '4AM',
    hasTimeline: true,
    items: [
      {
        code: 'م1',
        week: 5,
        label: 'PGCD، الكسور، الجذور و x²=a',
        skills: ['4AM-001', '4AM-002', '4AM-003'],
        probe: 'هل √(9+16) = √9 + √16؟ وما كل حلول x²=16؟',
        propagation: 'الطرح قبل الضرب يعود لمكتسب قبلي (2AM-001 / 3AM-003).',
        plan: [
          'مثال مضاد √25=5≠7 والتحقق (-3)²=9',
          'تدريب موجّه: √48-2√12+√27+√16',
          'تحويل مستقل: PGCD(252;180) و 5x²-11=69',
          'احتفاظ مؤجّل: 2x²-1=49',
        ],
      },
      {
        code: 'م2',
        week: 11,
        label: 'طالس المباشرة والعكسية والنسب المثلثية',
        skills: ['4AM-004', '4AM-005'],
        probe: 'من الرأس B على [BC]=15 حيث CP=5: نأخذ 5/15 أم 10/15؟',
        propagation: 'خلل الوتر يعود لفيثاغورس (3AM-009).',
        plan: [
          'تلوين الرأس المشترك وتسمية أضلاع القائم',
          'تدريب موجّه: مثلث (3,4,5) وطالس',
          'تحويل مستقل: مثلث (9,12,15) وعكس طالس',
          'احتفاظ مؤجّل: مثلث (5,12,13)',
        ],
      },
      {
        code: 'م3',
        week: 16,
        label: 'الحساب الحرفي: المتطابقات، النشر والتحليل',
        skills: ['4AM-006'],
        probe: 'هل (x+3)² = x²+9؟ قارن الطرفين عند x=2.',
        propagation: 'نسيان توزيع (-) يعود لـ 3AM-011.',
        plan: [
          'مثال مضاد بالمساحة (2+3)²=25≠13',
          'تدريب موجّه: (3x-1)²-(3x-1)(x+2)',
          'تحويل مستقل: تحليل (2x+5)²-9',
          'احتفاظ مؤجّل: (x-4)²-(x-4)(2x+1)',
        ],
      },
      {
        code: 'م4',
        week: 20,
        label: 'معادلة الجداء المعدوم والمتراجحات',
        skills: ['4AM-007'],
        probe: 'في -2x ≤ 6: هل الحل x ≤ -3 أم x ≥ -3؟ اختبر x=0.',
        propagation: 'خطأ النقل يعود لمعادلات 3AM-012.',
        plan: [
          'مثال مضاد 2<5 مقابل -2>-5',
          'تدريب موجّه: 2x+1 > 5x-8',
          'تحويل مستقل: x-7 ≥ 6x+8 وتمثيلها',
          'احتفاظ مؤجّل: 4-3x ≤ 13',
        ],
      },
      {
        code: 'م5',
        week: 24,
        label: 'الأشعة والانسحاب والمعالم في المستوي',
        skills: ['4AM-008', '4AM-009'],
        probe: 'لـ A(1;2) و B(5;5)، هل فاصلة الشعاع AB هي 1-5 أم 5-1؟',
        propagation: 'خطأ طرح الأعداد السالبة يعود لـ 2AM-009.',
        plan: [
          'تتبع الانتقال على المعلم (النهاية − البداية)',
          'تدريب موجّه: A(-2;1), B(4;9)',
          'تحويل مستقل: A(0;-3), B(5;9)',
          'احتفاظ مؤجّل: A(-3;-1), B(1;2)',
        ],
      },
      {
        code: 'م6',
        week: 28,
        label: 'جملة معادلتين والدالة الخطية والتآلفية',
        skills: ['4AM-010', '4AM-011', '4AM-012'],
        probe: 'لإيجاد a من f(1)=5 و f(4)=11: نكتب (11-5)/(4-1) أم العكس؟',
        propagation: 'خلط الصورة والسابقة يعيق حل مسألة مقارنة التسعيرتين.',
        plan: [
          'الربط بميل المستقيم Δy/Δx',
          'تدريب موجّه: g(2)=7, g(5)=16 وجملة',
          'تحويل مستقل: h(1)=1, h(3)=9 وجملة',
          'احتفاظ مؤجّل: حل جملة بالجمع',
        ],
      },
      {
        code: 'م7',
        week: 32,
        label: 'الدوران، الكرة والجلّة، والإحصاء (الوسيط)',
        skills: ['4AM-013', '4AM-014', '4AM-015', '4AM-016'],
        probe: 'في 16, 8, 12, 19, 10: هل نأخذ الوسيط قبل الترتيب التصاعدي؟',
        propagation: 'الخلط بين الرتبة في التكرار المجمع وبين القيمة الأصلية.',
        plan: [
          'التمييز بين R² و R³ وفرض الترتيب قبل الوسيط',
          'تدريب موجّه: كرة R=6 وسلسلة فردية',
          'تحويل مستقل: وسيط سلسلة زوجية (6 قيم)',
          'احتفاظ مؤجّل: زاوية محيطية 35° ومدى',
        ],
      },
    ],
    presets: [
      {
        name: 'مثال: نهاية ف1 (جذور وطالس)',
        week: 11,
        states: { م1: 'gap_suspected', م2: 'uncertain' },
        probes: { 'م1:4AM-003': 'gap' },
      },
      {
        name: 'مثال: جاهزية BEM (متراجحات ودوال)',
        week: 32,
        states: {
          م1: 'verified',
          م2: 'verified',
          م3: 'verified',
          م4: 'gap_suspected',
          م5: 'verified',
          م6: 'gap_suspected',
          م7: 'uncertain',
        },
        probes: { 'م4:4AM-007': 'gap', 'م6:4AM-012': 'gap' },
      },
    ],
  },
  '3am-full': {
    id: '3am-full',
    title: 'التقويم الشامل 3AM (المقاطع 1–7)',
    subtitle: 'ربط مقاطع السنة الثالثة متوسط السبعة حسب التدرّج الزمني (الأسابيع 1–32)',
    grade: '3AM',
    hasTimeline: true,
    items: [
      {
        code: 'م1',
        week: 5,
        label: 'الأعداد النسبية والكسور والناطقة',
        skills: ['3AM-001', '3AM-002', '3AM-003'],
        probe: 'احسب (-4)+(-6) و (-4)×(-6) وقارن الإشارتين.',
        propagation: 'تطبيق قاعدة جداء الإشارات على الجمع (-4)+(-6)=+10.',
        plan: [
          'مثال مضاد بالربح والخسارة',
          'تدريب موجّه: سلاسل ناطقة مع المقلوب',
          'تحويل مستقل: (-4)(-3)-(-20)/4',
          'احتفاظ مؤجّل: (-5)+(-7)(-2)',
        ],
      },
      {
        code: 'م2',
        week: 11,
        label: 'تقايس المثلثات ومستقيم المنتصفين',
        skills: ['3AM-004', '3AM-005'],
        probe: 'هل تساوي الزوايا الثلاث يكفي لإثبات تقايس مثلثين؟',
        propagation: 'عدم التمييز بين التشابه والتقايس أو نسيان نصف الضلع.',
        plan: [
          'مثال مضاد بمثلثين متقايسي الأضلاع (3 و 6)',
          'تدريب موجّه: FG=12 ← MN=6',
          'تحويل مستقل: خاصية مستقيم المنتصفين العكسية',
          'احتفاظ مؤجّل: BC=9 ← IJ=4.5',
        ],
      },
      {
        code: 'م3',
        week: 16,
        label: 'القوى ذات أسس نسبية والكتابة العلمية',
        skills: ['3AM-006', '3AM-007'],
        probe: 'هل 2⁻³ عدد سالب؟ وما قيمته الكسرية؟',
        propagation: 'الخلط بين إشارة الأس وإشارة العدد، وأولوية القوى 3×2².',
        plan: [
          'جدول تنازلي لقوى 2 حتى 2⁻¹=1/2',
          'تدريب موجّه: تبسيط قوى 10',
          'تحويل مستقل: 0.00072 = 7.2×10⁻⁴',
          'احتفاظ مؤجّل: 450×10⁻⁵',
        ],
      },
      {
        code: 'م4',
        week: 20,
        label: 'المثلث القائم والدائرة وفيثاغورس و cos',
        skills: ['3AM-008', '3AM-009', '3AM-010'],
        probe: 'وتره 10 وضلع 6: هل الضلع الثالث √(10²+6²) أم √(10²-6²)؟',
        propagation: 'تطبيق الجمع آلياً في فيثاغورس يعطي ضلعاً أطول من الوتر.',
        plan: [
          'تلوين الوتر المقابل للقائمة أولاً',
          'تدريب موجّه: مثلث (3,4,5) والمتوسط',
          'تحويل مستقل: (5,12,13) وحساب cos',
          'احتفاظ مؤجّل: (9,12,15)',
        ],
      },
      {
        code: 'م5',
        week: 24,
        label: 'الحساب الحرفي والنشر والمعادلات',
        skills: ['3AM-011', '3AM-012'],
        probe: 'احذف الأقواس وبسّط: 10 - (x - 4).',
        propagation: 'نسيان توزيع (-) على الحد الثاني يعطي 6-x بدل 14-x.',
        plan: [
          'التحقق بالتعويض العددي x=2',
          'تدريب موجّه: (x+2)(x-3)-(2x-1)',
          'تحويل مستقل: 7x-5=3x+11',
          'احتفاظ مؤجّل: 6x-9=2x+7',
        ],
      },
      {
        code: 'م6',
        week: 28,
        label: 'الانسحاب والهرم المنتظم ومخروط الدوران',
        skills: ['3AM-013', '3AM-014'],
        probe: 'موشور حجمه 90 cm³، ما حجم هرم له نفس القاعدة والارتفاع؟',
        propagation: 'نسيان معامل الثلث (÷3) في المجسمات المدبّبة.',
        plan: [
          'مقارنة بصرية: 3 أهرامات تملأ موشوراً',
          'تدريب موجّه: هرم 4×6 و h=9',
          'تحويل مستقل: مخروط R=6, h=5',
          'احتفاظ مؤجّل: هرم مربع 9×9 و h=4',
        ],
      },
      {
        code: 'م7',
        week: 32,
        label: 'التناسبية (d=v×t) والمتوسط المتوازن',
        skills: ['3AM-015', '3AM-016'],
        probe: 'كم تساوي 1h 30min بالساعات العشرية: 1.3h أم 1.5h؟',
        propagation: 'الخلط بين النظام الستيني والعشري (30÷60 = 0.5).',
        plan: [
          'جدول تحويل الدقائق (15, 30, 45 د)',
          'تدريب موجّه: 180km في 2h15min',
          'تحويل مستقل: 210km في 2h30min',
          'احتفاظ مؤجّل: 2h45min = 2.75h',
        ],
      },
    ],
    presets: [
      {
        name: 'مثال: نهاية ف1 3AM',
        week: 11,
        states: { م1: 'gap_suspected', م2: 'uncertain' },
        probes: { 'م1:3AM-001': 'gap' },
      },
      {
        name: 'مثال: نهاية ف2 3AM',
        week: 24,
        states: {
          م1: 'verified',
          م2: 'verified',
          م3: 'gap_suspected',
          م4: 'gap_suspected',
          م5: 'uncertain',
        },
        probes: { 'م3:3AM-007': 'gap', 'م4:3AM-009': 'gap' },
      },
    ],
  },
};

export function getExamItemsForSkill(skillId: string): Array<{
  exam: DiagExamModel;
  item: DiagExamItem;
}> {
  const out: Array<{ exam: DiagExamModel; item: DiagExamItem }> = [];
  for (const exam of Object.values(DIAGNOSTIC_EXAMS)) {
    for (const item of exam.items) {
      if (item.skills.includes(skillId)) {
        out.push({ exam, item });
      }
    }
  }
  return out;
}

const ST_COLOR: Record<DiagItemStatus, string> = {
  unmeasured: '#64748B',
  verified: '#146C43',
  uncertain: '#A16207',
  gap_suspected: '#B42318',
};

const ST_LABEL: Record<DiagItemStatus, string> = {
  unmeasured: 'غير مُقاس',
  verified: 'متقَن',
  uncertain: 'مسبار',
  gap_suspected: 'فجوة مؤكدة',
};

const SEG_BTNS: Array<[Exclude<DiagItemStatus, 'unmeasured'>, string]> = [
  ['verified', 'متقَن'],
  ['uncertain', 'مسبار'],
  ['gap_suspected', 'أخفق'],
];

interface DiagnosticRemediationDrawerProps {
  open: boolean;
  onClose: () => void;
  onJumpToSkill: (skillId: string) => void;
  onApplyExamMastery: (studentLabel: string, masteryDelta: Record<string, number>) => void;
  remediationActive: boolean;
  onToggleRemediationPath: (gapSkillIds: string[]) => void;
}

export const DiagnosticRemediationDrawer: React.FC<DiagnosticRemediationDrawerProps> = ({
  open,
  onClose,
  onJumpToSkill,
  onApplyExamMastery,
  remediationActive,
  onToggleRemediationPath,
}) => {
  const [examId, setExamId] = useState<DiagExamModel['id']>('4am-int');
  const [curWeek, setCurWeek] = useState<number>(11);
  const [itemStates, setItemStates] = useState<Record<string, DiagItemStatus>>({});
  const [skillProbes, setSkillProbes] = useState<Record<string, DiagProbeVerdict>>({});
  const [menuOpen, setMenuOpen] = useState<boolean>(false);
  const [fullOpen, setFullOpen] = useState<boolean>(false);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const exam = DIAGNOSTIC_EXAMS[examId];

  const activeItems = useMemo(
    () => (exam.hasTimeline ? exam.items.filter((it) => it.week <= curWeek) : exam.items),
    [exam, curWeek]
  );

  const getState = (code: string): DiagItemStatus =>
    itemStates[`${examId}:${code}`] ?? 'unmeasured';

  const getProbe = (code: string, sid: string): DiagProbeVerdict | null =>
    skillProbes[`${examId}:${code}:${sid}`] ?? null;

  const effState = (it: DiagExamItem): DiagItemStatus => {
    const st = getState(it.code);
    if (st !== 'gap_suspected') return st;
    return it.skills.some((s) => getProbe(it.code, s) === 'gap')
      ? 'gap_suspected'
      : 'uncertain';
  };

  const skillStatusFromItem = (it: DiagExamItem, sid: string): DiagItemStatus => {
    const st = getState(it.code);
    if (st === 'verified' || st === 'uncertain') return st;
    const pr = getProbe(it.code, sid);
    if (pr === 'gap') return 'gap_suspected';
    if (pr === 'ok') return 'verified';
    return 'uncertain';
  };

  // Push live exam evidence onto the Skill Universe mastery map whenever states/probes change
  const pushEvidenceToMap = (
    nextExamId: DiagExamModel['id'],
    nextWeek: number,
    nextStates: Record<string, DiagItemStatus>,
    nextProbes: Record<string, DiagProbeVerdict>
  ) => {
    const ex = DIAGNOSTIC_EXAMS[nextExamId];
    const items = ex.hasTimeline ? ex.items.filter((it) => it.week <= nextWeek) : ex.items;
    const prio: Record<DiagItemStatus, number> = {
      gap_suspected: 3,
      uncertain: 2,
      verified: 1,
      unmeasured: 0,
    };
    const bestStatus: Record<string, DiagItemStatus> = {};

    for (const it of items) {
      const st = nextStates[`${nextExamId}:${it.code}`] ?? 'unmeasured';
      if (st === 'unmeasured') continue;
      for (const sid of it.skills) {
        let skSt: DiagItemStatus;
        if (st === 'verified' || st === 'uncertain') {
          skSt = st;
        } else {
          const pr = nextProbes[`${nextExamId}:${it.code}:${sid}`];
          skSt = pr === 'gap' ? 'gap_suspected' : pr === 'ok' ? 'verified' : 'uncertain';
        }
        if (!bestStatus[sid] || prio[skSt] > prio[bestStatus[sid]]) {
          bestStatus[sid] = skSt;
        }
      }
    }

    const masteryDelta: Record<string, number> = {};
    for (const [sid, st] of Object.entries(bestStatus)) {
      if (st === 'verified') masteryDelta[sid] = 0.88;
      else if (st === 'uncertain') masteryDelta[sid] = 0.52;
      else if (st === 'gap_suspected') masteryDelta[sid] = 0.22;
    }

    if (Object.keys(masteryDelta).length > 0) {
      onApplyExamMastery(ex.title, masteryDelta);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (fullOpen) setFullOpen(false);
        else if (open) onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullOpen, open, onClose]);

  const counts = useMemo(() => {
    const c = { verified: 0, uncertain: 0, gap_suspected: 0, unmeasured: 0 };
    for (const it of activeItems) c[effState(it)]++;
    return c;
  }, [activeItems, itemStates, skillProbes, examId]);

  const gapSkillIds = useMemo(() => {
    const ids = new Set<string>();
    for (const it of activeItems) {
      if (effState(it) === 'gap_suspected') {
        for (const sid of it.skills) {
          if (skillStatusFromItem(it, sid) === 'gap_suspected') ids.add(sid);
        }
      }
    }
    return [...ids];
  }, [activeItems, itemStates, skillProbes, examId]);

  const measuredCount = counts.verified + counts.uncertain + counts.gap_suspected;

  const handleSetItemState = (code: string, target: Exclude<DiagItemStatus, 'unmeasured'>) => {
    const key = `${examId}:${code}`;
    const cur = itemStates[key] ?? 'unmeasured';
    const nextStates: Record<string, DiagItemStatus> = {
      ...itemStates,
      [key]: cur === target ? 'unmeasured' : target,
    };
    setItemStates(nextStates);
    pushEvidenceToMap(examId, curWeek, nextStates, skillProbes);
  };

  const handleToggleProbe = (code: string, sid: string, verdict: DiagProbeVerdict) => {
    const key = `${examId}:${code}:${sid}`;
    const nextProbes = { ...skillProbes };
    if (nextProbes[key] === verdict) delete nextProbes[key];
    else nextProbes[key] = verdict;
    setSkillProbes(nextProbes);
    pushEvidenceToMap(examId, curWeek, itemStates, nextProbes);
  };

  const handleApplyPreset = (preset: DiagExamPreset) => {
    const nextWeek = preset.week ?? curWeek;
    if (preset.week) setCurWeek(preset.week);
    const nextStates = { ...itemStates };
    const nextProbes = { ...skillProbes };
    for (const it of exam.items) {
      nextStates[`${examId}:${it.code}`] = preset.states[it.code] ?? 'unmeasured';
      for (const s of it.skills) {
        const pk = `${examId}:${it.code}:${s}`;
        const pv = preset.probes[`${it.code}:${s}`];
        if (pv) nextProbes[pk] = pv;
        else delete nextProbes[pk];
      }
    }
    setItemStates(nextStates);
    setSkillProbes(nextProbes);
    setMenuOpen(false);
    pushEvidenceToMap(examId, nextWeek, nextStates, nextProbes);
  };

  const handleClearExam = () => {
    const nextStates = { ...itemStates };
    const nextProbes = { ...skillProbes };
    for (const it of exam.items) {
      delete nextStates[`${examId}:${it.code}`];
      for (const s of it.skills) {
        delete nextProbes[`${examId}:${it.code}:${s}`];
      }
    }
    setItemStates(nextStates);
    setSkillProbes(nextProbes);
    setMenuOpen(false);
    if (remediationActive) onToggleRemediationPath([]);
  };

  const handleExportSvg = () => {
    const el = svgRef.current;
    if (!el) return;
    const blob = new Blob([el.outerHTML], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `qed-diagnostic-${examId}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!open) return null;

  // Blueprint SVG layout constants
  const rowH = 74;
  const topPad = 48;
  const svgW = 940;
  const svgH = Math.max(220, topPad + activeItems.length * rowH + 20);
  const cols = [
    { x: 740, w: 180, title: '1. بنود الامتحان' },
    { x: 515, w: 190, title: '2. المهارات في الخريطة' },
    { x: 270, w: 210, title: '3. المسبار الفارق / القبلي' },
    { x: 20, w: 215, title: '4. الخطة العلاجية' },
  ];

  const needsRemediation = activeItems.filter((it) => {
    const st = effState(it);
    return st === 'gap_suspected' || st === 'uncertain';
  });

  return (
    <>
      {/* Docked Right-Side Diagnostic & Remediation Drawer (370px) */}
      <aside
        aria-label="التشخيص والعلاج"
        className="absolute top-3 right-3 bottom-3 z-30 flex w-[min(92vw,375px)] flex-col overflow-hidden rounded-md border border-[#D5CFC2] bg-[#FFFFFF] dark:border-[#2A3348] dark:bg-[#111624]"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-[#E2DDD2] bg-[#FAF8F3] px-3.5 py-2.5 dark:border-[#242C40] dark:bg-[#0D1322]">
          <div>
            <h3 className="text-xs font-bold text-[#17161B] dark:text-[#F3F4F6]">
              التشخيص والعلاج
            </h3>
            <p className="text-[10.5px] text-[#64606E] dark:text-[#94A3B8]">
              عزل تراكم الخطأ · المسابير الفارقة
            </p>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setFullOpen(true)}
              className="inline-flex items-center gap-1 rounded border border-[#E2DDD2] bg-[#FFFFFF] px-2 py-1 text-[11px] font-bold text-[#17161B] hover:border-[#6C22A6] dark:border-[#242C40] dark:bg-[#111624] dark:text-[#F3F4F6]"
              title="عرض المخطط الكامل"
            >
              <Maximize2 className="h-3 w-3" />
              <span>المخطط</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-7 w-7 items-center justify-center rounded text-[#64606E] hover:bg-[#EFEAE0] hover:text-[#17161B] dark:hover:bg-[#1E2436] dark:hover:text-[#F3F4F6]"
              aria-label="إغلاق لوحة التشخيص"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Exam Selector + Presets Menu + 32-Week Timeline Slider */}
        <div className="space-y-2 border-b border-[#E2DDD2] px-3.5 py-2.5 dark:border-[#242C40]">
          <div className="relative flex items-center gap-1.5">
            <select
              value={examId}
              onChange={(e) => {
                const nextId = e.target.value as DiagExamModel['id'];
                setExamId(nextId);
                pushEvidenceToMap(nextId, curWeek, itemStates, skillProbes);
              }}
              aria-label="اختر نموذج الامتحان"
              className="h-8 min-w-0 flex-1 rounded-md border border-[#E2DDD2] bg-[#FAF8F3] px-2 text-[11.5px] font-semibold text-[#17161B] focus:border-[#6C22A6] focus:outline-none dark:border-[#242C40] dark:bg-[#0D1322] dark:text-[#F3F4F6]"
            >
              {Object.values(DIAGNOSTIC_EXAMS).map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.title}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setMenuOpen((m) => !m)}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#E2DDD2] bg-[#FAF8F3] text-[#17161B] hover:border-[#6C22A6] dark:border-[#242C40] dark:bg-[#0D1322] dark:text-[#F3F4F6]"
              title="أمثلة جاهزة ومسح الحالات"
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>

            {menuOpen && (
              <div className="absolute top-9 left-0 z-20 w-60 rounded-md border border-[#D5CFC2] bg-[#FFFFFF] py-1 text-xs dark:border-[#2A3348] dark:bg-[#111624]">
                {exam.presets.map((pr, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleApplyPreset(pr)}
                    className="block w-full px-3 py-1.5 text-right font-medium text-[#17161B] hover:bg-[#FAF8F3] dark:text-[#E6E9F0] dark:hover:bg-[#171D2E]"
                  >
                    {pr.name}
                  </button>
                ))}
                <div className="my-1 border-t border-[#EFEAE0] dark:border-[#1E2436]" />
                <button
                  type="button"
                  onClick={handleClearExam}
                  className="block w-full px-3 py-1.5 text-right font-semibold text-[#B42318] hover:bg-[#FAF8F3] dark:text-[#F87171] dark:hover:bg-[#171D2E]"
                >
                  مسح كل الحالات
                </button>
              </div>
            )}
          </div>

          {exam.hasTimeline && (
            <div className="flex items-center gap-2 text-[11px] text-[#64606E] dark:text-[#94A3B8]">
              <span className="shrink-0 font-semibold">التدرّج:</span>
              <input
                type="range"
                min={5}
                max={32}
                value={curWeek}
                onChange={(e) => {
                  const w = Number(e.target.value);
                  setCurWeek(w);
                  pushEvidenceToMap(examId, w, itemStates, skillProbes);
                }}
                className="flex-1 accent-[#6C22A6]"
              />
              <strong className="font-mono-math shrink-0 text-[#17161B] dark:text-[#F3F4F6]">
                أسبوع {curWeek}
              </strong>
            </div>
          )}
        </div>

        {/* Scrollable Exam Items & Differential Probes */}
        <div className="flex-1 divide-y divide-[#EFEAE0] overflow-y-auto px-3.5 py-2 dark:divide-[#1E2436]">
          {activeItems.map((it) => {
            const st = getState(it.code);
            return (
              <div key={it.code} className="py-2.5 first:pt-1">
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onJumpToSkill(it.skills[0])}
                    className="text-right text-xs font-bold leading-snug text-[#17161B] hover:text-[#6C22A6] dark:text-[#F3F4F6] dark:hover:text-[#C084FC]"
                  >
                    <span className="ml-1.5 inline-block rounded bg-[#EFEAE0] px-1.5 py-0.5 font-mono-math text-[10.5px] font-bold text-[#6C22A6] dark:bg-[#1E2436] dark:text-[#C084FC]">
                      {it.code}
                    </span>
                    <MathText text={it.label} />
                  </button>
                  <div className="flex shrink-0 flex-wrap justify-end gap-1">
                    {it.skills.map((sid) => (
                      <button
                        key={sid}
                        type="button"
                        onClick={() => onJumpToSkill(sid)}
                        title={NODE_BY_ID.get(sid)?.name ?? sid}
                        dir="ltr"
                        className="font-mono-math rounded border border-[#E2DDD2] bg-[#FAF8F3] px-1.5 py-0.5 text-[10px] font-bold text-[#64606E] hover:border-[#6C22A6] hover:text-[#6C22A6] dark:border-[#242C40] dark:bg-[#0D1322] dark:text-[#94A3B8]"
                      >
                        {sid} ↗
                      </button>
                    ))}
                  </div>
                </div>

                {/* 3-State Segmented Control */}
                <div className="mt-2 grid grid-cols-3 gap-1">
                  {SEG_BTNS.map(([key, label]) => {
                    const active = st === key;
                    const activeStyle =
                      key === 'verified'
                        ? 'border-[#146C43] bg-[#146C43] text-white'
                        : key === 'uncertain'
                          ? 'border-[#A16207] bg-[#A16207] text-white'
                          : 'border-[#B42318] bg-[#B42318] text-white';
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => handleSetItemState(it.code, key)}
                        className={`rounded border py-1 text-[11px] font-bold transition-colors ${
                          active
                            ? activeStyle
                            : 'border-[#E2DDD2] bg-[#FAF8F3] text-[#64606E] hover:border-[#6C22A6] hover:text-[#17161B] dark:border-[#242C40] dark:bg-[#0D1322] dark:text-[#94A3B8]'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>

                {/* Differential Probe Panel (opens when item failed) */}
                {st === 'gap_suspected' && (
                  <div className="mt-2 rounded border border-[#B42318]/35 bg-[#B42318]/5 p-2 text-[11px] dark:border-[#F87171]/35">
                    <div className="leading-relaxed text-[#17161B] dark:text-[#E6E9F0]">
                      <strong className="text-[#B42318] dark:text-[#F87171]">المسبار الفارق: </strong>
                      <MathText text={it.probe} />
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {it.skills.map((sid) => {
                        const pv = getProbe(it.code, sid);
                        return (
                          <span
                            key={sid}
                            className="inline-flex items-center gap-1 rounded border border-[#E2DDD2] bg-[#FFFFFF] px-1.5 py-0.5 dark:border-[#242C40] dark:bg-[#111624]"
                          >
                            <bdi dir="ltr" className="font-mono-math text-[10.5px] font-bold">
                              {sid}
                            </bdi>
                            <button
                              type="button"
                              onClick={() => handleToggleProbe(it.code, sid, 'gap')}
                              className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                pv === 'gap'
                                  ? 'bg-[#B42318] text-white'
                                  : 'bg-[#FAF8F3] text-[#64606E] hover:text-[#B42318] dark:bg-[#0D1322]'
                              }`}
                            >
                              فجوة
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleProbe(it.code, sid, 'ok')}
                              className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                pv === 'ok'
                                  ? 'bg-[#146C43] text-white'
                                  : 'bg-[#FAF8F3] text-[#64606E] hover:text-[#146C43] dark:bg-[#0D1322]'
                              }`}
                            >
                              سليمة
                            </button>
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Contextual Footer (stats + Map Remediation Route CTA) */}
        {measuredCount > 0 && (
          <div className="border-t border-[#E2DDD2] bg-[#FAF8F3] px-3.5 py-2.5 dark:border-[#242C40] dark:bg-[#0D1322]">
            <div className="flex items-center justify-between text-[11.5px]">
              <div className="flex items-center gap-2 font-bold">
                {counts.verified > 0 && (
                  <span className="text-[#146C43] dark:text-[#34D399]">
                    {counts.verified} متقَنة
                  </span>
                )}
                {counts.uncertain > 0 && (
                  <span className="text-[#A16207] dark:text-[#FBBF24]">
                    {counts.uncertain} مسبار
                  </span>
                )}
                {counts.gap_suspected > 0 && (
                  <span className="text-[#B42318] dark:text-[#F87171]">
                    {counts.gap_suspected} فجوة
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={handleClearExam}
                className="text-[11px] font-semibold text-[#64606E] hover:text-[#B42318]"
              >
                مسح
              </button>
            </div>

            {gapSkillIds.length > 0 && (
              <button
                type="button"
                onClick={() => onToggleRemediationPath(remediationActive ? [] : gapSkillIds)}
                className={`mt-2 flex h-8 w-full items-center justify-center gap-1.5 rounded-md text-xs font-bold transition-colors ${
                  remediationActive
                    ? 'bg-[#B42318] text-white'
                    : 'bg-[#6C22A6] text-white hover:bg-[#531882] dark:bg-[#B779FF] dark:text-[#0A0E1A]'
                }`}
              >
                {remediationActive ? (
                  <>
                    <Square className="h-3 w-3" />
                    <span>إيقاف مسار العلاج على الخريطة</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3 w-3" />
                    <span>مسار العلاج على الخريطة ({gapSkillIds.length} فجوات)</span>
                  </>
                )}
              </button>
            )}
          </div>
        )}
      </aside>

      {/* Full-Screen 4-Column SVG Diagnostic Blueprint Modal */}
      {fullOpen && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-[#FAF8F3] dark:bg-[#0A0E1A]"
          role="dialog"
          aria-label="المخطط الكامل للتشخيص والعلاج"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2DDD2] bg-[#FFFFFF] px-5 py-3 dark:border-[#242C40] dark:bg-[#111624]">
            <div>
              <h2 className="text-sm font-bold text-[#17161B] dark:text-[#F3F4F6]">
                {exam.title}
              </h2>
              <p className="text-[11.5px] text-[#64606E] dark:text-[#94A3B8]">{exam.subtitle}</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportSvg}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#E2DDD2] bg-[#FAF8F3] px-3 py-1.5 text-xs font-bold text-[#17161B] hover:border-[#6C22A6] dark:border-[#242C40] dark:bg-[#0D1322] dark:text-[#F3F4F6]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>تصدير SVG</span>
              </button>
              <button
                type="button"
                onClick={() => setFullOpen(false)}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#E2DDD2] bg-[#FFFFFF] px-3 py-1.5 text-xs font-bold text-[#B42318] hover:border-[#B42318] dark:border-[#242C40] dark:bg-[#111624] dark:text-[#F87171]"
              >
                <X className="h-3.5 w-3.5" />
                <span>إغلاق</span>
              </button>
            </div>
          </div>

          <div className="flex-1 space-y-6 overflow-y-auto p-5">
            {/* 4-Column Interactive Blueprint SVG */}
            <div className="mx-auto max-w-6xl overflow-x-auto rounded-md border border-[#E2DDD2] bg-[#FFFFFF] p-3 dark:border-[#242C40] dark:bg-[#111624]">
              <div dir="ltr" className="min-w-[820px]">
                <svg
                  ref={svgRef}
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox={`0 0 ${svgW} ${svgH}`}
                  className="block w-full h-auto"
                >
                  <rect x="0" y="0" width={svgW} height={svgH} fill="var(--surface, #FFFFFF)" />
                  {cols.map((c) => (
                    <g key={c.title}>
                      <line
                        x1={c.x}
                        y1={34}
                        x2={c.x + c.w}
                        y2={34}
                        stroke="var(--ink, #17161B)"
                        strokeWidth={1.5}
                      />
                      <text
                        x={c.x + c.w / 2}
                        y={24}
                        textAnchor="middle"
                        fontSize={12.5}
                        fontWeight={800}
                        fill="var(--ink, #17161B)"
                      >
                        {c.title}
                      </text>
                    </g>
                  ))}

                  {activeItems.map((it, idx) => {
                    const y = topPad + idx * rowH;
                    const cy = y + 28;
                    const st = effState(it);
                    const strokeCol = ST_COLOR[st];
                    const skStr = it.skills.join(' · ');
                    const firstNode = NODE_BY_ID.get(it.skills[0]);
                    const skName = firstNode ? firstNode.name.slice(0, 26) : skStr;
                    const prereqs = [
                      ...new Set(
                        it.skills.flatMap((s) =>
                          (PREREQS_MAP.get(s) ?? []).filter((e) => e.w === 'n').map((e) => e.s)
                        )
                      ),
                    ].slice(0, 3);
                    const remTitle =
                      st === 'verified'
                        ? 'لا حاجة لمعالجة'
                        : st === 'uncertain'
                          ? 'تطبيق المسبار الفارق'
                          : st === 'gap_suspected'
                            ? 'خطة علاج (4 مراحل)'
                            : 'غير مُقاس';
                    const remSub =
                      st === 'gap_suspected'
                        ? `${it.plan[0].slice(0, 26)}…`
                        : st === 'uncertain'
                          ? 'يفصل بين التراكم والفجوة'
                          : '—';

                    return (
                      <g key={it.code}>
                        <path
                          d={`M 740 ${cy} C 722 ${cy}, 722 ${cy}, 705 ${cy}`}
                          fill="none"
                          stroke={strokeCol}
                          strokeWidth={1.6}
                        />
                        <path
                          d={`M 515 ${cy} C 498 ${cy}, 498 ${cy}, 480 ${cy}`}
                          fill="none"
                          stroke={strokeCol}
                          strokeWidth={st === 'verified' ? 1 : 1.6}
                          strokeDasharray={st === 'verified' ? '3 3' : undefined}
                        />
                        <path
                          d={`M 270 ${cy} C 252 ${cy}, 252 ${cy}, 235 ${cy}`}
                          fill="none"
                          stroke={strokeCol}
                          strokeWidth={st === 'gap_suspected' ? 2 : 1}
                          strokeDasharray={st !== 'gap_suspected' ? '3 3' : undefined}
                        />

                        {/* Column 1: Exam Item */}
                        <rect
                          x={740}
                          y={y}
                          width={180}
                          height={56}
                          rx={3}
                          fill="var(--surface-muted, #F3F0E8)"
                          stroke={strokeCol}
                          strokeWidth={st === 'unmeasured' ? 1 : 1.8}
                        />
                        <text
                          x={912}
                          y={y + 20}
                          textAnchor="end"
                          fontSize={11.5}
                          fontWeight={800}
                          fill="var(--ink, #17161B)"
                        >
                          {it.code} · {it.label.slice(0, 20)}
                        </text>
                        <text
                          x={912}
                          y={y + 40}
                          textAnchor="end"
                          fontSize={10.5}
                          fontWeight={700}
                          fill={strokeCol}
                        >
                          {ST_LABEL[st]}
                        </text>

                        {/* Column 2: Mapped Skills (clickable!) */}
                        <g
                          className="cursor-pointer"
                          onClick={() => {
                            setFullOpen(false);
                            onJumpToSkill(it.skills[0]);
                          }}
                        >
                          <rect
                            x={515}
                            y={y}
                            width={190}
                            height={56}
                            rx={3}
                            fill="var(--surface, #FFFFFF)"
                            stroke={strokeCol}
                            strokeWidth={1.3}
                          />
                          <text
                            x={698}
                            y={y + 20}
                            textAnchor="end"
                            fontSize={11}
                            fontWeight={800}
                            className="font-mono-math"
                            fill="var(--ink, #17161B)"
                          >
                            {skStr}
                          </text>
                          <text
                            x={698}
                            y={y + 40}
                            textAnchor="end"
                            fontSize={10.5}
                            fill="var(--mut, #64606E)"
                          >
                            {skName}
                          </text>
                        </g>

                        {/* Column 3: Differential Probe & Prerequisites */}
                        <rect
                          x={270}
                          y={y}
                          width={210}
                          height={56}
                          rx={3}
                          fill="var(--surface, #FFFFFF)"
                          stroke={st === 'uncertain' ? '#A16207' : 'var(--bd, #E2DDD2)'}
                          strokeWidth={st === 'uncertain' ? 1.8 : 1}
                        />
                        <text
                          x={472}
                          y={y + 20}
                          textAnchor="end"
                          fontSize={10.5}
                          fontWeight={700}
                          fill="var(--ink, #17161B)"
                        >
                          {it.probe.slice(0, 28)}…
                        </text>
                        <text
                          x={472}
                          y={y + 40}
                          textAnchor="end"
                          fontSize={10.5}
                          fill="var(--mut, #64606E)"
                        >
                          قبلي: {prereqs.length ? prereqs.join('، ') : 'تأسيسية'}
                        </text>

                        {/* Column 4: 4-Stage Remediation */}
                        <rect
                          x={20}
                          y={y}
                          width={215}
                          height={56}
                          rx={3}
                          fill={
                            st === 'gap_suspected'
                              ? 'rgba(180,35,24,0.07)'
                              : 'var(--surface, #FFFFFF)'
                          }
                          stroke={st === 'gap_suspected' ? '#B42318' : 'var(--bd, #E2DDD2)'}
                          strokeWidth={st === 'gap_suspected' ? 1.8 : 1}
                        />
                        <text
                          x={227}
                          y={y + 20}
                          textAnchor="end"
                          fontSize={11.5}
                          fontWeight={800}
                          fill={strokeCol}
                        >
                          {remTitle}
                        </text>
                        <text
                          x={227}
                          y={y + 40}
                          textAnchor="end"
                          fontSize={10.5}
                          fill="var(--mut, #64606E)"
                        >
                          {remSub}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>

            {/* Detailed 4-Stage Remediation Plans List */}
            <div className="mx-auto max-w-6xl space-y-3">
              <h3 className="text-xs font-bold text-[#64606E] dark:text-[#94A3B8]">
                خطط العلاج التفصيلية وعزل التراكم ({needsRemediation.length})
              </h3>
              {needsRemediation.length > 0 ? (
                <div className="grid gap-3 md:grid-cols-2">
                  {needsRemediation.map((it) => {
                    const st = effState(it);
                    const prereqs = [
                      ...new Set(
                        it.skills.flatMap((s) =>
                          (PREREQS_MAP.get(s) ?? []).filter((e) => e.w === 'n').map((e) => e.s)
                        )
                      ),
                    ];
                    return (
                      <article
                        key={it.code}
                        className="rounded-md border border-[#E2DDD2] bg-[#FFFFFF] p-4 text-xs dark:border-[#242C40] dark:bg-[#111624]"
                      >
                        <h4
                          className="font-bold"
                          style={{ color: ST_COLOR[st] }}
                        >
                          {it.code} · {it.label} ({ST_LABEL[st]})
                        </h4>
                        <p className="mt-1.5 text-[#64606E] dark:text-[#94A3B8]">
                          <strong className="text-[#17161B] dark:text-[#F3F4F6]">المهارات:</strong>{' '}
                          <span className="font-mono-math">{it.skills.join('، ')}</span>
                          {prereqs.length > 0 && (
                            <>
                              {' · '}
                              <strong className="text-[#17161B] dark:text-[#F3F4F6]">
                                القبلية:
                              </strong>{' '}
                              <span className="font-mono-math">{prereqs.join('، ')}</span>
                            </>
                          )}
                        </p>
                        <p className="mt-1 leading-relaxed text-[#17161B] dark:text-[#E6E9F0]">
                          <strong>المسبار:</strong> <MathText text={it.probe} />
                        </p>
                        <p className="mt-1 leading-relaxed text-[#64606E] dark:text-[#94A3B8]">
                          <strong className="text-[#17161B] dark:text-[#F3F4F6]">
                            عزل التراكم:
                          </strong>{' '}
                          <MathText text={it.propagation} />
                        </p>
                        {st === 'gap_suspected' && (
                          <ol className="mt-2 list-decimal space-y-1 pr-4 text-[11.5px] leading-relaxed text-[#17161B] dark:text-[#E6E9F0]">
                            {it.plan.map((step, i) => (
                              <li key={i}>
                                <MathText text={step} />
                              </li>
                            ))}
                          </ol>
                        )}
                      </article>
                    );
                  })}
                </div>
              ) : (
                <p className="rounded-md border border-[#E2DDD2] bg-[#FFFFFF] px-4 py-3 text-xs text-[#64606E] dark:border-[#242C40] dark:bg-[#111624] dark:text-[#94A3B8]">
                  سجّل حالة «مسبار» أو «أخفق» على أي بند في الدرج الجانبي لعرض خطة العلاج ذات المراحل
                  الأربع هنا.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};

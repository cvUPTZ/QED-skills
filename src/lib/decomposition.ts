import primaryFourLayerRaw from '../data/primaryFourLayer.json';
import primaryRemediationRaw from '../data/primaryRemediation.json';
import { PRIMARY_AUDIT_DOCS } from '../data/primaryAudit';
import { GRADE_LABELS_AR, NODE_BY_ID } from './curriculum';
import { QAState, cleanExpectedText, formatDocKindAr } from './qaStore';

export interface FourLayerStep {
  step_id: string;
  order: number;
  depends_on_steps: string[];
  step_skills: string[];
  gate: QAState;
  label_ar?: string;
}

export interface FourLayerItem {
  id: string;
  gate: QAState;
  points_official?: number;
  skills: string[];
  expected: string;
  steps: FourLayerStep[];
}

export interface FourLayerDocument {
  doc_id: string;
  grade: string;
  kind: 'devoir' | 'exam' | string;
  audit_score_35: number;
  qa_flags: string[];
  items: FourLayerItem[];
}

export interface FourLayerBundle {
  schema_version: string;
  generated_at: string;
  cycle: string;
  grades: string[];
  term: number;
  publication_policy: string;
  documents: FourLayerDocument[];
}

export interface LinkedRemediation {
  entry_index: number;
  grade: string;
  misconception_id: string;
  target_skills: string[];
  title_ar: string;
  diagnostic_probe: {
    prompt_ar: string;
    decision_rule_ar: string;
    gate: string;
  };
  learning_plan: Array<{
    phase: number;
    label_ar: string;
    action_ar: string;
  }>;
}

export const FOUR_LAYER_BUNDLE = primaryFourLayerRaw as unknown as FourLayerBundle;

const REMEDIATION_ENTRIES = (
  primaryRemediationRaw as unknown as { remediation_entries: LinkedRemediation[] }
).remediation_entries;

/** Exact Arabic titles & Curriculum Graph skill mapping for the 28 primary 4-layer skills */
export const PRIMARY_SKILL_DICTIONARY: Record<
  string,
  { labelAr: string; graphSkillId: string; domainAr: string }
> = {
  'DZ-1AP-SK-001': { labelAr: 'العدّ وكتابة الأعداد من 0 إلى 10', graphSkillId: '1AP-001', domainAr: 'الأعداد والحساب' },
  'DZ-1AP-SK-002': { labelAr: 'إكمال كمية إلى عدد معطى (الجمع التصاعدي)', graphSkillId: '1AP-005', domainAr: 'الأعداد والحساب' },
  'DZ-1AP-SK-003': { labelAr: 'مقارنة الكميات (أكثر من / أقل من / بقدر)', graphSkillId: '1AP-003', domainAr: 'الأعداد والحساب' },
  'DZ-1AP-SK-004': { labelAr: 'الجمع البسيط وحل وضعية زيادة إلى 10', graphSkillId: '1AP-010', domainAr: 'الأعداد والحساب' },
  'DZ-1AP-SK-005': { labelAr: 'التموضع في الفضاء (فوق / تحت / أمام / وراء)', graphSkillId: '1AP-007', domainAr: 'الفضاء والهندسة' },
  'DZ-1AP-SK-006': { labelAr: 'مقارنة وترتيب الأطوال (الأشرطة)', graphSkillId: '1AP-006', domainAr: 'المقادير والقياس' },

  'DZ-2AP-SK-001': { labelAr: 'قراءة وكتابة وتفكيك الأعداد إلى 99 (وحدات وعشرات)', graphSkillId: '2AP-001', domainAr: 'الأعداد والحساب' },
  'DZ-2AP-SK-002': { labelAr: 'مقارنة وترتيب الأعداد إلى 99 والعدد السابق/الموالي', graphSkillId: '2AP-002', domainAr: 'الأعداد والحساب' },
  'DZ-2AP-SK-003': { labelAr: 'الجمع والطرح العمودي والوضعية الإدماجية إلى 99', graphSkillId: '2AP-006', domainAr: 'الأعداد والحساب' },
  'DZ-2AP-SK-006': { labelAr: 'نقل شكل وتعيين خانات على مرصوفة', graphSkillId: '2AP-010', domainAr: 'الفضاء والهندسة' },

  'DZ-3AP-SK-001': { labelAr: 'الأعداد إلى 999: رقم العشرات مقابل عدد العشرات والتفكيك', graphSkillId: '3AP-001', domainAr: 'الأعداد والحساب' },
  'DZ-3AP-SK-003': { labelAr: 'الجمع والطرح العمودي إلى 999 ووضعية مرحلتين', graphSkillId: '3AP-005', domainAr: 'الأعداد والحساب' },
  'DZ-3AP-SK-005': { labelAr: 'قياس وتحويل وترتيب السعات (L / cL)', graphSkillId: '3AP-010', domainAr: 'المقادير والقياس' },
  'DZ-3AP-SK-006': { labelAr: 'تعيين خانات وتشفير مسلك على المرصوفة', graphSkillId: '3AP-006', domainAr: 'الفضاء والهندسة' },
  'DZ-3AP-SK-008': { labelAr: 'قراءة واستخراج معطيات من مخطط أعمدة', graphSkillId: '3AP-008', domainAr: 'تنظيم المعطيات' },

  'DZ-4AP-SK-001': { labelAr: 'الأعداد إلى 999999: المراتب والحصر بين عشرتين ومئتين', graphSkillId: '4AP-001', domainAr: 'الأعداد والحساب' },
  'DZ-4AP-SK-003': { labelAr: 'الجمع والطرح العمودي على الأعداد الكبيرة', graphSkillId: '4AP-003', domainAr: 'الأعداد والحساب' },
  'DZ-4AP-SK-004': { labelAr: 'الضرب العمودي وحل وضعية إدماجية من 3 مراحل', graphSkillId: '4AP-004', domainAr: 'الأعداد والحساب' },
  'DZ-4AP-SK-005': { labelAr: 'تحويل وترتيب وحدات الأطوال والكتل (g/dag/hg/kg)', graphSkillId: '4AP-006', domainAr: 'المقادير والقياس' },
  'DZ-4AP-SK-006': { labelAr: 'تعيين منتصف قطعة مستقيم ورسم المستقيم العمودي بالكوس', graphSkillId: '4AP-008', domainAr: 'الفضاء والهندسة' },
  'DZ-4AP-SK-008': { labelAr: 'قراءة وتحليل مخططات وجداول المعطيات', graphSkillId: '4AP-009', domainAr: 'تنظيم المعطيات' },

  'DZ-5AP-SK-001': { labelAr: 'الأعداد إلى الملايين: الكتابة والمراتب والمضاعفات', graphSkillId: '5AP-001', domainAr: 'الأعداد والحساب' },
  'DZ-5AP-SK-002': { labelAr: 'المقارنة والترتيب والحصر للأعداد الكبيرة', graphSkillId: '5AP-002', domainAr: 'الأعداد والحساب' },
  'DZ-5AP-SK-003': { labelAr: 'الجمع والطرح العمودي وحساب الباقي في الوضعيات', graphSkillId: '5AP-003', domainAr: 'الأعداد والحساب' },
  'DZ-5AP-SK-004': { labelAr: 'الضرب والقسمة الإقليدية والوضعية متعددة العمليات', graphSkillId: '5AP-004', domainAr: 'الأعداد والحساب' },
  'DZ-5AP-SK-005': { labelAr: 'التحويلات المترية المركبة (الأطوال والكتل)', graphSkillId: '5AP-005', domainAr: 'المقادير والقياس' },
  'DZ-5AP-SK-006': { labelAr: 'التعامد والمسافة العمودية بين نقطة ومستقيم', graphSkillId: '5AP-006', domainAr: 'الفضاء والهندسة' },
  'DZ-5AP-SK-007': { labelAr: 'تفكيك الكسور والأعداد العشرية والتحويلات', graphSkillId: '5AP-009', domainAr: 'الأعداد والحساب' },
  'DZ-5AP-SK-008': { labelAr: 'قراءة وتحليل الجداول والمخططات الإحصائية', graphSkillId: '5AP-008', domainAr: 'تنظيم المعطيات' },
};

export const QA_FLAG_LABELS_AR: Record<string, string> = {
  NO_RUBRIC_POINTS: 'غياب سلّم التنقيط الصريح على 10 في الوثيقة الأصلية',
  KEY_TYPO_27_INSTEAD_OF_26: 'خطأ في مفتاح التصحيح: كُتب 27 بدل 26 للعدد الذي يلي 25',
  DUPLICATE_ACT6_NUMBERING: 'تكرار ترقيم النشاط 6 في الورقة الأصلية',
  KEY_TYPO_416_INSTEAD_OF_419: 'خطأ حسابي في الحل: كُتب 416 بدل 419',
  PROMPT_AND_KEY_TRUNCATED_58629_TO_5862: 'سقوط الرقم 9: المعطى 58629 وحُصر 5862 فقط',
  KEY_DOUBLE_ERROR_MASS_ORDERING_SIGN_AND_SWAP: 'خطأ مزدوج في ترتيب الكتل: عكس رمز المقارنة وقلب 4230g مع 5000g',
  HEADER_YEAR_TYPO_2015: 'خطأ تاريخ في الترويسة (2015 بدل 2025)',
  DECIMAL_CONVERSION_IN_TERM1: 'إدراج عدد عشري في الفصل الأول خارج التدرج المعتاد',
  PROMPT_TYPO_5000_VS_65000: 'خطأ مطبعي في النص: 5000 بدل 65000 DA',
  KEY_TYPO_5200_VS_59200: 'خطأ مطبعي في الحل: 5200 بدل 59200 DA',
  FRACTION_AND_DECIMAL_IN_T1: 'إدراج كسر وعدد عشري في اختبار الفصل الأول',
};

export function resolvePrimarySkill(skillCode: string): {
  code: string;
  labelAr: string;
  graphSkillId: string;
  domainAr: string;
} {
  const dict = PRIMARY_SKILL_DICTIONARY[skillCode];
  if (dict) {
    return { code: skillCode, ...dict };
  }
  const short = skillCode.replace(/^DZ-/, '').replace(/-SK-/, '-');
  const graphNode = NODE_BY_ID.get(short);
  return {
    code: skillCode,
    labelAr: graphNode?.name ?? skillCode,
    graphSkillId: graphNode?.id ?? '1AP-001',
    domainAr: 'الرياضيات',
  };
}

export function formatExerciseTitleAr(doc: FourLayerDocument, item: FourLayerItem): string {
  const gradeAr = GRADE_LABELS_AR[doc.grade] ?? doc.grade;
  const kindAr = formatDocKindAr(doc.doc_id, doc.kind);
  if (item.id.endsWith('-SIT')) {
    return `${gradeAr} · ${kindAr} — الوضعية الإدماجية`;
  }
  const m = item.id.match(/E(\d+)/i);
  const num = m ? Number(m[1]) : null;
  return num ? `${gradeAr} · ${kindAr} — التمرين ${num}` : `${gradeAr} · ${kindAr}`;
}

export function getAuditDocMeta(doc: FourLayerDocument) {
  const shortPrefix = `DZ-${doc.grade}-T1${doc.kind === 'exam' ? 'E' : 'D'}`;
  return PRIMARY_AUDIT_DOCS.find((d) => d.docId === shortPrefix) ?? null;
}

export function getLinkedRemediations(skillCodes: string[]): LinkedRemediation[] {
  const set = new Set(skillCodes);
  return REMEDIATION_ENTRIES.filter((r) =>
    (r.target_skills ?? []).some((s) => set.has(s))
  );
}

const CUSTOM_STEPS_KEY = 'qed_custom_decomposed_steps_v1';

export function loadCustomStepsMap(): Record<string, FourLayerStep[]> {
  try {
    const raw = localStorage.getItem(CUSTOM_STEPS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, FourLayerStep[]>) : {};
  } catch {
    return {};
  }
}

export function saveCustomStepsForItem(itemId: string, steps: FourLayerStep[]): void {
  try {
    const all = loadCustomStepsMap();
    all[itemId] = steps;
    localStorage.setItem(CUSTOM_STEPS_KEY, JSON.stringify(all));
  } catch {
    // ignore storage errors
  }
}

export function resetCustomStepsForItem(itemId: string): void {
  try {
    const all = loadCustomStepsMap();
    delete all[itemId];
    localStorage.setItem(CUSTOM_STEPS_KEY, JSON.stringify(all));
  } catch {
    // ignore storage errors
  }
}

export function getItemExpectedClean(item: FourLayerItem): string {
  const clean = cleanExpectedText(item.expected);
  return clean || 'بانتظار توثيق الحل النموذجي من الأستاذ';
}

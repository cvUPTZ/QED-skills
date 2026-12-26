// ============================================================================
// QED — Deterministic Pre-Flight QA Check Engine
// Enforces hard quality invariants before any exercise/step/skill can be
// published or assembled into a student digital session or A4 paper packet:
//   1. No duplicate exerciseId or normalized statementAr within a sheet/session
//   2. Student prompt free of internal review notes (/qa, SymPy, ONEC, يُراجَع,
//      BLOCKER, AUD-...) and direct answer leaks
//   3. Explicit imperative verb or question phrasing in every answerable sub-part
//   4. Foreign-key integrity (linkedExamStepIds, prereqSkillIds, misconceptionId)
// ============================================================================

import { auditSvgVertexCoherence } from '../src/lib/textbook4amFigures.js';
import { checkStepPacingAlignment } from './curriculumPacing.js';

export type PreflightSeverity = 'blocker' | 'warning';

export type PreflightIssueCode =
  | 'INTERNAL_NOTE_LEAK'
  | 'DIRECT_ANSWER_LEAK'
  | 'MISSING_ACTION_VERB_OR_QUESTION'
  | 'EMPTY_STATEMENT'
  | 'DUPLICATE_EXERCISE_ID'
  | 'DUPLICATE_NORMALIZED_STATEMENT'
  | 'BROKEN_FK_SKILL'
  | 'BROKEN_FK_PREREQ'
  | 'BROKEN_FK_LINKED_STEP'
  | 'BROKEN_FK_MISCONCEPTION'
  | 'SVG_DUPLICATE_VERTEX'
  | 'SVG_INVENTED_VERTEX'
  | 'INVALID_BAREME_TOTAL'
  | 'INVALID_BAREME_GRANULARITY'
  | 'PACING_MISMATCH'
  | 'FLATTENED_MATH_NOTATION';

export interface PreflightIssue {
  code: PreflightIssueCode;
  severity: PreflightSeverity;
  recordType: 'step' | 'skill' | 'misconception' | 'packet';
  recordId: string;
  field: string;
  messageAr: string;
  evidence?: string;
}

export interface PreflightItemResult {
  recordId: string;
  recordType: 'step' | 'skill';
  ok: boolean;
  blockers: PreflightIssue[];
  warnings: PreflightIssue[];
}

export interface DatasetPreflightReport {
  checkedAt: string;
  totalSteps: number;
  totalSkills: number;
  totalMisconceptions: number;
  passingSteps: number;
  failingSteps: number;
  passingSkills: number;
  failingSkills: number;
  blockerCount: number;
  warningCount: number;
  byCode: Record<string, number>;
  stepResults: Record<string, PreflightItemResult>;
  skillResults: Record<string, PreflightItemResult>;
  issues: PreflightIssue[];
}

export interface MinimalStepForPreflight {
  stepId: string;
  skillId: string;
  track?: string;
  unit?: number;
  term?: string | null;
  exerciseId: string;
  statementAr: string;
  isolatedEntryGivensAr?: string;
  actionVerbAr?: string;
  prereqSkillIds?: string[];
  misconceptionId?: string;
  expectedAnswerAr?: string;
  qaGate?: string;
}

export interface MinimalSkillForPreflight {
  skillId: string;
  primaryDiagnosticSource?: string;
  prereqSkillIds?: string[];
  linkedExamStepIds?: string[];
  misconceptionId?: string;
  phase1InitialDiagnostic?: {
    itemId?: string;
    exerciseId?: string | null;
    statementAr?: string;
    promptAr?: string;
  };
  phase2DiscriminatingProbe?: {
    misconceptionId?: string | null;
  };
  qaGate?: string;
}

export interface MinimalMisconceptionForPreflight {
  misconceptionId: string;
  skillId: string;
}

export interface MinimalDatasetForPreflight {
  diagnosticMaster: MinimalSkillForPreflight[];
  realExamDiagnosticBank: MinimalStepForPreflight[];
  misconceptionsBank?: MinimalMisconceptionForPreflight[];
}

// ----------------------------------------------------------------------------
// 1. Statement normalization (duplicate detection)
// ----------------------------------------------------------------------------
export function stripArabicDiacritics(text: string): string {
  return String(text || '').replace(/[\u064B-\u065F\u0670\u0640]/g, '');
}

export function normalizeStatementAr(text: string): string {
  return stripArabicDiacritics(String(text || '').normalize('NFKC'))
    // Normalize Alef / Teh Marbuta / Alef Maksura
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    // Collapse punctuation & whitespace
    .replace(/[.,،؛:;!?؟()[\]{}"'«»\-–—_•·]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

// ----------------------------------------------------------------------------
// 2. Internal review notes & direct answer leak patterns
// ----------------------------------------------------------------------------
const INTERNAL_NOTE_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: '/qa', regex: /(?:^|\s)\/qa\b/i },
  { label: 'SymPy', regex: /\bSymPy\b/i },
  { label: 'ONEC', regex: /\bONEC\b/i },
  { label: 'يُراجَع', regex: /يُراجَع|يراجع\s*(?:الأستاذ|المراجع|داخلياً|قبل النشر)?/u },
  { label: 'BLOCKER', regex: /\bBLOCKER\b/i },
  { label: 'AUD-', regex: /\bAUD-[A-Z0-9-]+\b/i },
  {
    label: 'ملاحظة مراجعة داخلية',
    regex: /(?:ملاحظة\s+للمصحح|ملاحظة\s+للمراجع|التصحيح\s+النموذجي\s+الداخلي|TODO|FIXME|DRAFT\s*ONLY)/iu,
  },
];

const DIRECT_ANSWER_LEAK_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  {
    label: 'تصريح مباشر بالجواب',
    regex: /\(?\s*(?:الجواب\s*(?:الصحيح|النهائي)?|الإجابة\s*(?:الصحيحة|النهائية)?|الحل\s*النهائي)\s*[:：]/u,
  },
  {
    label: 'علامة تصحيح داخل النص',
    regex: /✓|✔|✅/u,
  },
  {
    label: 'سهم استنتاج عددي مباشر',
    regex: /(?:⇒|=>)\s*[-−+]?\d/u,
  },
  {
    label: 'تفسير جواب بين قوسين',
    regex: /\(\s*(?:الجواب|الإجابة|أي\s+الناتج|الناتج\s*=)\s*[^)]{1,60}\)/u,
  },
];

// Detects flattened powers/units (e.g. "4x2 - 1", "x2 + 3x", "cm2", "10-3") while ignoring indexed variables like x1, x2, d1, d2
const FLATTENED_POWER_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'أسّ مسطّح في عبارة جبرية', regex: /(?:\d[xyz][23](?![0-9])|(?<![A-Za-z0-9_])[xyz][23]\s*[+\-−=])/ },
  { label: 'وحدة مساحة/حجم مسطّحة', regex: /\b(?:cm|mm|dm|km|m)[23]\b(?![A-Za-z0-9_])/ },
  { label: 'قوة عشرة مسطّحة', regex: /(?<![0-9])10\s*-\s*[1-9]\b(?=\s*(?:×|\*|$|[،.;؛]))/ },
];

// ----------------------------------------------------------------------------
// 3. Explicit imperative verb / question phrasing check
// ----------------------------------------------------------------------------
const ARABIC_IMPERATIVE_AND_QUESTION_REGEX = new RegExp(
  [
    // Imperative / task verbs (matched on diacritic-stripped Arabic, with optional و/ف prefix)
    '(?:^|[\\s،؛.:()\\[\\]«»\\-–—])(?:[وف])?(?:',
    [
      'احسب', 'أحسب', 'حساب', 'احسبي', 'احسبوا',
      'اكمل', 'أكمل', 'كمل', 'املأ', 'إملأ', 'أملأ', 'املا',
      'انجز', 'أنجز', 'ضع', 'ضعي',
      'عين', 'ارسم', 'أرسم', 'انشئ', 'أنشئ', 'انشىء', 'أنشىء',
      'برهن', 'بين', 'اثبت', 'أثبت', 'علل', 'فسر', 'برر',
      'حل', 'استنتج', 'اوجد', 'أوجد', 'جد', 'أجب', 'اجب',
      'قارن', 'رتب', 'صنف', 'فكك',
      'بسط', 'انشر', 'أنشر', 'حلل', 'اختزل', 'أختزل',
      'حول', 'اكتب', 'أكتب', 'حدد', 'ادرس', 'أدرس',
      'تحقق', 'تاكد', 'تأكد', 'استخرج', 'استعمل', 'استعن',
      'مثل', 'اختر', 'أختر', 'اعط', 'أعط', 'اذكر', 'أذكر',
      'سم', 'صف', 'عد', 'لون', 'صل', 'اربط', 'أربط',
      'قس', 'شكل', 'كون', 'صحح',
      'عبر', 'وظف', 'طبق', 'احصر', 'أحصر',
      'قرب', 'دور', 'وحد', 'اشطب', 'أشطب',
      'احذف', 'أحذف', 'اضف', 'أضف', 'اقرا', 'اقرأ', 'أقرأ', 'إقرأ',
      'ابحث', 'أبحث', 'اجمع', 'أجمع', 'اطرح', 'أطرح', 'اضرب', 'أضرب', 'اقسم', 'أقسم',
      'تعرف', 'ميز', 'لاحظ', 'قدر', 'ساعد', 'ادرج', 'أدرج',
      'ارفق', 'أرفق', 'ضعوا', 'اكتشف', 'أكتشف', 'اختبر', 'أختبر', 'تثبت',
      'احط', 'أحط', 'حوط', 'سطر', 'انقل', 'أنقل', 'اسحب', 'استبدل',
      'وازن', 'قيس', 'عوض', 'توقع', 'ناقش', 'لخص',
      'ارفع', 'استكمل', 'ادعم', 'تتبع', 'تابع', 'استرجع', 'انطلق',
      'أتمم', 'اتمم', 'تمم', 'بيان', 'إيجاد', 'تعيين', 'إنشاء', 'إثبات',
      'برهنة', 'تمثيل', 'دراسة', 'مقارنة', 'ترتيب', 'تفكيك', 'تحويل', 'اختزال', 'تبسيط',
      'نشر', 'تحليل', 'حصر', 'تدوير', 'تقريب', 'ملء', 'إكمال', 'إنجاز', 'كتابة', 'تحديد',
      'استنتاج', 'إظهار', 'توضيح', 'تبرير', 'تعليل', 'قراءة', 'إعطاء', 'استعمال',
    ].join('|'),
    ')(?=$|[\\s،؛.:()\\[\\]«»\\-–—؟?])',
  ].join(''),
  'u'
);

const QUESTION_PHRASING_REGEX =
  /[؟?]|(?:^|[\s،؛.:()\-–—])(?:ما|ماذا|كم|بكم|هل|وهل|كيف|لماذا|أين|متى|أي|أيهما|أينما|فما|وما)(?=$|[\s،؛.:()])/u;

const EXPLICIT_FILL_BLANK_REGEX =
  /(?:\.{3,}|…|____+|☐|□|\[\s*\]|\(\s*\?\s*\)|=\s*\?|\?\s*=)/u;

const PARENT_DIRECTIVE_STEM_REGEX =
  /(?:أجب\s+بصحيح\s+أو\s+خطأ|صحيح\s+أم\s+خطأ|اختر\s+الإجابة|أكمل\s+(?:ما\s+يلي|الفراغ|الجدول|العبارات)|احسب\s+ما\s+يلي|قارن\s+بين|رتب|فكك|بسط|انشر|حلل|حول|اختزل|حل\s+(?:المعادلات|المتراجحات|الجمل)|أنجز|انجز)/u;

export function hasActionVerbOrQuestion(text: string): boolean {
  const cleaned = stripArabicDiacritics(String(text || '').trim());
  if (!cleaned) return false;
  return (
    ARABIC_IMPERATIVE_AND_QUESTION_REGEX.test(cleaned) ||
    QUESTION_PHRASING_REGEX.test(cleaned) ||
    EXPLICIT_FILL_BLANK_REGEX.test(cleaned)
  );
}

/**
 * Splits a multi-part exercise statement into top-level numbered sub-parts (`1)`, `2)`, `3)`),
 * without breaking math expressions like `(x + 2)` or `(z - 4)(z² - 4z + 16)`.
 */
export function extractAnswerableSubParts(statementAr: string): {
  leadIn: string;
  parts: string[];
} {
  const raw = String(statementAr || '').trim();
  if (!raw) return { leadIn: '', parts: [] };

  // Find genuine numbered sub-question markers (e.g., "1) ", "2) ") that are NOT closing
  // an open parenthesis in a math expression.
  const markerIndices: number[] = [];
  let parenDepth = 0;
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch === '(') {
      parenDepth += 1;
      continue;
    }
    if (ch === ')') {
      if (parenDepth > 0) parenDepth -= 1;
      continue;
    }
    if (parenDepth === 0) {
      const prev = i === 0 ? ' ' : raw[i - 1];
      if (/[\s.،؛:?!؟\n]/u.test(prev)) {
        const rest = raw.slice(i);
        if (/^[1-9]\)\s+\S/u.test(rest)) {
          markerIndices.push(i);
        }
      }
    }
  }

  if (markerIndices.length >= 2) {
    const leadIn = raw.slice(0, markerIndices[0]).trim();
    const parts: string[] = [];
    for (let k = 0; k < markerIndices.length; k += 1) {
      const start = markerIndices[k];
      const end = k + 1 < markerIndices.length ? markerIndices[k + 1] : raw.length;
      const seg = raw.slice(start, end).trim();
      if (seg) parts.push(seg);
    }
    return { leadIn, parts };
  }

  return { leadIn: '', parts: [raw] };
}

// ----------------------------------------------------------------------------
// 4. Item-level Pre-Flight Validation
// ----------------------------------------------------------------------------
export function validateStepPreflight(
  step: MinimalStepForPreflight,
  validSkillIds?: Set<string>,
  validMisconceptionIds?: Set<string>
): PreflightItemResult {
  const blockers: PreflightIssue[] = [];
  const warnings: PreflightIssue[] = [];
  const text = String(step.statementAr || '').trim();
  const givens = String(step.isolatedEntryGivensAr || '').trim();
  const studentVisibleCombined = [givens, text].filter(Boolean).join('\n');

  if (!text) {
    blockers.push({
      code: 'EMPTY_STATEMENT',
      severity: 'blocker',
      recordType: 'step',
      recordId: step.stepId,
      field: 'statementAr',
      messageAr: 'نص التمرين فارغ ولا يمكن عرضه للتلميذ.',
    });
  } else {
    // Check internal notes
    for (const pat of INTERNAL_NOTE_PATTERNS) {
      const m = studentVisibleCombined.match(pat.regex);
      if (m) {
        blockers.push({
          code: 'INTERNAL_NOTE_LEAK',
          severity: 'blocker',
          recordType: 'step',
          recordId: step.stepId,
          field: 'statementAr',
          messageAr: `يحتوي نص التلميذ على ملاحظة مراجعة داخلية (${pat.label}).`,
          evidence: m[0],
        });
      }
    }

    // Check direct answer leaks
    for (const pat of DIRECT_ANSWER_LEAK_PATTERNS) {
      const m = studentVisibleCombined.match(pat.regex);
      if (m) {
        blockers.push({
          code: 'DIRECT_ANSWER_LEAK',
          severity: 'blocker',
          recordType: 'step',
          recordId: step.stepId,
          field: 'statementAr',
          messageAr: `يحتوي نص التلميذ على تسريب مباشر للإجابة (${pat.label}).`,
          evidence: m[0],
        });
      }
    }

    // Check imperative verb or question phrasing in every answerable sub-part
    const { leadIn, parts } = extractAnswerableSubParts(text);
    const leadInClean = stripArabicDiacritics(leadIn);
    const hasParentDirective =
      Boolean(leadInClean) &&
      (PARENT_DIRECTIVE_STEM_REGEX.test(leadInClean) || hasActionVerbOrQuestion(leadInClean));

    const missingParts: string[] = [];
    for (const part of parts) {
      if (!hasActionVerbOrQuestion(part)) {
        if (hasParentDirective) continue;
        const isPureMathSubItem =
          /[=<>+\-×÷/²³√π]|\d/.test(part) &&
          part.length <= 55 &&
          hasActionVerbOrQuestion(text);
        if (!isPureMathSubItem) {
          missingParts.push(part.slice(0, 80));
        }
      }
    }
    if (missingParts.length > 0) {
      blockers.push({
        code: 'MISSING_ACTION_VERB_OR_QUESTION',
        severity: 'blocker',
        recordType: 'step',
        recordId: step.stepId,
        field: 'statementAr',
        messageAr: 'سؤال فرعي يفتقر إلى فعل أمر واضح أو صيغة استفهام قابلة للإجابة.',
        evidence: missingParts[0],
      });
    }
  }

  // Foreign keys
  if (validSkillIds) {
    if (!validSkillIds.has(step.skillId)) {
      blockers.push({
        code: 'BROKEN_FK_SKILL',
        severity: 'blocker',
        recordType: 'step',
        recordId: step.stepId,
        field: 'skillId',
        messageAr: `مرجع المهارة غير موجود في الجدول المرجعي: ${step.skillId}`,
        evidence: step.skillId,
      });
    }
    for (const prereq of step.prereqSkillIds || []) {
      if (prereq && !validSkillIds.has(prereq)) {
        blockers.push({
          code: 'BROKEN_FK_PREREQ',
          severity: 'blocker',
          recordType: 'step',
          recordId: step.stepId,
          field: 'prereqSkillIds',
          messageAr: `متطلب قبلي غير موجود في المخطط: ${prereq}`,
          evidence: prereq,
        });
      }
    }
  }

  if (validMisconceptionIds && step.misconceptionId) {
    if (!validMisconceptionIds.has(step.misconceptionId)) {
      blockers.push({
        code: 'BROKEN_FK_MISCONCEPTION',
        severity: 'blocker',
        recordType: 'step',
        recordId: step.stepId,
        field: 'misconceptionId',
        messageAr: `مرجع التصور الخاطئ غير موجود: ${step.misconceptionId}`,
        evidence: step.misconceptionId,
      });
    }
  }

  // Official Algerian annual curriculum pacing check (PACING_MISMATCH)
  if (step.track && step.term && typeof step.unit === 'number') {
    const pacing = checkStepPacingAlignment({
      track: step.track,
      unit: step.unit,
      term: step.term,
      statementAr: text,
    });
    if (!pacing.ok) {
      blockers.push({
        code: 'PACING_MISMATCH',
        severity: 'blocker',
        recordType: 'step',
        recordId: step.stepId,
        field: 'term',
        messageAr: pacing.reasonAr || 'عدم توافق مع التدرّج السنوي الرسمي.',
        evidence: pacing.evidence,
      });
    }
  }

  // Flattened math notation lint (x2 instead of x², cm2 instead of cm²)
  if (text) {
    for (const pat of FLATTENED_POWER_PATTERNS) {
      const m = text.match(pat.regex);
      if (m) {
        warnings.push({
          code: 'FLATTENED_MATH_NOTATION',
          severity: 'warning',
          recordType: 'step',
          recordId: step.stepId,
          field: 'statementAr',
          messageAr: `ترميز رياضي مسطّح (${pat.label}): يُنصح باستعمال الأسّ العلوي أو صيغة LaTeX.`,
          evidence: m[0],
        });
        break;
      }
    }
  }

  return {
    recordId: step.stepId,
    recordType: 'step',
    ok: blockers.length === 0,
    blockers,
    warnings,
  };
}

export function validateSkillPreflight(
  skill: MinimalSkillForPreflight,
  validSkillIds: Set<string>,
  validStepIds: Set<string>,
  validMisconceptionIds?: Set<string>
): PreflightItemResult {
  const blockers: PreflightIssue[] = [];
  const warnings: PreflightIssue[] = [];

  for (const prereq of skill.prereqSkillIds || []) {
    if (prereq && !validSkillIds.has(prereq)) {
      blockers.push({
        code: 'BROKEN_FK_PREREQ',
        severity: 'blocker',
        recordType: 'skill',
        recordId: skill.skillId,
        field: 'prereqSkillIds',
        messageAr: `متطلب قبلي غير موجود في المخطط: ${prereq}`,
        evidence: prereq,
      });
    }
  }

  const linkedIds = [...(skill.linkedExamStepIds || [])];
  if (
    skill.primaryDiagnosticSource === 'real_exam_sympy' &&
    skill.phase1InitialDiagnostic?.itemId
  ) {
    linkedIds.push(skill.phase1InitialDiagnostic.itemId);
  }
  for (const linkedStepId of linkedIds) {
    if (linkedStepId && !validStepIds.has(linkedStepId)) {
      blockers.push({
        code: 'BROKEN_FK_LINKED_STEP',
        severity: 'blocker',
        recordType: 'skill',
        recordId: skill.skillId,
        field: 'linkedExamStepIds',
        messageAr: `خطوة الامتحان المرتبطة غير موجودة: ${linkedStepId}`,
        evidence: linkedStepId,
      });
    }
  }

  const miscIds = [
    skill.misconceptionId,
    skill.phase2DiscriminatingProbe?.misconceptionId || undefined,
  ].filter(Boolean) as string[];

  if (validMisconceptionIds) {
    for (const mid of miscIds) {
      if (!validMisconceptionIds.has(mid)) {
        blockers.push({
          code: 'BROKEN_FK_MISCONCEPTION',
          severity: 'blocker',
          recordType: 'skill',
          recordId: skill.skillId,
          field: 'misconceptionId',
          messageAr: `مرجع التصور الخاطئ غير موجود: ${mid}`,
          evidence: mid,
        });
      }
    }
  }

  const promptAr =
    skill.phase1InitialDiagnostic?.statementAr || skill.phase1InitialDiagnostic?.promptAr;
  if (promptAr) {
    for (const pat of INTERNAL_NOTE_PATTERNS) {
      const m = promptAr.match(pat.regex);
      if (m) {
        blockers.push({
          code: 'INTERNAL_NOTE_LEAK',
          severity: 'blocker',
          recordType: 'skill',
          recordId: skill.skillId,
          field: 'phase1InitialDiagnostic.statementAr',
          messageAr: `يحتوي نص التشخيص الابتدائي للمهارة على ملاحظة داخلية (${pat.label}).`,
          evidence: m[0],
        });
      }
    }
  }

  return {
    recordId: skill.skillId,
    recordType: 'skill',
    ok: blockers.length === 0,
    blockers,
    warnings,
  };
}

// ----------------------------------------------------------------------------
// 5. Packet / Sheet-level Pre-Flight Validation (dedup + item checks)
// ----------------------------------------------------------------------------
export interface PacketPreflightItem {
  exerciseId: string;
  stepId: string;
  statementAr: string;
  isolatedEntryGivensAr?: string;
  skillId: string;
  prereqSkillIds?: string[];
  misconceptionId?: string;
  figureSvg?: string | null;
  points?: number | null;
}

export interface PacketPreflightReport {
  ok: boolean;
  checkedCount: number;
  blockerCount: number;
  duplicateExerciseIds: string[];
  duplicateStatements: string[];
  issues: PreflightIssue[];
}

export function validatePacketPreflight(
  items: PacketPreflightItem[],
  validSkillIds?: Set<string>,
  validMisconceptionIds?: Set<string>,
  options?: { enforceTwentyPointScale?: boolean }
): PacketPreflightReport {
  const issues: PreflightIssue[] = [];
  const seenExerciseIds = new Set<string>();
  const seenStatements = new Set<string>();
  const duplicateExerciseIds: string[] = [];
  const duplicateStatements: string[] = [];
  let sumPoints = 0;

  for (const item of items) {
    if (item.exerciseId) {
      if (seenExerciseIds.has(item.exerciseId)) {
        duplicateExerciseIds.push(item.exerciseId);
        issues.push({
          code: 'DUPLICATE_EXERCISE_ID',
          severity: 'blocker',
          recordType: 'packet',
          recordId: item.stepId,
          field: 'exerciseId',
          messageAr: `تكرار معرّف التمرين داخل الورقة الواحدة: ${item.exerciseId}`,
          evidence: item.exerciseId,
        });
      }
      seenExerciseIds.add(item.exerciseId);
    }

    const norm = normalizeStatementAr(item.statementAr);
    if (norm) {
      if (seenStatements.has(norm)) {
        duplicateStatements.push(item.stepId);
        issues.push({
          code: 'DUPLICATE_NORMALIZED_STATEMENT',
          severity: 'blocker',
          recordType: 'packet',
          recordId: item.stepId,
          field: 'statementAr',
          messageAr: `تكرار نص تمرين متطابق بعد التطبيع داخل الورقة الواحدة (${item.stepId}).`,
          evidence: item.statementAr.slice(0, 80),
        });
      }
      seenStatements.add(norm);
    }

    // Stage 3 QC Gate — SVG vertex coherence audit (zero duplicate or invented vertices)
    if (item.figureSvg) {
      const svgAudit = auditSvgVertexCoherence(item.figureSvg, item.statementAr);
      if (svgAudit.duplicateVertices.length > 0) {
        issues.push({
          code: 'SVG_DUPLICATE_VERTEX',
          severity: 'blocker',
          recordType: 'packet',
          recordId: item.stepId,
          field: 'figureSvg',
          messageAr: `تكرار تسمية رأس هندسي داخل الشكل (${svgAudit.duplicateVertices.join(', ')}).`,
          evidence: svgAudit.duplicateVertices.join(', '),
        });
      }
      if (svgAudit.inventedVertices.length > 0) {
        issues.push({
          code: 'SVG_INVENTED_VERTEX',
          severity: 'blocker',
          recordType: 'packet',
          recordId: item.stepId,
          field: 'figureSvg',
          messageAr: `وجود رؤوس غير مذكورة في النص داخل الشكل (${svgAudit.inventedVertices.join(', ')}).`,
          evidence: svgAudit.inventedVertices.join(', '),
        });
      }
    }

    // Stage 3 QC Gate — Algerian 0.25-point granularity & 20/20 sum check for graded BEM packets
    if (options?.enforceTwentyPointScale) {
      const pts = typeof item.points === 'number' && Number.isFinite(item.points) ? item.points : 0;
      sumPoints += pts;
      const quarterRemainder = Math.abs(pts * 4 - Math.round(pts * 4));
      if (pts <= 0 || quarterRemainder > 1e-6) {
        issues.push({
          code: 'INVALID_BAREME_GRANULARITY',
          severity: 'blocker',
          recordType: 'packet',
          recordId: item.stepId,
          field: 'points',
          messageAr: `تنقيط التمرين (${pts} ن) لا يحترم مضاعفات ربع النقطة (0.25 ن).`,
          evidence: String(pts),
        });
      }
    }

    const res = validateStepPreflight(item, validSkillIds, validMisconceptionIds);
    issues.push(...res.blockers, ...res.warnings);
  }

  if (options?.enforceTwentyPointScale && Math.abs(sumPoints - 20) > 1e-6) {
    issues.push({
      code: 'INVALID_BAREME_TOTAL',
      severity: 'blocker',
      recordType: 'packet',
      recordId: 'packet-bareme',
      field: 'points',
      messageAr: `مجموع التنقيط يساوي ${sumPoints} ن بدلاً من 20 ن.`,
      evidence: String(sumPoints),
    });
  }

  const blockerCount = issues.filter((i) => i.severity === 'blocker').length;
  return {
    ok: blockerCount === 0,
    checkedCount: items.length,
    blockerCount,
    duplicateExerciseIds,
    duplicateStatements,
    issues,
  };
}

// ----------------------------------------------------------------------------
// 6. Full Dataset Pre-Flight Audit
// ----------------------------------------------------------------------------
export function runDatasetPreflightAudit(
  dataset: MinimalDatasetForPreflight
): DatasetPreflightReport {
  const validSkillIds = new Set((dataset.diagnosticMaster || []).map((s) => s.skillId));
  const validStepIds = new Set((dataset.realExamDiagnosticBank || []).map((b) => b.stepId));
  const validMisconceptionIds = new Set(
    (dataset.misconceptionsBank || []).map((m) => m.misconceptionId)
  );

  const stepResults: Record<string, PreflightItemResult> = {};
  const skillResults: Record<string, PreflightItemResult> = {};
  const issues: PreflightIssue[] = [];

  let passingSteps = 0;
  let failingSteps = 0;
  for (const step of dataset.realExamDiagnosticBank || []) {
    const res = validateStepPreflight(step, validSkillIds, validMisconceptionIds);
    stepResults[step.stepId] = res;
    if (res.ok) passingSteps += 1;
    else failingSteps += 1;
    issues.push(...res.blockers, ...res.warnings);
  }

  let passingSkills = 0;
  let failingSkills = 0;
  for (const skill of dataset.diagnosticMaster || []) {
    const res = validateSkillPreflight(
      skill,
      validSkillIds,
      validStepIds,
      validMisconceptionIds
    );
    skillResults[skill.skillId] = res;
    if (res.ok) passingSkills += 1;
    else failingSkills += 1;
    issues.push(...res.blockers, ...res.warnings);
  }

  for (const misc of dataset.misconceptionsBank || []) {
    if (misc.skillId && !validSkillIds.has(misc.skillId)) {
      issues.push({
        code: 'BROKEN_FK_SKILL',
        severity: 'blocker',
        recordType: 'misconception',
        recordId: misc.misconceptionId,
        field: 'skillId',
        messageAr: `مرجع المهارة في بنك التصورات الخاطئة غير موجود: ${misc.skillId}`,
        evidence: misc.skillId,
      });
    }
  }

  const byCode: Record<string, number> = {};
  let blockerCount = 0;
  let warningCount = 0;
  for (const issue of issues) {
    byCode[issue.code] = (byCode[issue.code] || 0) + 1;
    if (issue.severity === 'blocker') blockerCount += 1;
    else warningCount += 1;
  }

  return {
    checkedAt: new Date().toISOString(),
    totalSteps: (dataset.realExamDiagnosticBank || []).length,
    totalSkills: (dataset.diagnosticMaster || []).length,
    totalMisconceptions: (dataset.misconceptionsBank || []).length,
    passingSteps,
    failingSteps,
    passingSkills,
    failingSkills,
    blockerCount,
    warningCount,
    byCode,
    stepResults,
    skillResults,
    issues,
  };
}

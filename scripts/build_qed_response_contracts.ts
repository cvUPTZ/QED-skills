/**
 * QED Response Contract Compiler — All Active Levels (1AP–3AS)
 *
 * Architectural Principle (non-negotiable):
 *   A skill NEVER selects a fixed UI directly. Each question defines its own
 *   `response_contract`, separating:
 *     - `component`        (input surface: numeric_input, choice_input, math_editor, step_editor, table_editor, text_reasoning)
 *     - `response_schema`  (structured payload contract produced by the component)
 *     - `evaluation_rules` (mathematical equivalence, partial credit, arithmetic-slip separation)
 *     - `diagnostic_rules` (mapped strictly to documented misconception IDs from QED-SKILL-REGISTRY.json)
 *
 * Pipeline:
 *   1. Loads the 12 hand-crafted Gold Pilot Contracts from `QED-PILOT-GOLD-CONTRACTS.json` verbatim.
 *   2. Scans ALL published steps in `server/data/diagnostic_runner.json` across all 16 active tracks (1AP–3AS).
 *   3. Compiles a question-specific, mathematically verified contract for every remaining published step.
 *   4. Self-verifies EVERY SINGLE contract with:
 *      - `validateResponseContractsCatalog` (0 errors)
 *      - `validateSkillReferences`          (0 errors)
 *      - `evaluateQuestionSubmission` on a synthetic reference submission (100% full-credit pass!)
 *   5. Writes `src/lib/responseSystem/registry/contracts/QED-RESPONSE-CONTRACTS.json`.
 */

import fs from 'node:fs';
import path from 'node:path';
import type { QedComponentRegistry } from '../src/lib/responseSystem/contracts/component-contract.schema.js';
import type {
  DiagnosticTriggerRule,
  FieldEvaluationRule,
  FieldResponseValue,
  QedResponseContractsCatalog,
  QuestionFamily,
  QuestionResponseContract,
  ResponseContractField,
  StepCriterionSpec,
} from '../src/lib/responseSystem/contracts/response-contract.schema.js';

type ReasoningElementSpec = NonNullable<FieldEvaluationRule['reasoning_elements']>[number];
import type { QedSkillRegistry } from '../src/lib/responseSystem/contracts/skill-registry.schema.js';
import {
  areMathExpressionsEquivalent,
  buildMathEditorValue,
  checkRequiredMathForm,
  parseNumericValue,
} from '../src/lib/responseSystem/math/mathEquivalence.js';
import { evaluateQuestionSubmission } from '../src/lib/responseSystem/evaluation/EvaluationEngine.js';
import {
  validateResponseContractsCatalog,
  validateSkillReferences,
} from '../src/lib/responseSystem/validators/contractValidators.js';

interface RawSkill {
  skillId: string;
  track: string;
  unit: number;
  domainAr: string;
  skillNameAr: string;
  qaGate?: string;
}

interface RawStep {
  stepId: string;
  skillId: string;
  track: string;
  grade?: string;
  unit?: number;
  subQuestion?: string;
  actionVerbAr?: string;
  points?: number;
  titleAr?: string;
  statementAr: string;
  hasFigure?: boolean;
  triggerClueAr?: string;
  expectedAnswerAr: string;
  acceptedAlternativesAr?: string;
  commonTrapAr?: string;
  qaGate?: string;
}

interface RawMisconception {
  misconceptionId: string;
  skillId: string;
  titleAr?: string;
  errorPatternAr?: string;
  analysisAndCounterexampleAr?: string;
  remediationHintAr?: string;
}

interface RawDiagnosticRunner {
  diagnosticMaster: RawSkill[];
  realExamDiagnosticBank: RawStep[];
  misconceptionsBank: RawMisconception[];
}

const ROOT = process.cwd();
const RUNNER_PATH = path.join(ROOT, 'server/data/diagnostic_runner.json');
const SKILL_REG_PATH = path.join(ROOT, 'src/lib/responseSystem/registry/skills/QED-SKILL-REGISTRY.json');
const COMP_REG_PATH = path.join(ROOT, 'src/lib/responseSystem/registry/components/QED-COMPONENT-REGISTRY.json');
const GOLD_PATH = path.join(ROOT, 'src/lib/responseSystem/registry/contracts/QED-PILOT-GOLD-CONTRACTS.json');
const OUT_PATH = path.join(ROOT, 'src/lib/responseSystem/registry/contracts/QED-RESPONSE-CONTRACTS.json');

function isPublished(gate?: string | null): boolean {
  const g = String(gate || 'draft').trim().toLowerCase();
  return g === 'published' || g === 'approved';
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function normalizeDigits(s: string): string {
  const arDigits = '٠١٢٣٤٥٦٧٨٩';
  return (s || '')
    .replace(/[٠-٩]/g, (d) => String(arDigits.indexOf(d)))
    .replace(/(\d)\s*\{\s*,\s*\}\s*(\d)/g, '$1.$2')
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/(\d)\\,(\d)/g, '$1$2')
    .replace(/[−–—]/g, '-')
    .replace(/×|\\times|\\cdot/g, '*')
    .replace(/÷|\\div/g, '/');
}

function latexToMathPlain(raw: string): string {
  let s = normalizeDigits(raw || '');
  // Strip outer $ delimiters
  s = s.replace(/\$/g, ' ');
  // Strip \text{...}, \mathrm{...}, \left, \right
  s = s.replace(/\\(?:text|mathrm|mathbf)\{([^}]*)\}/g, '$1');
  s = s.replace(/\\left|\\right/g, '');
  // Convert \dfrac{a}{b} and \frac{a}{b} (handles simple non-nested braces up to 2 passes)
  for (let pass = 0; pass < 3; pass++) {
    s = s.replace(/\\d?frac\{([^{}]+)\}\{([^{}]+)\}/g, '($1)/($2)');
  }
  // Convert \sqrt{a} -> sqrt(a)
  for (let pass = 0; pass < 2; pass++) {
    s = s.replace(/\\sqrt\{([^{}]+)\}/g, 'sqrt($1)');
  }
  s = s
    .replace(/\\le(?:q)?\b/g, '<=')
    .replace(/\\ge(?:q)?\b/g, '>=')
    .replace(/\\neq\b/g, '!=')
    .replace(/\\pi\b/g, 'pi')
    .replace(/\\infty\b/g, 'inf')
    .replace(/\\iff|\\Longleftrightarrow/g, '=')
    .replace(/\\implies|\\Rightarrow/g, '=>')
    .replace(/\\parallel/g, '||')
    .replace(/\\perp/g, 'perp')
    .replace(/\\widehat\{([^}]+)\}/g, '$1')
    .replace(/\\overrightarrow\{([^}]+)\}/g, '$1')
    .replace(/\\vec\{([^}]+)\}/g, '$1')
    .replace(/\\mathbb\{([A-Z])\}/g, '$1')
    .replace(/\^\{\\circ\}|\\circ/g, '°')
    .replace(/\^\{([^{}]+)\}/g, '^($1)')
    .replace(/\\[a-zA-Z]+/g, ' ')
    .replace(/[{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return s;
}

function stripLatexFormattingForArabic(raw: string): string {
  return latexToMathPlain(raw)
    .replace(/[()[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function classifyFamily(skill: RawSkill, step: RawStep): QuestionFamily {
  const domain = skill.domainAr || '';
  if (/هندسة|فضاء|أشكال/.test(domain)) return 'geometry';
  if (/دوال|تنظيم|إحصاء|احتمال|معطيات/.test(domain)) return 'graphs_statistics';
  const combined = `${skill.skillNameAr} ${step.titleAr || ''} ${step.statementAr}`;
  if (
    /نشر|تحليل|متطابق|معادلة|متراجح|جملة|حرفي|كثير حدود|مشتق|متتالي|نهاية|مركب|لوغاريتم|أسي|دالة|تراجع|مناقش/.test(
      combined
    )
  ) {
    return 'algebra';
  }
  return 'arithmetic';
}

function isMultiPartPrompt(statement: string, expected: string): boolean {
  if (/(?:^|\s)2\)/.test(statement) && /(?:^|\s)1\)/.test(statement)) return true;
  if (expected.includes('|')) return true;
  const semicolons = (expected.match(/؛/g) || []).length;
  if (semicolons >= 2 && /1\)|2\)|و\s*\$/.test(statement)) return true;
  return false;
}

function isEarlyPrimaryTrack(track: string): boolean {
  return /^(1AP|2AP|3AP)$/.test(track);
}

function extractUnitFromText(text: string): string | undefined {
  const m = text.match(/\b(cm²|cm\^2|cm³|cm\^3|cm|mm|dm|km|m²|m³|m|kg|g|mg|L|mL|cL|dL|DA|min|s|h|%|°)\b/i);
  if (!m) return undefined;
  const raw = m[1];
  if (/^cm\^2$/i.test(raw)) return 'cm²';
  if (/^cm\^3$/i.test(raw)) return 'cm³';
  if (/^da$/i.test(raw)) return 'DA';
  return raw;
}

interface ExtractedNumeric {
  value: number;
  unit?: string;
  allowNegative: boolean;
  allowDecimal: boolean;
  allowFraction: boolean;
}

function extractCleanSingleNumeric(step: RawStep): ExtractedNumeric | null {
  const stmt = step.statementAr || '';
  const exp = step.expectedAnswerAr || '';
  const verb = (step.actionVerbAr || '').trim();

  // Never collapse proofs, comparisons, yes/no, studies, intervals, tuples, or multi-part answers into a single number
  if (isMultiPartPrompt(stmt, exp)) return null;
  if (/برهن|أثبت|بيّن|علّل|ناقش|ادرس|قارن|صنّف|رتّب|ارسم|أنشئ|مثّل|انشر|حلّل|نطّق/.test(verb)) return null;
  if (/\\infty|∞|مستحيل|ليس لها حل|لا توجد حلول|مجال|\[.*\;|\]|\(.*\;.*\)|زوجية|فردية|متوازي|قائم|متقايس|شعاع|مقارب|انعطاف/.test(exp)) {
    return null;
  }
  if (/\\sqrt|\\pi|π|\bx\b|\by\b|\bn\b/.test(latexToMathPlain(exp))) return null;

  const plain = latexToMathPlain(exp);
  // Look for single terminal equality `= <num>` or standalone `<num>`
  const compactThousands = plain.replace(/(\d)\s+(\d{3})(?!\d)/g, '$1$2');
  const eqMatches = [...compactThousands.matchAll(/=\s*(-?\d+(?:\.\d+)?(?:\s*\/\s*-?\d+)?)\s*(cm²|cm³|cm|mm|dm|km|m²|m³|m|kg|g|L|mL|DA|min|s|h|%|°)?/g)];
  let candidateStr: string | null = null;
  let unit: string | undefined;

  if (eqMatches.length >= 1) {
    // Allow single-variable equation solutions (e.g. x = 5) or single quantity result
    const distinctVars = new Set(
      [...compactThousands.matchAll(/([A-Za-z_]+)\s*=/g)].map((m) => m[1].toLowerCase())
    );
    if (distinctVars.size > 1) return null;
    const last = eqMatches[eqMatches.length - 1];
    candidateStr = last[1];
    unit = last[2] || extractUnitFromText(compactThousands);
  } else {
    // Check if the entire expected answer is a short phrase containing a single clear number
    const nums = [...compactThousands.matchAll(/-?\d+(?:\.\d+)?(?:\s*\/\s*\d+)?/g)].map((m) => m[0]);
    if (nums.length === 1 && compactThousands.length <= 70) {
      candidateStr = nums[0];
      unit = extractUnitFromText(compactThousands);
    }
  }

  if (!candidateStr) return null;
  const parsed = parseNumericValue(candidateStr);
  if (parsed === null || !Number.isFinite(parsed)) return null;
  // Avoid nonsensical huge or tiny precision artefacts
  if (Math.abs(parsed) > 1e9) return null;

  return {
    value: parsed,
    unit,
    allowNegative: parsed < 0 || /نسبي|سالب|درجة الحرارة/.test(stmt + exp),
    allowDecimal: !Number.isInteger(parsed) || candidateStr.includes('.'),
    allowFraction: candidateStr.includes('/'),
  };
}

interface ExtractedMathExpr {
  expression: string;
  requiredForm?: FieldEvaluationRule['required_form'];
}

function extractCleanMathExpression(step: RawStep): ExtractedMathExpr | null {
  const stmt = step.statementAr || '';
  const exp = step.expectedAnswerAr || '';
  const verb = (step.actionVerbAr || '').trim();

  if (isMultiPartPrompt(stmt, exp)) return null;
  if (!/انشر|حلّل|بسّط|احسب|أوجد|عيّن|اكتب|حلّ/.test(verb)) return null;
  if (/\\infty|∞|مستحيل|ليس لها|لا توجد|زوجية|فردية|متوازي|قائم|مبرهنة|قيمة متوسطة|تراجع/.test(exp)) {
    return null;
  }

  const plain = latexToMathPlain(exp);
  // Look for a single inequality like `x >= -3` or `x <= 5`
  const ineqMatch = plain.match(/\b([a-z]\s*(?:<=|>=|<|>)\s*[-+0-9a-z*/().^ ]{1,24})/i);
  if (ineqMatch && /متراجح/.test(stmt + (step.titleAr || ''))) {
    const candidate = ineqMatch[1].trim().replace(/[.,;؛]+$/, '');
    const parsed = buildMathEditorValue(candidate);
    if (!parsed.parse_error && parsed.ast) {
      return { expression: candidate };
    }
  }

  // Look for algebraic expression after the last `=` sign
  const parts = plain.split('=');
  if (parts.length < 2) return null;
  const lastRhs = parts[parts.length - 1]
    .split(/[؛.;،\n]/)[0]
    .replace(/\(.*?\)\s*$/, (m) => (/[a-z0-9]/.test(m) && !/[أ-ي]/.test(m) ? m : ''))
    .replace(/[أ-ي].*$/, '')
    .trim();

  if (!lastRhs || lastRhs.length < 2 || lastRhs.length > 55) return null;
  // Must contain algebraic structure (variable, radical, power, or fraction) — pure scalars belong to Numeric Input
  if (!/[a-z]|sqrt|\^|\//i.test(lastRhs)) return null;
  // Skip pure variable names or units
  if (/^(cm|mm|m|kg|da|min|l)$/i.test(lastRhs)) return null;

  const parsed = buildMathEditorValue(lastRhs);
  if (parsed.parse_error || !parsed.ast) return null;

  // Reject expressions with > 2 unknown variables (usually geometry point names like AB/AC)
  if (parsed.variables_used.length > 2) return null;
  // Reject uppercase-only variables that look like geometric labels unless it's clearly algebra
  if (parsed.variables_used.some((v) => v.length > 1 && v !== 'pi')) return null;
  // Guarantee the equivalence engine can evaluate this expression cleanly
  if (!areMathExpressionsEquivalent(parsed.ast, lastRhs).equivalent) return null;

  let requiredForm: FieldEvaluationRule['required_form'];
  if (/حلّل/.test(verb) && checkRequiredMathForm(parsed.ast, 'factored_product').ok) {
    requiredForm = 'factored_product';
  } else if (
    /بسّط/.test(verb) &&
    lastRhs.includes('sqrt') &&
    checkRequiredMathForm(parsed.ast, 'a_sqrt_b').ok
  ) {
    requiredForm = 'a_sqrt_b';
  }

  return { expression: lastRhs, requiredForm };
}

interface ExtractedChoice {
  labelAr: string;
  choices: Array<{ id: string; label_ar: string; isCorrect: boolean }>;
}

function extractChoiceDecision(step: RawStep): ExtractedChoice | null {
  const stmt = step.statementAr || '';
  const exp = step.expectedAnswerAr || '';
  if (isMultiPartPrompt(stmt, exp)) return null;

  // Case 1: Parity of a function (زوجية / فردية / لا زوجية ولا فردية)
  if (/زوجية.*فردية/.test(stmt)) {
    const isNeither = /لا زوجية ولا فردية|ليست زوجية ولا فردية/.test(exp);
    const isEven = !isNeither && /الدالة.*زوجية|زوجية/.test(exp);
    const isOdd = !isNeither && !isEven && /فردية/.test(exp);
    if (isNeither || isEven || isOdd) {
      return {
        labelAr: 'حدّد شفعية الدالة',
        choices: [
          { id: 'even', label_ar: 'الدالة زوجية', isCorrect: isEven },
          { id: 'odd', label_ar: 'الدالة فردية', isCorrect: isOdd },
          { id: 'neither', label_ar: 'لا زوجية ولا فردية', isCorrect: isNeither },
        ],
      };
    }
  }

  // Case 2: Clear Yes / No question (`هل ...؟`)
  if (/(?:^|\s)هل\s/.test(stmt) && !/أم\s/.test(stmt)) {
    const expTrim = exp.trim();
    const isYes = /^(?:نعم|صحيح|متوازي|قائم|متقايس|يقبل|تقبل|نعم،)/.test(expTrim);
    const isNo = /^(?:لا\b|لا،|غير\s|ليس|ليست|خطأ)/.test(expTrim);
    if (isYes || isNo) {
      return {
        labelAr: 'ما القرار الرياضي الصحيح؟',
        choices: [
          { id: 'yes', label_ar: 'نعم، الخاصية أو العلاقة محققة', isCorrect: isYes },
          { id: 'no', label_ar: 'لا، الخاصية أو العلاقة غير محققة', isCorrect: isNo },
        ],
      };
    }
  }

  // Case 3: Comparison question (`قارن` with a single `<`, `>`, or `=` relation in expected answer)
  if (/قارن/.test((step.actionVerbAr || '') + ' ' + stmt) && !exp.includes('|')) {
    const plainExp = latexToMathPlain(exp);
    const hasLt = /(?<![<=])<(?!=)/.test(plainExp);
    const hasGt = /(?<![>=])>(?!=)/.test(plainExp);
    const hasEqOnly = !hasLt && !hasGt && /=/.test(plainExp);
    if ((hasLt && !hasGt) || (hasGt && !hasLt) || hasEqOnly) {
      return {
        labelAr: 'اختر رمز المقارنة المناسب',
        choices: [
          { id: 'lt', label_ar: 'العدد الأول أصغر من الثاني (<)', isCorrect: hasLt && !hasGt },
          { id: 'eq', label_ar: 'العددان متساويان (=)', isCorrect: hasEqOnly },
          { id: 'gt', label_ar: 'العدد الأول أكبر من الثاني (>)', isCorrect: hasGt && !hasLt },
        ],
      };
    }
  }

  return null;
}

interface ExtractedNumericTable {
  rows: Array<{ row_id: string; label_ar: string; expectedValue: number }>;
  hasDecimals: boolean;
}

function extractMultiNumericTable(step: RawStep): ExtractedNumericTable | null {
  const exp = step.expectedAnswerAr || '';
  const verb = (step.actionVerbAr || '').trim();
  if (!exp.includes('|')) return null;
  if (/برهن|أثبت|بيّن|علّل|ناقش|ادرس|رتّب|ارسم|أنشئ/.test(verb)) return null;

  const segments = exp
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean);
  if (segments.length < 2 || segments.length > 6) return null;

  const rows: Array<{ row_id: string; label_ar: string; expectedValue: number }> = [];
  let hasDecimals = false;

  for (let i = 0; i < segments.length; i++) {
    const segPlain = latexToMathPlain(segments[i]).replace(/(\d)\s+(\d{3})(?!\d)/g, '$1$2');
    // Match either `K = -56` or plain `22241` (no long Arabic prose)
    const eqMatch = segPlain.match(/^([A-Za-z0-9_()^*/+-]{1,18})\s*=\s*(-?\d+(?:\.\d+)?(?:\s*\/\s*\d+)?)(?:\s*(?:cm²|cm|m|DA|°|%))?$/);
    const numOnlyMatch = segPlain.match(/^(-?\d+(?:\.\d+)?(?:\s*\/\s*\d+)?)(?:\s*(?:cm²|cm|m|DA|°|%))?$/);

    let label = `العملية ${i + 1}`;
    let numStr: string | null = null;
    if (eqMatch) {
      label = eqMatch[1].trim();
      numStr = eqMatch[2];
    } else if (numOnlyMatch) {
      numStr = numOnlyMatch[1];
    } else {
      return null;
    }

    const parsed = parseNumericValue(numStr);
    if (parsed === null || !Number.isFinite(parsed)) return null;
    if (!Number.isInteger(parsed)) hasDecimals = true;
    rows.push({
      row_id: `r${i + 1}`,
      label_ar: label,
      expectedValue: parsed,
    });
  }

  return rows.length >= 2 ? { rows, hasDecimals } : null;
}

const ARABIC_STOPWORDS = new Set([
  'في', 'من', 'على', 'إلى', 'الى', 'عن', 'مع', 'أن', 'ان', 'إن', 'هي', 'هو', 'هذا', 'هذه', 'التي', 'الذي',
  'التي', 'كان', 'كانت', 'يكون', 'تكون', 'لأن', 'لان', 'أي', 'اي', 'إذن', 'اذن', 'ومنه', 'فإن', 'فان', 'بما',
  'كل', 'عند', 'بين', 'بعد', 'قبل', 'حتى', 'حيث', 'أو', 'او', 'ثم', 'لدينا', 'نجد', 'نحسب', 'نعتبر', 'تقبل',
  'المعادلة', 'الدالة', 'العدد', 'العددين', 'المطلوب', 'المعطيات', 'النتيجة', 'الشكل', 'المراحل', 'حسب',
]);

function extractKeyMathTokens(clause: string): string[] {
  const plain = latexToMathPlain(clause);
  const tokens: string[] = [];

  // 1. Pull equations / expressions like `f'(x) = 3x^2 + 3` or `1078 = 322*3+112`
  const eqParts = plain.match(/[A-Za-z0-9_()^*/+-]+\s*(?:=|<=|>=|<|>)\s*[A-Za-z0-9_()^*/+-]+/g) || [];
  for (const eq of eqParts) {
    const clean = eq.trim();
    if (clean.length >= 3 && clean.length <= 36) {
      tokens.push(clean);
    }
  }

  // 2. Pull salient numeric literals (prefer non-trivial numbers)
  const nums = plain.match(/-?\d+(?:\.\d+)?/g) || [];
  for (const n of nums) {
    if (!tokens.includes(n)) tokens.push(n);
  }

  return tokens.slice(0, 4);
}

function extractArabicKeywords(text: string): string[] {
  const clean = stripLatexFormattingForArabic(text);
  const words = clean
    .replace(/[^\u0600-\u06FF0-9a-zA-Z\s]/g, ' ')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 3 && !ARABIC_STOPWORDS.has(w));

  const unique: string[] = [];
  for (const w of words) {
    if (!unique.includes(w)) unique.push(w);
  }
  return unique;
}

function buildStepCriteriaFromExpected(step: RawStep, maxCriteria = 3): StepCriterionSpec[] {
  const source = step.expectedAnswerAr || step.triggerClueAr || step.titleAr || '';
  const rawClauses = source
    .split(/[؛|\n]+|(?:\.\s+)/)
    .map((c) => c.trim())
    .filter((c) => c.length >= 2);

  const clauses = rawClauses.length > 0 ? rawClauses.slice(0, maxCriteria) : [source.trim()];
  const criteria: StepCriterionSpec[] = [];
  const weightPer = round2(1 / clauses.length);

  clauses.forEach((clause, idx) => {
    const mathTokens = extractKeyMathTokens(clause);
    const arWords = extractArabicKeywords(clause).slice(0, 4);

    // Filter accepted_expressions strictly to expressions that parse OR compact non-empty math strings
    const acceptedExprs: string[] = [];
    for (const tok of mathTokens) {
      if (tok.includes('=') || tok.includes('<') || tok.includes('>') || /[*/^]/.test(tok)) {
        acceptedExprs.push(tok);
      }
    }

    const keywordsAny = [...new Set([...mathTokens, ...arWords])].filter(Boolean).slice(0, 5);
    if (keywordsAny.length === 0) {
      const fallback = stripLatexFormattingForArabic(clause).slice(0, 24) || 'الحل';
      keywordsAny.push(fallback);
    }

    const shortLabel = stripLatexFormattingForArabic(clause).slice(0, 72);
    criteria.push({
      criterion_id: `step_${idx + 1}`,
      label_ar: shortLabel || `المرحلة ${idx + 1}`,
      weight: weightPer,
      accepted_expressions: acceptedExprs.length > 0 ? acceptedExprs.slice(0, 3) : undefined,
      required_keywords_any: keywordsAny,
      is_conceptual_anchor: idx === 0,
    });
  });

  return criteria;
}

function buildReasoningElementsFromExpected(step: RawStep): ReasoningElementSpec[] {
  const combined = [step.expectedAnswerAr, step.triggerClueAr, step.acceptedAlternativesAr]
    .filter(Boolean)
    .join(' ؛ ');

  const clauses = combined
    .split(/[؛|\n]+/)
    .map((c) => c.trim())
    .filter((c) => c.length >= 3);

  const elements: ReasoningElementSpec[] = [];
  const usedKeywords = new Set<string>();

  for (let i = 0; i < clauses.length && elements.length < 2; i++) {
    const clause = clauses[i];
    const arWords = extractArabicKeywords(clause).filter((w) => !usedKeywords.has(w));
    const mathToks = extractKeyMathTokens(clause).filter((w) => !usedKeywords.has(w));
    const kws = [...arWords.slice(0, 4), ...mathToks.slice(0, 2)].filter(Boolean);
    if (kws.length === 0) continue;
    kws.forEach((k) => usedKeywords.add(k));
    elements.push({
      element_id: `reason_${elements.length + 1}`,
      label_ar: stripLatexFormattingForArabic(clause).slice(0, 72) || `عنصر التعليل ${elements.length + 1}`,
      weight: 0.5,
      keywords_any: kws.slice(0, 5),
    });
  }

  if (elements.length === 0) {
    const fallbackKws = extractArabicKeywords(combined).slice(0, 4);
    if (fallbackKws.length === 0) {
      const nums = extractKeyMathTokens(combined).slice(0, 3);
      fallbackKws.push(...(nums.length > 0 ? nums : ['النتيجة', 'الحل']));
    }
    elements.push({
      element_id: 'reason_1',
      label_ar: 'صياغة النتيجة أو التعليل الرياضي',
      weight: 1,
      keywords_any: fallbackKws,
    });
  } else if (elements.length === 1) {
    elements[0].weight = 1;
  }

  return elements;
}

function buildDiagnosticRules(
  step: RawStep,
  skillRecord: QedSkillRegistry['skills'][number],
  miscById: Map<string, RawMisconception>,
  fields: ResponseContractField[],
  fieldRules: FieldEvaluationRule[]
): DiagnosticTriggerRule[] {
  const docIds = skillRecord.source_evidence.documented_misconception_ids;
  if (!docIds || docIds.length === 0) return [];

  const primaryMiscId = docIds[0];
  const miscObj = miscById.get(primaryMiscId);
  const labelAr =
    (miscObj?.titleAr || miscObj?.errorPatternAr || step.commonTrapAr || 'تصور خاطئ موثق في هذه المهارة')
      .trim()
      .slice(0, 120);
  const descAr =
    (miscObj?.errorPatternAr || step.commonTrapAr || labelAr).trim().slice(0, 200);
  const hintAr =
    (miscObj?.remediationHintAr || step.triggerClueAr || 'راجع القاعدة الأساسية وطبّقها خطوة بخطوة.')
      .trim()
      .slice(0, 200);

  const rules: DiagnosticTriggerRule[] = [];

  // Prefer attaching to a wrong choice distractor if choice_input exists
  const choiceField = fields.find((f) => f.component === 'choice_input');
  const choiceRule = fieldRules.find((r) => r.field_id === choiceField?.field_id);
  if (choiceField && choiceRule?.correct_choice_id && choiceField.response_schema.choices) {
    const wrongChoice = choiceField.response_schema.choices.find(
      (c) => c.id !== choiceRule.correct_choice_id
    );
    if (wrongChoice) {
      wrongChoice.misconception_id = primaryMiscId;
      rules.push({
        rule_id: `M-${step.stepId}-CHOICE`,
        misconception_id: primaryMiscId,
        skill_id: step.skillId,
        label_ar: labelAr,
        description_ar: descAr,
        remediation_hint_ar: hintAr,
        trigger: {
          field_id: choiceField.field_id,
          kind: 'choice_equals',
          value: wrongChoice.id,
        },
      });
      return rules;
    }
  }

  // Next, attach to primary conceptual anchor step criterion if step_editor exists
  const stepRule = fieldRules.find((r) => r.rule_type === 'step_rubric' && r.step_criteria?.length);
  if (stepRule && stepRule.step_criteria?.[0]) {
    rules.push({
      rule_id: `M-${step.stepId}-STEP`,
      misconception_id: primaryMiscId,
      skill_id: step.skillId,
      label_ar: labelAr,
      description_ar: descAr,
      remediation_hint_ar: hintAr,
      trigger: {
        field_id: stepRule.field_id,
        kind: 'missing_step_criterion',
        value: stepRule.step_criteria[0].criterion_id,
      },
    });
    return rules;
  }

  // Next, attach to reasoning element if text_reasoning exists
  const reasonRule = fieldRules.find(
    (r) => r.rule_type === 'reasoning_rubric' && r.reasoning_elements?.length
  );
  if (reasonRule && reasonRule.reasoning_elements?.[0]) {
    rules.push({
      rule_id: `M-${step.stepId}-REASON`,
      misconception_id: primaryMiscId,
      skill_id: step.skillId,
      label_ar: labelAr,
      description_ar: descAr,
      remediation_hint_ar: hintAr,
      trigger: {
        field_id: reasonRule.field_id,
        kind: 'missing_reasoning_element',
        value: reasonRule.reasoning_elements[0].element_id,
      },
    });
    return rules;
  }

  return rules;
}

function compileContractForStep(
  step: RawStep,
  skill: RawSkill,
  skillRegEntry: QedSkillRegistry['skills'][number],
  miscById: Map<string, RawMisconception>,
  questionId: string
): QuestionResponseContract {
  const family = classifyFamily(skill, step);
  const totalPoints =
    typeof step.points === 'number' && Number.isFinite(step.points) && step.points > 0
      ? round2(step.points)
      : 2;
  const actionVerb = (step.actionVerbAr || 'أجب').trim();
  const titleAr = (step.titleAr || skill.skillNameAr).trim();
  const earlyPrimary = isEarlyPrimaryTrack(step.track);

  const choiceDecision = extractChoiceDecision(step);
  const numericTable = !choiceDecision ? extractMultiNumericTable(step) : null;
  const cleanMath = !choiceDecision && !numericTable ? extractCleanMathExpression(step) : null;
  const cleanNumeric = !choiceDecision && !numericTable && !cleanMath ? extractCleanSingleNumeric(step) : null;

  let layout: QuestionResponseContract['response_contract']['layout'] = 'proof_structured';
  let fields: ResponseContractField[] = [];
  let fieldRules: FieldEvaluationRule[] = [];
  let arithmeticSlip: QuestionResponseContract['evaluation_rules']['arithmetic_slip_detection'];

  if (numericTable) {
    // Archetype F: Multi-Operation / Multi-Value Numeric Table (table_editor with partial credit per cell)
    const expectedCells: Record<string, Record<string, number>> = {};
    for (const r of numericTable.rows) {
      expectedCells[r.row_id] = { val: r.expectedValue };
    }
    layout = 'table_then_final';
    fields = [
      {
        field_id: 'results_table',
        label_ar: 'أكمل جدول النتائج العددية',
        helper_ar: 'أدخل نتيجة كل عملية في الخانة المقابلة لها (تُمنح نقاط جزئية لكل إجابة صحيحة).',
        component: 'table_editor',
        required: true,
        field_role: 'final_answer',
        response_schema: {
          schema_kind: 'structured_table_grid',
          table_columns: [
            { key: 'item', header_ar: 'العملية / العبارة', editable: false, value_type: 'label' },
            { key: 'val', header_ar: 'النتيجة', editable: true, value_type: 'number' },
          ],
          table_initial_rows: numericTable.rows.map((r) => ({
            row_id: r.row_id,
            cells: { item: r.label_ar, val: '' },
          })),
        },
      },
    ];
    fieldRules = [
      {
        field_id: 'results_table',
        rule_type: 'table_cell_equivalence',
        max_points: totalPoints,
        expected_table_cells: expectedCells,
        table_tolerance: numericTable.hasDecimals ? 0.02 : 1e-5,
      },
    ];
  } else if (choiceDecision) {
    // Archetype D: Choice + Justification
    const pChoice = round2(totalPoints * 0.45);
    const pReason = round2(totalPoints - pChoice);
    const correctChoice = choiceDecision.choices.find((c) => c.isCorrect) ?? choiceDecision.choices[0];
    const reasonElements = buildReasoningElementsFromExpected(step);

    layout = 'proof_structured';
    fields = [
      {
        field_id: 'decision_choice',
        label_ar: choiceDecision.labelAr,
        component: 'choice_input',
        required: true,
        field_role: 'final_answer',
        response_schema: {
          schema_kind: 'choice_selection',
          allow_dont_know: true,
          record_confidence: true,
          choices: choiceDecision.choices.map((c) => ({
            id: c.id,
            label_ar: c.label_ar,
          })),
        },
      },
      {
        field_id: 'justification_text',
        label_ar: 'علّل إجابتك باختصار',
        helper_ar: 'اذكر الشرط أو الحساب الذي استندت إليه في اختيارك.',
        component: 'text_reasoning',
        required: true,
        field_role: 'justification',
        response_schema: {
          schema_kind: 'structured_text_reasoning',
          min_words: earlyPrimary ? 1 : 2,
          placeholder_ar: 'اكتب التعليل الرياضي هنا...',
        },
      },
    ];
    fieldRules = [
      {
        field_id: 'decision_choice',
        rule_type: 'choice_match',
        max_points: pChoice,
        correct_choice_id: correctChoice.id,
      },
      {
        field_id: 'justification_text',
        rule_type: 'reasoning_rubric',
        max_points: pReason,
        reasoning_elements: reasonElements,
      },
    ];
  } else if (cleanMath) {
    // Archetype C: Multi-step algebraic/symbolic or standalone Math Editor
    const needsSteps = !earlyPrimary && (step.expectedAnswerAr.length > 48 || /خطوات|مراحل|برهن|بيّن/.test(step.statementAr));
    if (needsSteps) {
      const pSteps = round2(totalPoints * 0.45);
      const pMath = round2(totalPoints - pSteps);
      const criteria = buildStepCriteriaFromExpected(step, 2);
      layout = 'steps_then_final';
      fields = [
        {
          field_id: 'solution_steps',
          label_ar: 'مراحل التبسيط أو الحل',
          helper_ar: 'اكتب الخطوات الأساسية التي تقود إلى العبارة النهائية.',
          component: 'step_editor',
          required: true,
          field_role: 'setup_steps',
          response_schema: {
            schema_kind: 'ordered_solution_steps',
            min_steps: 1,
            max_steps: 6,
            step_prompts_ar: [
              'كتابة العلاقة أو تطبيق القاعدة المناسبة',
              'التبسيط وتجميع الحدود المتشابهة',
              'الوصول إلى العبارة المطلوبة',
            ].slice(0, Math.max(1, criteria.length)),
          },
        },
        {
          field_id: 'math_result',
          label_ar: 'العبارة الرياضية النهائية',
          helper_ar: 'يُقبل أي تعبير مكافئ رياضياً في الشكل المطلوب.',
          component: 'math_editor',
          required: true,
          field_role: 'final_answer',
          response_schema: {
            schema_kind: 'structured_math_expression',
            placeholder_ar: 'اكتب العبارة الرياضية هنا...',
          },
        },
      ];
      fieldRules = [
        {
          field_id: 'solution_steps',
          rule_type: 'step_rubric',
          max_points: pSteps,
          step_criteria: criteria,
        },
        {
          field_id: 'math_result',
          rule_type: 'algebraic_equivalence',
          max_points: pMath,
          expected_expression: cleanMath.expression,
          required_form: cleanMath.requiredForm,
        },
      ];
      arithmeticSlip = {
        setup_field_id: 'solution_steps',
        final_field_id: 'math_result',
        min_setup_ratio: 0.6,
      };
    } else {
      layout = 'single_column';
      fields = [
        {
          field_id: 'math_result',
          label_ar: 'اكتب العبارة الرياضية المطلوبة',
          helper_ar: 'يُقبل أي تعبير مكافئ رياضياً في الشكل المطلوب.',
          component: 'math_editor',
          required: true,
          field_role: 'final_answer',
          response_schema: {
            schema_kind: 'structured_math_expression',
            placeholder_ar: 'اكتب العبارة الرياضية هنا...',
          },
        },
      ];
      fieldRules = [
        {
          field_id: 'math_result',
          rule_type: 'algebraic_equivalence',
          max_points: totalPoints,
          expected_expression: cleanMath.expression,
          required_form: cleanMath.requiredForm,
        },
      ];
    }
  } else if (cleanNumeric) {
    if (earlyPrimary) {
      // Archetype A: Early Primary single Numeric Input
      layout = 'single_column';
      fields = [
        {
          field_id: 'final_numeric',
          label_ar: 'أدخل النتيجة العددية',
          component: 'numeric_input',
          required: true,
          field_role: 'final_answer',
          response_schema: {
            schema_kind: 'numeric_value',
            allow_negative: cleanNumeric.allowNegative,
            allow_decimal: cleanNumeric.allowDecimal,
            allow_fraction: cleanNumeric.allowFraction,
            require_unit: false,
            expected_unit: cleanNumeric.unit,
            placeholder_ar: cleanNumeric.unit ? `النتيجة (${cleanNumeric.unit})` : 'أدخل العدد هنا',
          },
        },
      ];
      fieldRules = [
        {
          field_id: 'final_numeric',
          rule_type: 'numeric_equivalence',
          max_points: totalPoints,
          expected_numeric: cleanNumeric.value,
          tolerance: cleanNumeric.allowDecimal || cleanNumeric.allowFraction ? 0.02 : 0,
        },
      ];
    } else {
      // Archetype B: Multi-Step Calculation (Step Editor + Numeric Input + arithmetic slip separation)
      const pSteps = round2(totalPoints * 0.55);
      const pNum = round2(totalPoints - pSteps);
      const criteria = buildStepCriteriaFromExpected(step, 2);

      layout = 'steps_then_final';
      fields = [
        {
          field_id: 'solution_steps',
          label_ar: 'خطوات الحساب أو العلاقة المستعملة',
          helper_ar: 'اكتب العلاقة أو العمليات الوسيطية قبل النتيجة النهائية (تُمنح نقاط جزئية على الطريقة الصحيحة).',
          component: 'step_editor',
          required: true,
          field_role: 'setup_steps',
          response_schema: {
            schema_kind: 'ordered_solution_steps',
            min_steps: 1,
            max_steps: 6,
            step_prompts_ar: [
              'كتابة العلاقة أو العملية المستعملة',
              'التعويض وإجراء الحسابات الوسيطية',
              'التحقق من النتيجة قبل كتابتها',
            ].slice(0, Math.max(1, criteria.length)),
          },
        },
        {
          field_id: 'final_numeric',
          label_ar: cleanNumeric.unit
            ? `النتيجة النهائية (${cleanNumeric.unit})`
            : 'النتيجة النهائية',
          component: 'numeric_input',
          required: true,
          field_role: 'final_answer',
          response_schema: {
            schema_kind: 'numeric_value',
            allow_negative: cleanNumeric.allowNegative,
            allow_decimal: cleanNumeric.allowDecimal,
            allow_fraction: cleanNumeric.allowFraction,
            require_unit: false,
            expected_unit: cleanNumeric.unit,
            placeholder_ar: 'أدخل القيمة النهائية',
          },
        },
      ];
      fieldRules = [
        {
          field_id: 'solution_steps',
          rule_type: 'step_rubric',
          max_points: pSteps,
          step_criteria: criteria,
        },
        {
          field_id: 'final_numeric',
          rule_type: 'numeric_equivalence',
          max_points: pNum,
          expected_numeric: cleanNumeric.value,
          tolerance: cleanNumeric.allowDecimal || cleanNumeric.allowFraction ? 0.02 : 0,
        },
      ];
      arithmeticSlip = {
        setup_field_id: 'solution_steps',
        final_field_id: 'final_numeric',
        min_setup_ratio: 0.6,
      };
    }
  } else {
    // Archetype E: Proof / Multi-Part Problem / Analytical Study (Step Editor + Text Reasoning)
    const pSteps = round2(totalPoints * 0.65);
    const pReason = round2(totalPoints - pSteps);
    const criteria = buildStepCriteriaFromExpected(step, earlyPrimary ? 2 : 3);
    const reasonElements = buildReasoningElementsFromExpected(step);

    layout = 'proof_structured';
    fields = [
      {
        field_id: 'solution_steps',
        label_ar: earlyPrimary ? 'مراحل الإجابة' : 'مراحل الحل أو الحساب',
        helper_ar: 'نظّم إجابتك في خطوات واضحة (يمكنك إدخال كل جزء أو حساب في سطر مستقل).',
        component: 'step_editor',
        required: true,
        field_role: 'setup_steps',
        response_schema: {
          schema_kind: 'ordered_solution_steps',
          min_steps: 1,
          max_steps: 6,
          step_prompts_ar: [
            'تحديد المعطيات أو المرحلة الأولى من الحل',
            'تطبيق الخاصية أو إجراء الحسابات الوسيطية',
            'الخطوة الحاسمة نحو الاستنتاج',
          ].slice(0, Math.max(1, criteria.length)),
        },
      },
      {
        field_id: 'conclusion_reasoning',
        label_ar: earlyPrimary ? 'الخلاصة النهائية' : 'الاستنتاج والتعليل الرياضي',
        helper_ar: 'صُغ الخلاصة النهائية أو المبرهنة/الشرط المستعمل باختصار.',
        component: 'text_reasoning',
        required: true,
        field_role: 'justification',
        response_schema: {
          schema_kind: 'structured_text_reasoning',
          min_words: earlyPrimary ? 1 : 2,
          placeholder_ar: 'اكتب الاستنتاج أو التعليل هنا...',
        },
      },
    ];
    fieldRules = [
      {
        field_id: 'solution_steps',
        rule_type: 'step_rubric',
        max_points: pSteps,
        step_criteria: criteria,
      },
      {
        field_id: 'conclusion_reasoning',
        rule_type: 'reasoning_rubric',
        max_points: pReason,
        reasoning_elements: reasonElements,
      },
    ];
  }

  const diagnosticRules = buildDiagnosticRules(step, skillRegEntry, miscById, fields, fieldRules);

  return {
    question_id: questionId,
    source_step_id: step.stepId,
    source_track: step.track,
    family,
    action_verb_ar: actionVerb,
    title_ar: titleAr,
    statement_ar: step.statementAr,
    model_solution_ar: step.expectedAnswerAr,
    measures: [
      {
        skill_id: step.skillId,
        role: 'primary',
        weight: 1,
        note_ar: skill.skillNameAr,
      },
    ],
    response_contract: {
      contract_version: '1.0',
      layout,
      fields,
    },
    evaluation_rules: {
      total_points: totalPoints,
      partial_credit_enabled: fields.length > 1 || fieldRules.some((r) => r.rule_type === 'step_rubric' || r.rule_type === 'reasoning_rubric' || r.rule_type === 'algebraic_equivalence'),
      arithmetic_slip_detection: arithmeticSlip,
      field_rules: fieldRules,
    },
    diagnostic_rules: {
      min_fields_for_sufficient_evidence: fields.length,
      documented_misconceptions: diagnosticRules,
    },
  };
}

function buildReferenceSubmissionForContract(
  q: QuestionResponseContract
): Record<string, FieldResponseValue> {
  const fields: Record<string, FieldResponseValue> = {};
  const ruleByField = new Map(q.evaluation_rules.field_rules.map((r) => [r.field_id, r]));

  for (const f of q.response_contract.fields) {
    const rule = ruleByField.get(f.field_id);
    if (!rule) continue;

    switch (f.response_schema.schema_kind) {
      case 'numeric_value': {
        const val = rule.expected_numeric ?? 0;
        fields[f.field_id] = {
          kind: 'numeric_value',
          raw_text: String(val),
          parsed_number: val,
          unit: f.response_schema.require_unit ? f.response_schema.expected_unit ?? 'cm' : f.response_schema.expected_unit,
          dont_know: false,
        };
        break;
      }
      case 'choice_selection': {
        fields[f.field_id] = {
          kind: 'choice_selection',
          selected_choice_id: rule.correct_choice_id ?? f.response_schema.choices?.[0]?.id ?? null,
          dont_know: false,
          confidence: 'sure',
        };
        break;
      }
      case 'structured_math_expression': {
        fields[f.field_id] = buildMathEditorValue(rule.expected_expression ?? '0');
        break;
      }
      case 'ordered_solution_steps': {
        const criteria = rule.step_criteria ?? [];
        const minSteps = f.response_schema.min_steps ?? 1;
        const steps = criteria.map((c, idx) => ({
          step_id: `ref_${idx + 1}`,
          order: idx + 1,
          expression_raw: c.accepted_expressions?.[0] ?? c.required_keywords_any?.[0] ?? c.label_ar,
          canonical_expr: '',
          justification_ar: (c.required_keywords_any ?? [c.label_ar]).join(' '),
        }));
        while (steps.length < minSteps) {
          steps.push({
            step_id: `ref_pad_${steps.length + 1}`,
            order: steps.length + 1,
            expression_raw: steps[0]?.expression_raw ?? '1 = 1',
            canonical_expr: '',
            justification_ar: 'تحقق',
          });
        }
        fields[f.field_id] = { kind: 'ordered_solution_steps', steps };
        break;
      }
      case 'structured_table_grid': {
        const cells: Record<string, Record<string, string>> = {};
        for (const [rId, cols] of Object.entries(rule.expected_table_cells ?? {})) {
          cells[rId] = {};
          for (const [cKey, exp] of Object.entries(cols)) {
            cells[rId][cKey] = String(exp);
          }
        }
        fields[f.field_id] = { kind: 'structured_table_grid', cells };
        break;
      }
      case 'structured_text_reasoning': {
        const parts = (rule.reasoning_elements ?? []).map((el) => el.keywords_any[0] ?? el.label_ar);
        const minW = f.response_schema.min_words ?? 2;
        while (parts.join(' ').trim().split(/\s+/).length < minW) {
          parts.push('بالتعليل الرياضي');
        }
        const textAr = parts.join(' و ');
        fields[f.field_id] = {
          kind: 'structured_text_reasoning',
          text_ar: textAr,
          word_count: textAr.trim().split(/\s+/).length,
        };
        break;
      }
    }
  }
  return fields;
}

function main(): void {
  const runner = JSON.parse(fs.readFileSync(RUNNER_PATH, 'utf8')) as RawDiagnosticRunner;
  const skillRegistry = JSON.parse(fs.readFileSync(SKILL_REG_PATH, 'utf8')) as QedSkillRegistry;
  const compRegistry = JSON.parse(fs.readFileSync(COMP_REG_PATH, 'utf8')) as QedComponentRegistry;
  const goldCatalog = JSON.parse(fs.readFileSync(GOLD_PATH, 'utf8')) as QedResponseContractsCatalog;

  const skillById = new Map(runner.diagnosticMaster.map((s) => [s.skillId, s]));
  const skillRegById = new Map(skillRegistry.skills.map((s) => [s.skill_id, s]));
  const miscById = new Map(runner.misconceptionsBank.map((m) => [m.misconceptionId, m]));

  // Start with the 12 hand-crafted Gold Pilot Contracts verbatim
  const goldByStepId = new Map<string, QuestionResponseContract>(
    goldCatalog.questions.map((q) => [q.source_step_id, q])
  );
  const questions: QuestionResponseContract[] = [...goldCatalog.questions];
  const usedQuestionIds = new Set(questions.map((q) => q.question_id));
  const trackCounter = new Map<string, number>();

  // Compile every remaining published step across ALL tracks (1AP–3AS)
  const publishedSteps = runner.realExamDiagnosticBank.filter((st) => {
    const sk = skillById.get(st.skillId);
    return sk && isPublished(st.qaGate) && isPublished(sk.qaGate);
  });

  for (const st of publishedSteps) {
    if (goldByStepId.has(st.stepId)) continue;
    const sk = skillById.get(st.skillId)!;
    const skReg = skillRegById.get(st.skillId);
    if (!skReg) {
      throw new Error(`Published step ${st.stepId} references skill ${st.skillId} missing from QED-SKILL-REGISTRY.json`);
    }

    const count = (trackCounter.get(st.track) ?? 0) + 1;
    trackCounter.set(st.track, count);
    let qid = `Q-${st.track}-${String(count).padStart(2, '0')}`;
    while (usedQuestionIds.has(qid)) {
      qid = `${qid}X`;
    }
    usedQuestionIds.add(qid);

    const compiled = compileContractForStep(st, sk, skReg, miscById, qid);
    questions.push(compiled);
  }

  // Compute summary counts
  const familyCounts: Record<QuestionFamily, number> = {
    arithmetic: 0,
    algebra: 0,
    geometry: 0,
    graphs_statistics: 0,
  };
  const trackCounts: Record<string, number> = {};
  const componentCounts: Record<string, number> = {};

  for (const q of questions) {
    familyCounts[q.family] += 1;
    trackCounts[q.source_track] = (trackCounts[q.source_track] ?? 0) + 1;
    for (const f of q.response_contract.fields) {
      componentCounts[f.component] = (componentCounts[f.component] ?? 0) + 1;
    }
  }

  const catalog: QedResponseContractsCatalog = {
    catalog_version: '2.0.0',
    generated_from: 'server/data/diagnostic_runner.json + QED-PILOT-GOLD-CONTRACTS.json',
    architectural_principle_ar:
      'المهارة لا تختار واجهة الإجابة مباشرة؛ كل سؤال يحدد عقد الإجابة الخاص به (response_contract) ويفصل بين المكون (component) ومخطط البيانات (response_schema) وقاعدة التقييم (evaluation_rule) عبر جميع المستويات النشطة من 1AP إلى 3AS.',
    total_questions: questions.length,
    family_counts: familyCounts,
    questions,
  };

  // Strict Self-Verification Pass across ALL compiled contracts!
  const schemaReport = validateResponseContractsCatalog(catalog, compRegistry);
  if (!schemaReport.valid) {
    console.error('Schema validation failed:', schemaReport.errors.slice(0, 20));
    process.exit(1);
  }

  const skillRefReport = validateSkillReferences(catalog, skillRegistry);
  if (!skillRefReport.valid) {
    console.error('Skill reference validation failed:', skillRefReport.errors.slice(0, 20));
    process.exit(1);
  }

  let refFailCount = 0;
  for (const q of catalog.questions) {
    const refSub = buildReferenceSubmissionForContract(q);
    const evalRes = evaluateQuestionSubmission(q, refSub);
    if (!evalRes.valid_submission || evalRes.overall_status !== 'correct') {
      refFailCount++;
      console.error(
        `Reference submission failed for ${q.question_id} (${q.source_step_id}):`,
        evalRes.overall_status,
        evalRes.earned_points,
        '/',
        evalRes.max_points,
        evalRes.validation_issues
      );
    }
  }
  if (refFailCount > 0) {
    console.error(`Aborted: ${refFailCount} contracts failed synthetic reference evaluation.`);
    process.exit(1);
  }

  fs.writeFileSync(OUT_PATH, `${JSON.stringify(catalog, null, 2)}\n`, 'utf8');
  console.log(`Compiled & self-verified ${catalog.total_questions} contracts across ${Object.keys(trackCounts).length} tracks!`);
  console.log('Family counts:', familyCounts);
  console.log('Component usage:', componentCounts);
  console.log('Tracks covered:', trackCounts);
}

main();

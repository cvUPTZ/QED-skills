// src/lib/examLineFormatter.ts
/**
 * Parses Algerian mathematics exam statements and model answers into
 * dedicated, cleanly typed lines (context, part, question, sub-question,
 * calculation item, or solution step) without ever breaking inside
 * parentheses/brackets such as PGCD(798 ; 285) or intervals ]-2 ; +∞[.
 */

export type ExamLineKind = 'context' | 'part' | 'question' | 'subquestion' | 'item';

export interface ExamStatementLine {
  kind: ExamLineKind;
  marker?: string;
  text: string;
}

export interface SolutionStepLine {
  stepNumber: number;
  marker?: string;
  text: string;
}

export interface SubQuestionPrompt {
  id: string;
  marker: string;
  text: string;
  items: string[];
  partHeading?: string;
}

export interface ParsedExerciseStructure {
  /** Shared setup / givens before the first sub-question */
  introLines: ExamStatementLine[];
  /** Individual answerable sub-questions in exact exam order */
  subQuestions: SubQuestionPrompt[];
  /** True when the exercise genuinely has 2+ distinct sub-questions */
  isMultiPart: boolean;
}

const PART_MARKERS =
  '(?:الجزء\\s*(?:الأول|الثاني|الثالث|الرابع|[0-9٠-٩]+)\\s*:|ج\\s*[1-4٠-٩]\\s*:|(?<![A-Za-z])(?:III|II|I)\\))';

const QUESTION_MARKERS =
  '(?:أولاً\\s*:|ثانياً\\s*:|ثالثاً\\s*:|رابعاً\\s*:|خامساً\\s*:|(?:[1-9]|1[0-5])\\s*\\))';

const SUBQUESTION_MARKERS = '(?:[أبجدهـ]\\s*\\)|(?<![A-Za-z])[a-e]\\s*\\))';

const SPLIT_TOKEN_RE = new RegExp(
  `(${PART_MARKERS}|${QUESTION_MARKERS}|${SUBQUESTION_MARKERS})`,
  'g'
);

const INTERVAL_ENDPOINT =
  '[+\\-−]?\\s*(?:∞|(?:ln|exp|√)?\\([^()]{1,16}\\)|[0-9٠-٩A-Za-zπeαβ√^]+(?:[.,/+\\-−][0-9٠-٩A-Za-zπeαβ√^]+)*)';

const FRENCH_INTERVAL_RE = new RegExp(
  `[\\[\\]]\\s*${INTERVAL_ENDPOINT}\\s*[;؛]\\s*${INTERVAL_ENDPOINT}\\s*[\\[\\]]`,
  'g'
);

const GEOMETRIC_RAY_RE = /\[[A-Za-z][A-Za-z0-9'′₀-₉]{0,2}\)|\([A-Za-z][A-Za-z0-9'′₀-₉]{0,2}\]/g;

/**
 * Masks French/Algerian open/half-open intervals (e.g. ]0;e[∪]e;+∞[, ]-1,7;-1,6[, [-2;5[)
 * and geometric rays (e.g. [CA), [Ox)) with same-length spaces so unmatched '[' or ')'
 * never corrupt bracket/parenthesis depth tracking across the rest of the exercise.
 */
function maskIntervalsAndRays(src: string): string {
  return src
    .replace(FRENCH_INTERVAL_RE, (m) => ' '.repeat(m.length))
    .replace(GEOMETRIC_RAY_RE, (m) => ' '.repeat(m.length));
}

/**
 * Splits a string by a regex ONLY when outside true grouping parentheses ()
 * and closed brackets [], without getting stuck on open intervals or rays.
 */
function splitOutsideBrackets(
  input: string,
  matcher: RegExp
): Array<{ marker: string; body: string }> {
  const matches: Array<{ index: number; marker: string; rawLength: number }> = [];
  const masked = maskIntervalsAndRays(input);
  let depthParen = 0;
  let depthBracket = 0;

  // Walk character positions to build a depth map so we never split inside (...) or [...]
  const atTopLevel = new Uint8Array(input.length + 1);
  for (let i = 0; i < masked.length; i++) {
    atTopLevel[i] = depthParen === 0 && depthBracket === 0 ? 1 : 0;
    const ch = masked[i];
    if (ch === '(') depthParen++;
    else if (ch === ')' && depthParen > 0) depthParen--;
    else if (ch === '[') depthBracket++;
    else if (ch === ']' && depthBracket > 0) depthBracket--;
  }
  atTopLevel[input.length] = 1;

  const re = new RegExp(matcher.source, 'g');
  let m: RegExpExecArray | null;
  while ((m = re.exec(input)) !== null) {
    const idx = m.index;
    if (!atTopLevel[idx]) continue;

    // Ensure a boundary before marker (start of string, whitespace, punctuation)
    const prev = idx > 0 ? input[idx - 1] : '';
    if (prev && !/[\s.:؛،—–\-\n]/.test(prev)) continue;

    // Avoid matching a closing paren that belongs to an algebraic expression like "(x+1)"
    const token = m[0];
    if (/^[a-e]\s*\)$/.test(token) && prev && !/[\s.:؛،\n]/.test(prev)) continue;

    matches.push({ index: idx, marker: token.trim(), rawLength: token.length });
  }

  if (matches.length === 0) {
    return [{ marker: '', body: input.trim() }];
  }

  const out: Array<{ marker: string; body: string }> = [];
  const prefix = input.slice(0, matches[0].index).trim();
  if (prefix) {
    out.push({ marker: '', body: prefix });
  }

  for (let i = 0; i < matches.length; i++) {
    const start = matches[i].index + matches[i].rawLength;
    const end = i + 1 < matches.length ? matches[i + 1].index : input.length;
    const body = input.slice(start, end).trim();
    out.push({ marker: matches[i].marker, body });
  }

  return out;
}

function classifyMarker(marker: string): ExamLineKind {
  if (!marker) return 'context';
  if (/^(?:الجزء|ج\s*[1-4٠-٩]\s*:|I+\))/.test(marker)) return 'part';
  if (/^(?:[أبجدهـ]|[a-e])\s*\)$/.test(marker)) return 'subquestion';
  return 'question';
}

/**
 * Trims surrounding whitespace and ONLY a single trailing sentence period,
 * strictly preserving fill-in-the-blank ellipses (`...`, `..`, `…`, `___`)
 * at both the start and end of an operation (e.g., `1,4935×100=...`, `...×0,001=4,2`).
 */
function trimItemEdgePunct(raw: string): string {
  let s = raw.trim().replace(/^و\s+/, '');
  // Strip ONLY a single standalone trailing period (never `..` or `...`)
  if (s.endsWith('.') && !s.endsWith('..')) {
    s = s.slice(0, -1).trim();
  }
  return s;
}

/**
 * Splits semicolon-separated (or comma-separated math-operation) lists after a colon
 * onto dedicated item lines, e.g.:
 * - "املأ الفراغ: 1,4935×100=... ؛ 1386÷0,1=... ؛ ...×0,001=4,2 ؛ 25,1÷...=0,251."
 * - "أتمم للعشرة الموالية: 23+..=30، 52+..=60، 74+..=80، 49+..=50."
 * Never splits separators inside parentheses like PGCD(798 ; 285) or intervals ]-2 ; 5[.
 */
function splitArabicSemicolonList(
  text: string,
  kind: ExamLineKind
): { lead: string; items: string[] } | null {
  const colonIdx = text.indexOf(':');
  if (colonIdx < 2 || colonIdx > text.length - 5) return null;

  const lead = text.slice(0, colonIdx + 1).trim();
  const rest = text.slice(colonIdx + 1).trim();

  // Never split geometric/problem context givens (e.g. "محطتان للغاز لربط متوسطة E: ... حيث DH = 12 km، D = 50°، MS = 18 km...")
  const isGeometricGivens =
    kind === 'context' ||
    kind === 'part' ||
    /(?:حيث|بعداه|المسار|مستطيل|مثلث|دائرة|قطعة\s+مثلثة|∥|⊥|∈|\d\s*°)/.test(rest);

  const splitByChar = (src: string, sep: string): string[] => {
    const masked = maskIntervalsAndRays(src);
    const out: string[] = [];
    let current = '';
    let depthParen = 0;
    let depthBracket = 0;

    for (let i = 0; i < src.length; i++) {
      const mCh = masked[i];
      if (mCh === '(') depthParen++;
      else if (mCh === ')' && depthParen > 0) depthParen--;
      else if (mCh === '[') depthBracket++;
      else if (mCh === ']' && depthBracket > 0) depthBracket--;

      const ch = src[i];
      // Do not split on a separator that sits inside a masked interval like ]-2 ; 5[
      const isTopLevel = depthParen === 0 && depthBracket === 0 && mCh === ch;
      if (ch === sep && isTopLevel) {
        const cleaned = trimItemEdgePunct(current);
        if (cleaned) out.push(cleaned);
        current = '';
      } else {
        current += ch;
      }
    }
    const tail = trimItemEdgePunct(current);
    if (tail) out.push(tail);
    return out;
  };

  // 1. Primary: Arabic semicolon '؛' (explicit multi-item lists, never context givens)
  if (!isGeometricGivens) {
    const semiItems = splitByChar(rest, '؛');
    if (semiItems.length >= 2) {
      return { lead, items: semiItems };
    }
  }

  // 2. Secondary: Arabic comma '،' ONLY on explicit calculation/fill-in question stems
  const isExplicitCalcListLead =
    /(?:احسب|أحسب|أنجز|انجز|أكمل|اكمل|أتمم|اتمم|املأ|بسّط|بسط|انشر|حلّل|حلل|اختزل|حوّل|حول|قارن|رتّب|رتب|فكّك|فكك)/.test(
      lead
    );
  if (!isGeometricGivens && isExplicitCalcListLead) {
    const commaItems = splitByChar(rest, '،');
    if (
      commaItems.length >= 2 &&
      commaItems.every((it) => /[=+\-−×÷/]|(?:\.\.|…|___)/.test(it)) &&
      !commaItems.some((it) => /(?:km|cm|mm|m²|°|∥|⊥|∈|حيث)/.test(it))
    ) {
      return { lead, items: commaItems };
    }
  }

  return null;
}

/**
 * Strips robotic prefixes for model solutions (preserves full solution expressions).
 */
function cleanHumanSolutionText(raw: string): string {
  return raw
    .replace(/^مسبار فحص سريع\s*\(دقيقة واحدة\)\s*حول:\s*/i, 'تطبيق مباشر: ')
    .replace(/^تحقق مستقل\s*\(0 تلميحات\)\s*من المعيار الأدائي لـ\s*/i, 'تأكّد أن حلك يطبّق بدقة: ')
    .replace(/^اختبار التحويل المستقل\s*\(0 تلميحات\)\s*:\s*/i, '')
    .replace(/\(0 تلميحات\)/g, '(بمفردك)')
    .trim();
}

/**
 * Sanitizes student-facing exam prompts: strips robotic prefixes, internal QA/audit
 * notes, and parenthetical or arrow-leaked answers such as `(=38)`, `(=ln2)`,
 * `({-3;2})`, `(+∞)`, `(6+6+6=18)`, `(حلان سالبان لـ ...)`, `(الجواب: ...)`, or
 * `⇒ lim = 0`, while strictly preserving genuine givens like `(AL=110km, BAL=60°)`.
 */
export function sanitizeStudentExamPrompt(raw: string): string {
  if (!raw) return '';
  let out = cleanHumanSolutionText(raw);
  // Strip internal QA / SymPy / ONEC / OCR / EMBED audit notes if any exist
  out = out.replace(
    /\s*\([^)]*(?:\/qa|SymPy|ONEC|OCR|EMBED|يُراجَع|الحل\s+المرفق|خطأ\s+مطبعي|التصحيح\s+المرفق|التصحيح\s+النموذجي|BLOCKER|AUD-)[^)]*\)/gi,
    ''
  );
  // Strip parenthetical answer leaks: (=38), (= ln2), (= 3 ua), ({-3;2}), (+∞), (-∞), (n=7k), (الرتبة 100), (نهايتها 0)
  out = out.replace(/\s*\(\s*=\s*[^)]{1,60}\)/g, '');
  out = out.replace(/\s*\(\s*\{[^}]{1,60}\}\s*\)/g, '');
  out = out.replace(/\s*\(\s*[+−-]∞\s*\)/g, '');
  out = out.replace(/\s*\(\s*n\s*=\s*[^)]{1,24}\)/g, '');
  out = out.replace(/\s*\(\s*(?:الرتبة\s+\d+|نهايتها\s+[^)]{1,20})\s*\)/g, '');
  out = out.replace(/\s*\(\s*(?:حلان|حل\s+وحيد|ثلاثة?\s+حلول|لا\s+توجد\s+حلول)[^)]{0,60}\)/g, '');
  // Strip parenthetical solved arithmetic leaks like (6+6+6=18)
  out = out.replace(/\s*\(\s*\d+(?:\s*[+×÷−-]\s*\d+)+\s*=\s*-?\d+(?:[.,]\d+)?\s*\)/g, '');
  // Strip explicit Arabic answer leak annotations
  out = out.replace(/\s*\(\s*(?:الجواب|الحل|النتيجة|الإجابة)\s*:[^)]{1,120}\)/g, '');
  // Strip trailing arrow-leaked solutions (e.g. "⇒ lim = 0", "⇒ S = {...}", "⇒ n=4", "⇒ المساحة ...")
  out = out.replace(/\s*[⇒→]\s*(?:lim\b|S\s*=|المساحة\b|[a-zA-Z]\s*=\s*[-+]?\d)[^.\n؛]*/g, '');
  return out.replace(/\s{2,}/g, ' ').replace(/\s+([.,؛،؟!:])/g, '$1').trim();
}

const LEADING_TASK_VERB_RE =
  /^(?:و\s+|ثم\s+|ف)?(?:احسب|أحسب|بيّن|بين|برهن|أثبت|اثبت|عيّن|عين|حدّد|حدد|استنتج|حلّ|حل|انشر|حلّل|حلل|بسّط|بسط|اختزل|قارن|رتّب|رتب|ارسم|أنشئ|انشئ|علّم|علم|مثّل|مثل|جد|أوجد|اكتب|ادرس|شكّل|شكل|تحقق|اختبر|أكمل|اكمل|أتمم|اتمم|املأ|ضع|حوّل|حول|فكّك|فكك|صنّف|صنف|فسّر|فسر|ناقش|اذكر|سمِّ|سمّ|استخرج|احصر|انقل|أنجز|انجز|أعط|اعط|أجب|اجب|هل\s|ما\s|كم\s|لماذا\s|كيف\s)/;

const REQUEST_START_AFTER_SEP_RE =
  /^\s*(?:ف(?=(?:احسب|أحسب|بيّن|برهن|أثبت|عيّن|حدّد|استنتج|جد|أوجد|اكتب|ما\s|كم\s|هل\s))|احسب|أحسب|بيّن|بين|برهن|أثبت|اثبت|عيّن|عين|حدّد|حدد|استنتج|حلّ|حل|انشر|حلّل|حلل|بسّط|بسط|اختزل|قارن|رتّب|رتب|ارسم|أنشئ|انشئ|علّم|علم|مثّل|مثل|جد|أوجد|اكتب|ادرس|شكّل|شكل|تحقق|اختبر|أكمل|اكمل|أتمم|اتمم|املأ|ضع|حوّل|حول|فكّك|فكك|صنّف|صنف|فسّر|فسر|ناقش|اذكر|سمِّ|سمّ|استخرج|احصر|انقل|أنجز|انجز|أعط|اعط|أجب|اجب|هل\s|ما\s|كم\s|لماذا\s|كيف\s)/;

/**
 * Separates declarative givens (المعطيات) from the action/question (المطلوب)
 * when both appear in the same paragraph/sentence, e.g.:
 *   "ليكن x عدداً حقيقياً من المجال [0 ; π/2] حيث cos(x) = 3/5، احسب القيمة المضبوطة لـ sin(x)."
 *   -> givens:  "ليكن x عدداً حقيقياً من المجال [0 ; π/2] حيث cos(x) = 3/5،"
 *   -> request: "احسب القيمة المضبوطة لـ sin(x)."
 * Never splits inside parentheses/brackets or when the line already begins with a task verb.
 */
export function splitGivensAndRequest(text: string): { givens: string; request: string } | null {
  const trimmed = text.trim();
  if (trimmed.length < 24) return null;
  if (LEADING_TASK_VERB_RE.test(trimmed)) return null;

  const masked = maskIntervalsAndRays(trimmed);
  let depthParen = 0;
  let depthBracket = 0;

  for (let i = 0; i < trimmed.length; i++) {
    const mCh = masked[i];
    if (mCh === '(') { depthParen++; continue; }
    if (mCh === ')' && depthParen > 0) { depthParen--; continue; }
    if (mCh === '[') { depthBracket++; continue; }
    if (mCh === ']' && depthBracket > 0) { depthBracket--; continue; }

    const ch = trimmed[i];
    const isTopLevel = depthParen === 0 && depthBracket === 0 && mCh === ch;
    if (!isTopLevel) continue;

    // Candidate boundary: sentence punctuation ('.', '،', '؛', ':') followed by whitespace
    if ((ch === '.' || ch === '،' || ch === '؛' || ch === ':') && i + 1 < trimmed.length && /\s/.test(trimmed[i + 1])) {
      // Do not split inside decimal numbers or ellipses
      if (ch === '.' && (trimmed[i + 1] === '.' || (i > 0 && /\d/.test(trimmed[i - 1]) && /\d/.test(trimmed[i + 1] || '')))) {
        continue;
      }
      const left = trimmed.slice(0, i + 1).trim();
      const right = trimmed.slice(i + 1).trim();
      if (left.length >= 12 && right.length >= 6 && REQUEST_START_AFTER_SEP_RE.test(right)) {
        return { givens: left, request: right };
      }
    }
  }
  return null;
}

/**
 * Converts any raw diagnostic statement into structured lines where every
 * part, question, sub-question, givens/request pair, and multi-item calculation
 * gets a dedicated line.
 */
export function parseExamStatement(raw: string): ExamStatementLine[] {
  const cleanedRaw = sanitizeStudentExamPrompt(raw || '');
  if (!cleanedRaw) return [];

  const result: ExamStatementLine[] = [];
  const rawParagraphs = cleanedRaw
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  for (const para of rawParagraphs) {
    const chunks = splitOutsideBrackets(para, SPLIT_TOKEN_RE);
    for (const chunk of chunks) {
      const kind = classifyMarker(chunk.marker);
      const semi = splitArabicSemicolonList(chunk.body, kind);
      if (semi) {
        result.push({
          kind,
          marker: chunk.marker || undefined,
          text: semi.lead,
        });
        for (const item of semi.items) {
          result.push({
            kind: 'item',
            text: item,
          });
        }
      } else if (chunk.body || chunk.marker) {
        // Separate givens (المعطيات) from the asked task (المطلوب) onto dedicated lines
        const splitGR =
          (kind === 'context' || kind === 'question' || kind === 'subquestion') && chunk.body
            ? splitGivensAndRequest(chunk.body)
            : null;
        if (splitGR && kind === 'context') {
          result.push({ kind: 'context', text: splitGR.givens });
          result.push({ kind: 'question', text: splitGR.request });
        } else if (splitGR) {
          result.push({
            kind,
            marker: chunk.marker || undefined,
            text: `${splitGR.givens}\n${splitGR.request}`,
          });
        } else {
          result.push({
            kind,
            marker: chunk.marker || undefined,
            text: chunk.body,
          });
        }
      }
    }
  }

  return result;
}

/**
 * Extracts structured, individually answerable sub-questions from an exam statement
 * so the student can write/draw their answer directly underneath EACH sub-question
 * rather than scrolling to the bottom of the whole exercise.
 */
export function extractExerciseStructure(raw: string): ParsedExerciseStructure {
  const lines = parseExamStatement(raw);
  if (lines.length === 0) {
    return { introLines: [], subQuestions: [], isMultiPart: false };
  }

  // Check if there are explicit question/subquestion markers or standalone parts
  const hasExplicitQuestions = lines.some(
    (l) => l.kind === 'question' || l.kind === 'subquestion'
  );
  const partIndices = lines
    .map((l, idx) => (l.kind === 'part' ? idx : -1))
    .filter((idx) => idx >= 0);

  // If no explicit questions/subquestions and <2 parts, treat as a single cohesive question
  if (!hasExplicitQuestions && partIndices.length < 2) {
    const leadLines = lines.filter((l) => l.kind !== 'item');
    const items = lines.filter((l) => l.kind === 'item').map((l) => l.text);
    return {
      introLines: [],
      subQuestions: [
        {
          id: 'q-0',
          marker: leadLines[0]?.marker || '',
          text: leadLines.map((l) => l.text).join('\n'),
          items,
        },
      ],
      isMultiPart: false,
    };
  }

  const introLines: ExamStatementLine[] = [];
  const subQuestions: SubQuestionPrompt[] = [];
  let pendingPartHeading: string | undefined;
  let startedQuestions = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (line.kind === 'context' && !startedQuestions) {
      introLines.push(line);
      continue;
    }

    if (line.kind === 'part') {
      // Determine whether this part contains child questions before the next part
      let hasChildQuestion = false;
      for (let j = i + 1; j < lines.length; j++) {
        if (lines[j].kind === 'part') break;
        if (lines[j].kind === 'question' || lines[j].kind === 'subquestion') {
          hasChildQuestion = true;
          break;
        }
      }

      if (hasChildQuestion) {
        // Pure section header introducing nested 1), 2) sub-questions
        const headingText = [line.marker, line.text].filter(Boolean).join(' ').trim();
        pendingPartHeading = headingText;
        startedQuestions = true;
      } else {
        // Standalone answerable part (e.g., ج1: ... / ج2: ... or I) ... / II) ...)
        startedQuestions = true;
        subQuestions.push({
          id: `q-${subQuestions.length}`,
          marker: line.marker || `${subQuestions.length + 1})`,
          text: line.text,
          items: [],
        });
      }
      continue;
    }

    if (line.kind === 'question' || line.kind === 'subquestion') {
      startedQuestions = true;
      const nextLine = lines[i + 1];
      if (
        line.kind === 'question' &&
        line.text.trim().endsWith(':') &&
        nextLine &&
        nextLine.kind === 'subquestion'
      ) {
        const stemHeading = [line.marker, line.text].filter(Boolean).join(' ').trim();
        pendingPartHeading = pendingPartHeading
          ? `${pendingPartHeading} — ${stemHeading}`
          : stemHeading;
        continue;
      }
      const totalQuestionLines = lines.filter(
        (l) => l.kind === 'question' || l.kind === 'subquestion'
      ).length;
      subQuestions.push({
        id: `q-${subQuestions.length}`,
        marker: line.marker || (totalQuestionLines > 1 ? `${subQuestions.length + 1})` : ''),
        text: line.text,
        items: [],
        partHeading: pendingPartHeading,
      });
      pendingPartHeading = undefined;
      continue;
    }

    if (line.kind === 'item') {
      if (subQuestions.length > 0) {
        subQuestions[subQuestions.length - 1].items.push(line.text);
      } else {
        introLines.push(line);
      }
      continue;
    }

    // Continuation context line after questions have already begun
    if (subQuestions.length > 0) {
      subQuestions[subQuestions.length - 1].text += `\n${line.text}`;
    } else {
      introLines.push(line);
    }
  }

  return {
    introLines,
    subQuestions,
    isMultiPart: subQuestions.length >= 2,
  };
}

/**
 * Splits a model answer or student multi-step response into dedicated step lines
 * (splitting on newlines, pipe separators '|', numbered markers '1)', or implication arrows '⇒').
 */
export function parseSolutionSteps(raw: string): SolutionStepLine[] {
  const cleanedRaw = cleanHumanSolutionText(raw || '');
  if (!cleanedRaw) return [];

  const lines: string[] = [];
  const baseLines = cleanedRaw
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);

  for (const line of baseLines) {
    // Split on pipe separator '|'
    const pipeParts = line
      .split(/\s*\|\s*/)
      .map((p) => p.trim())
      .filter(Boolean);

    for (const part of pipeParts) {
      // Split on implication arrow '⇒' so each step gets its own line
      const arrowParts = part
        .split(/\s*⇒\s*/)
        .map((a) => a.trim())
        .filter(Boolean);

      arrowParts.forEach((ap, idx) => {
        lines.push(idx === 0 ? ap : `⇒ ${ap}`);
      });
    }
  }

  return lines.map((text, idx) => {
    const m =
      /^((?:[1-9]|1[0-5])\s*\)|[أبجدهـ]\s*\)|ج\s*[1-4٠-٩]\s*:|(?:أولاً|ثانياً|ثالثاً|رابعاً)\s*:)\s*(.*)$/.exec(
        text
      );
    if (m) {
      return {
        stepNumber: idx + 1,
        marker: m[1].trim(),
        text: m[2].trim(),
      };
    }
    return {
      stepNumber: idx + 1,
      text,
    };
  });
}
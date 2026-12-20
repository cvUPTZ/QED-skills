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

/**
 * Splits a string by a regex ONLY when outside parentheses () and brackets [].
 */
function splitOutsideBrackets(
  input: string,
  matcher: RegExp
): Array<{ marker: string; body: string }> {
  const matches: Array<{ index: number; marker: string }> = [];
  let depthParen = 0;
  let depthBracket = 0;

  // Walk character positions to build a depth map so we never split inside (...) or [...]
  const atTopLevel = new Uint8Array(input.length + 1);
  for (let i = 0; i < input.length; i++) {
    atTopLevel[i] = depthParen === 0 && depthBracket === 0 ? 1 : 0;
    const ch = input[i];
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

    matches.push({ index: idx, marker: token.trim() });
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
    const start = matches[i].index + matches[i].marker.length;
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
 * Never splits separators inside parentheses like PGCD(798 ; 285).
 */
function splitArabicSemicolonList(text: string): { lead: string; items: string[] } | null {
  const colonIdx = text.indexOf(':');
  if (colonIdx < 2 || colonIdx > text.length - 5) return null;

  const lead = text.slice(0, colonIdx + 1).trim();
  const rest = text.slice(colonIdx + 1).trim();

  const splitByChar = (src: string, sep: string): string[] => {
    const out: string[] = [];
    let current = '';
    let depth = 0;
    for (let i = 0; i < src.length; i++) {
      const ch = src[i];
      if (ch === '(' || ch === '[') depth++;
      else if ((ch === ')' || ch === ']') && depth > 0) depth--;

      if (ch === sep && depth === 0) {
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

  // 1. Primary: Arabic semicolon '؛'
  const semiItems = splitByChar(rest, '؛');
  if (semiItems.length >= 2) {
    return { lead, items: semiItems };
  }

  // 2. Secondary: Arabic comma '،' ONLY when every item is a distinct math operation/blank/equation
  const commaItems = splitByChar(rest, '،');
  if (
    commaItems.length >= 2 &&
    commaItems.every((it) => /[=+\-−×÷/]|(?:\.\.|…|___)/.test(it))
  ) {
    return { lead, items: commaItems };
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
 * Fix 5 — Sanitizes student-facing exam prompts: strips robotic prefixes AND
 * removes parenthetical or arrow-leaked answers such as `(=38)`, `(=ln2)`,
 * `({-3;2})`, `(+∞)`, `(6+6+6=18)`, `(الجواب: ...)`, or `⇒ lim = 0`,
 * while strictly preserving genuine givens like `(AL=110km, BAL=60°)`.
 */
export function sanitizeStudentExamPrompt(raw: string): string {
  if (!raw) return '';
  let out = cleanHumanSolutionText(raw);
  // Strip internal SymPy / OCR / EMBED audit notes if any exist
  out = out.replace(/\s*\([^)]*(?:SymPy|OCR|EMBED|خطأ\s+مطبعي|التصحيح\s+المرفق|التصحيح\s+النموذجي)[^)]*\)/gi, '');
  // Strip parenthetical answer leaks: (=38), (= ln2), (= 3 ua), ({-3;2}), (+∞), (-∞), (n=7k), (الرتبة 100)
  out = out.replace(/\s*\(\s*=\s*[^)]{1,60}\)/g, '');
  out = out.replace(/\s*\(\s*\{[^}]{1,60}\}\s*\)/g, '');
  out = out.replace(/\s*\(\s*[+−-]∞\s*\)/g, '');
  out = out.replace(/\s*\(\s*n\s*=\s*[^)]{1,24}\)/g, '');
  out = out.replace(/\s*\(\s*الرتبة\s+\d+\s*\)/g, '');
  // Strip parenthetical solved arithmetic leaks like (6+6+6=18)
  out = out.replace(/\s*\(\s*\d+(?:\s*[+×÷−-]\s*\d+)+\s*=\s*-?\d+(?:[.,]\d+)?\s*\)/g, '');
  // Strip explicit Arabic answer leak annotations
  out = out.replace(/\s*\(\s*(?:الجواب|الحل|النتيجة|الإجابة)\s*:[^)]{1,120}\)/g, '');
  // Strip trailing arrow-leaked solutions (e.g. "⇒ lim = 0", "⇒ S = {...}", "⇒ n=4")
  out = out.replace(/\s*[⇒→]\s*(?:lim\b|S\s*=|[a-zA-Z]\s*=\s*[-+]?\d)[^.\n؛]*/g, '');
  return out.replace(/\s{2,}/g, ' ').replace(/\s+([.,؛،؟!:])/g, '$1').trim();
}

/**
 * Converts any raw diagnostic statement into structured lines where every
 * part, question, sub-question, and multi-item calculation gets a dedicated line.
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
      const semi = splitArabicSemicolonList(chunk.body);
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
        result.push({
          kind,
          marker: chunk.marker || undefined,
          text: chunk.body,
        });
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
      subQuestions.push({
        id: `q-${subQuestions.length}`,
        marker: line.marker || `${subQuestions.length + 1})`,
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
      // Split on implication arrow '⇒' outside brackets so each step gets its own line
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
    const m = /^((?:[1-9]|1[0-5])\s*\)|[أبجدهـ]\s*\)|ج\s*[1-4٠-٩]\s*:|(?:أولاً|ثانياً|ثالثاً|رابعاً)\s*:)\s*(.*)$/.exec(text);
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

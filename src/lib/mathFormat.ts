/**
 * Clean RTL-safe inline mathematical expression parser & formatter.
 * Converts lightweight LaTeX delimiters \( ... \) into structured tokens
 * with Unicode math typography and strict LTR bidi isolation so Arabic sentences
 * flow seamlessly without external CDN latency or broken equation order.
 */

export interface MathSegment {
  type: 'text' | 'math';
  value: string;
}

const SUPERSCRIPT_MAP: Record<string, string> = {
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
  '+': '⁺',
  '-': '⁻',
  'n': 'ⁿ',
  'x': 'ˣ',
};

const SUBSCRIPT_MAP: Record<string, string> = {
  '0': '₀',
  '1': '₁',
  '2': '₂',
  '3': '₃',
  '4': '₄',
  '5': '₅',
  '6': '₆',
  '7': '₇',
  '8': '₈',
  '9': '₉',
  'n': 'ₙ',
};

function toSuperscript(raw: string): string {
  return [...raw].map((ch) => SUPERSCRIPT_MAP[ch] ?? ch).join('');
}

function toSubscript(raw: string): string {
  return [...raw].map((ch) => SUBSCRIPT_MAP[ch] ?? ch).join('');
}

export function formatLatexSnippet(raw: string): string {
  let out = raw.trim();

  // Fractions: \frac{a}{b} -> a/b
  out = out.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '$1/$2');
  // Square roots: \sqrt{x} -> √(x) or √x
  out = out.replace(/\\sqrt\{([^{}]+)\}/g, (_, inner: string) =>
    inner.length <= 3 ? `√${inner}` : `√(${inner})`
  );
  // \text{...} -> plain text
  out = out.replace(/\\text\{([^{}]+)\}/g, '$1');
  // Decimal commas like 4{,}57
  out = out.replace(/\{,\}/g, ',');
  // Spacing commands
  out = out.replace(/\\,|\\;|\\:|\\ /g, ' ');
  // Common LaTeX symbols
  out = out
    .replace(/\\times/g, '×')
    .replace(/\\cdot/g, '·')
    .replace(/\\div/g, '÷')
    .replace(/\\pm/g, '±')
    .replace(/\\leq|\\le/g, '≤')
    .replace(/\\geq|\\ge/g, '≥')
    .replace(/\\neq|\\ne/g, '≠')
    .replace(/\\approx/g, '≈')
    .replace(/\\equiv/g, '≡')
    .replace(/\\infty/g, '∞')
    .replace(/\\pi/g, 'π')
    .replace(/\\alpha/g, 'α')
    .replace(/\\beta/g, 'β')
    .replace(/\\theta/g, 'θ')
    .replace(/\\Delta/g, 'Δ')
    .replace(/\\in/g, '∈')
    .replace(/\\mathbb\{R\}/g, 'ℝ')
    .replace(/\\mathbb\{N\}/g, 'ℕ')
    .replace(/\\mathbb\{Z\}/g, 'ℤ')
    .replace(/\\mathbb\{C\}/g, 'ℂ')
    .replace(/\\Longrightarrow|\\implies/g, '⟹')
    .replace(/\\rightarrow|\\to/g, '→')
    .replace(/\\leftarrow/g, '←')
    .replace(/\\circ/g, '°')
    .replace(/\\quad/g, '  ');

  // Exponents: ^{...} or ^2
  out = out.replace(/\^\{([^{}]+)\}/g, (_, exp: string) => toSuperscript(exp));
  out = out.replace(/\^([0-9n])/g, (_, exp: string) => toSuperscript(exp));

  // Subscripts: _{...} or _0
  out = out.replace(/_\{([^{}]+)\}/g, (_, sub: string) => toSubscript(sub));
  out = out.replace(/_([0-9n])/g, (_, sub: string) => toSubscript(sub));

  // Strip remaining stray braces
  out = out.replace(/[{}]/g, '');

  return out.replace(/\s{2,}/g, ' ').trim();
}

export function splitMathText(input: string): MathSegment[] {
  if (!input) return [];
  const regex = /\\\(([\s\S]*?)\\\)|\$([^$]+)\$/g;
  const segments: MathSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  const pushTextWithAutoMath = (chunk: string) => {
    // Isolate clear standalone Latin/numeric math expressions (e.g. PGCD(a;b)=c, 3x + 2 = 0, AB = 5 cm, √72)
    const autoMathRe =
      /(?:PGCD|PPCM|cos|sin|tan)\s*\([^)]+\)(?:\s*=\s*[\d.,/+-]+)?|[A-Za-z0-9√(][\w\d√²³⁴⁵⁶⁷⁸⁹⁰.,;+\-×÷=<>≤≥≠≈()/\s]*[=≤≥≠≈×÷√²³][\w\d√²³⁴⁵⁶⁷⁸⁹⁰.,;+\-×÷=<>≤≥≠≈()/\s]*[A-Za-z0-9)²³]/g;
    let ptr = 0;
    let m: RegExpExecArray | null;
    while ((m = autoMathRe.exec(chunk)) !== null) {
      const token = m[0].trim();
      if (token.length < 3) continue;
      if (m.index > ptr) {
        segments.push({ type: 'text', value: chunk.slice(ptr, m.index) });
      }
      segments.push({ type: 'math', value: token });
      ptr = m.index + m[0].length;
    }
    if (ptr < chunk.length) {
      segments.push({ type: 'text', value: chunk.slice(ptr) });
    }
  };

  while ((match = regex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      pushTextWithAutoMath(input.slice(lastIndex, match.index));
    }
    const expr = match[1] ?? match[2] ?? '';
    segments.push({
      type: 'math',
      value: formatLatexSnippet(expr),
    });
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < input.length) {
    pushTextWithAutoMath(input.slice(lastIndex));
  }

  return segments;
}

export function stripHtmlToPlain(html: string): string {
  return html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
}

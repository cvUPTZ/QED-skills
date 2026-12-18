import React from 'react';
import { formatLatexSnippet } from '../lib/mathFormat';

interface MathTextProps {
  text: string;
  className?: string;
}

const SKILL_ID_RE = /^[1-5]A[PMS](?:-[A-Z]{1,3})?-\d{3}$/;
const SET_MAP: Record<string, string> = {
  N: 'ℕ',
  Z: 'ℤ',
  D: '𝔻',
  Q: 'ℚ',
  R: 'ℝ',
  C: 'ℂ',
};

const CHUNK_RE = /[^\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]+/g;
const HAS_MATH_SIGNAL =
  /[a-zA-Zα-ωΑ-ΩΔΩ∞∫∑√≤≥≠≈≡±×÷·∘∩∪∈∉⊂∀∃⇒⇔→−^_=<>²³°%/]/;

function normalizeMathOperators(raw: string): string {
  return raw
    .replace(/<=/g, '≤')
    .replace(/>=/g, '≥')
    .replace(/!=/g, '≠')
    .replace(/=>/g, '⇒')
    .replace(/->/g, '→')
    .replace(/-/g, '−')
    .replace(/\s*([=≠≤≥⊂⇒⇔])\s*/g, ' $1 ')
    .replace(/\s*([×÷])\s*/g, ' $1 ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Pure React recursive tokenizer for a single LTR mathematical span:
 * renders real stacked fractions (.qfrac), vinculum square roots (.qsqrt),
 * vector over-arrows (.qvec), blackboard-bold number sets (.qset), and <sup>/<sub>.
 */
function renderMathTokens(expr: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  let rest = expr;
  let k = 0;

  // Ordered priority regex for structured publication math tokens
  const tokenRe =
    /(→([A-Z]{2})|\^\{([^}]+)\}|\^\(([^)]+)\)|_\{([^}]+)\}|_\(([^)]+)\)|\^([a-zA-Z0-9α-ωΑ-Ω∞+−])|_([a-zA-Z0-9α-ωΑ-Ω])|√\(([^)]+)\)|√(\d+|[a-zA-Z])|(?<![a-zA-Z0-9_])(\d{1,3}|[a-zA-Z])\/(\d{1,3}|[a-zA-Z])(?![a-zA-Z0-9_/])|\b([NZDQRC])(?=\s*⊂)|(?<=⊂\s*)([NZDQRC])\b|(?<=[∈∉]\s*)([NZDQRC])\b|([ℕℤ𝔻ℚℝℂ]))/;

  while (rest.length > 0) {
    const m = tokenRe.exec(rest);
    if (!m) {
      nodes.push(<React.Fragment key={`${keyPrefix}-t-${k++}`}>{rest}</React.Fragment>);
      break;
    }

    if (m.index > 0) {
      nodes.push(
        <React.Fragment key={`${keyPrefix}-p-${k++}`}>
          {rest.slice(0, m.index)}
        </React.Fragment>
      );
    }

    if (m[2]) {
      // Vector over-arrow: →AB
      nodes.push(
        <span key={`${keyPrefix}-v-${k++}`} className="qvec">
          {m[2]}
        </span>
      );
    } else if (m[3] || m[4] || m[7]) {
      // Superscript
      nodes.push(<sup key={`${keyPrefix}-sup-${k++}`}>{m[3] ?? m[4] ?? m[7]}</sup>);
    } else if (m[5] || m[6] || m[8]) {
      // Subscript
      nodes.push(<sub key={`${keyPrefix}-sub-${k++}`}>{m[5] ?? m[6] ?? m[8]}</sub>);
    } else if (m[9] || m[10]) {
      // Square root with horizontal vinculum
      const inner = m[9] ?? m[10];
      nodes.push(
        <span key={`${keyPrefix}-rt-${k++}`} className="qsqrt">
          <span className="qrad">√</span>
          <span className="qrad-in">
            {renderMathTokens(inner, `${keyPrefix}-ri-${k}`)}
          </span>
        </span>
      );
    } else if (m[11] && m[12]) {
      // Stacked fraction: num/den
      nodes.push(
        <span key={`${keyPrefix}-fr-${k++}`} className="qfrac">
          <span className="qnum">{m[11]}</span>
          <span className="qden">{m[12]}</span>
        </span>
      );
    } else if (m[13] || m[14] || m[15] || m[16]) {
      const ch = m[13] ?? m[14] ?? m[15] ?? m[16];
      nodes.push(
        <span key={`${keyPrefix}-set-${k++}`} className="qset">
          {SET_MAP[ch] ?? ch}
        </span>
      );
    } else {
      nodes.push(<React.Fragment key={`${keyPrefix}-f-${k++}`}>{m[0]}</React.Fragment>);
    }

    rest = rest.slice(m.index + m[0].length);
  }

  return nodes;
}

function renderSingleMathSpan(raw: string, key: string): React.ReactNode {
  const trimmed = raw.trim();
  if (!trimmed) return raw;
  if (SKILL_ID_RE.test(trimmed)) {
    return (
      <span
        key={key}
        dir="ltr"
        className="qm mx-0.5 rounded-[3px] bg-[#EFEAE0]/70 px-1 py-px text-[#17161B] dark:bg-[#1A2133] dark:text-[#F3F4F6]"
      >
        {trimmed}
      </span>
    );
  }
  const normalized = normalizeMathOperators(trimmed);
  return (
    <span
      key={key}
      dir="ltr"
      className="qm mx-0.5 rounded-[3px] bg-[#EFEAE0]/60 px-1 py-px text-[#17161B] dark:bg-[#1A2133] dark:text-[#F3F4F6]"
    >
      {renderMathTokens(normalized, key)}
    </span>
  );
}

function renderAutoArabicMath(chunk: string, baseKey: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  let last = 0;
  let idxKey = 0;
  const re = new RegExp(CHUNK_RE.source, 'g');
  let m: RegExpExecArray | null;

  while ((m = re.exec(chunk)) !== null) {
    const seg = m[0];
    const start = m.index;
    if (start > last) {
      out.push(
        <React.Fragment key={`${baseKey}-ar-${idxKey++}`}>
          {chunk.slice(last, start)}
        </React.Fragment>
      );
    }

    const leadMatch = seg.match(/^([\s،؛:.()[\]«»؟!—–]*)/);
    const trailMatch = seg.match(/([\s،؛:.()[\]«»؟!—–]*)$/);
    let lead = leadMatch ? leadMatch[1] : '';
    let trail = trailMatch ? trailMatch[1] : '';
    let core = seg.slice(lead.length, seg.length - trail.length);

    if (core) {
      const openP = (core.match(/\(/g) || []).length;
      const closeP = (core.match(/\)/g) || []).length;
      if (closeP > openP && lead.endsWith('(')) {
        lead = lead.slice(0, -1);
        core = `(${core}`;
      }
      if (openP > closeP && trail.startsWith(')')) {
        trail = trail.slice(1);
        core = `${core})`;
      }
      const openB = (core.match(/\[/g) || []).length;
      const closeB = (core.match(/\]/g) || []).length;
      if (closeB > openB && lead.endsWith('[')) {
        lead = lead.slice(0, -1);
        core = `[${core}`;
      }
      if (openB > closeB && trail.startsWith(']')) {
        trail = trail.slice(1);
        core = `${core}]`;
      }
    }

    if (core && HAS_MATH_SIGNAL.test(core)) {
      if (lead) {
        out.push(<React.Fragment key={`${baseKey}-ld-${idxKey++}`}>{lead}</React.Fragment>);
      }
      out.push(renderSingleMathSpan(core, `${baseKey}-m-${idxKey++}`));
      if (trail) {
        out.push(<React.Fragment key={`${baseKey}-tr-${idxKey++}`}>{trail}</React.Fragment>);
      }
    } else {
      out.push(<React.Fragment key={`${baseKey}-raw-${idxKey++}`}>{seg}</React.Fragment>);
    }

    last = start + seg.length;
  }

  if (last < chunk.length) {
    out.push(
      <React.Fragment key={`${baseKey}-end-${idxKey++}`}>{chunk.slice(last)}</React.Fragment>
    );
  }
  return out;
}

export const MathText: React.FC<MathTextProps> = ({ text, className }) => {
  if (!text) return null;

  // Support explicit LaTeX delimiters \(...\) and $...$ alongside automatic Arabic/Math isolation
  const latexRe = /\\\(([\s\S]*?)\\\)|\$([^$]+)\$/g;
  const parts: React.ReactNode[] = [];
  let last = 0;
  let seq = 0;
  let m: RegExpExecArray | null;

  while ((m = latexRe.exec(text)) !== null) {
    if (m.index > last) {
      parts.push(...renderAutoArabicMath(text.slice(last, m.index), `c${seq++}`));
    }
    const expr = formatLatexSnippet(m[1] ?? m[2] ?? '');
    parts.push(renderSingleMathSpan(expr, `l${seq++}`));
    last = latexRe.lastIndex;
  }

  if (last < text.length) {
    parts.push(...renderAutoArabicMath(text.slice(last), `c${seq++}`));
  }

  return <span className={className}>{parts}</span>;
};

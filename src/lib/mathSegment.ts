/* =========================================================================
   Pure RTL/LTR Mathematical Line Segmenter (Zero DOM / Zero CSS)
   Shared by MathText.tsx and automated rendering regression gates.
   ========================================================================= */

export type MathSegment = { t: 'text' | 'math' | 'word' | 'code'; v: string };
type Tk = { v: string; c: 'ws' | 'math' | 'letters' | 'code' | 'text'; trail: string };

const COMPOUND_UNITS_SRC =
  'DA\\/kg|DA\\/m²|DA\\/m|DA\\/L|DA\\/h|km\\/h|m\\/s|m\\/min|cm\\/s|L\\/min|L\\/s|g\\/cm³|kg\\/m³|g\\/L|mol\\/L|rad\\/s';
const SIMPLE_UNITS_SRC =
  'km²|km|hm|dam|dm²|dm³|dm|cm²|cm³|cm|mm|m²|m³|m|kg|hg|dag|dg|cg|mg|g|hL|daL|dL|cL|mL|ml|cl|dl|L|min|h|s|DA|ua';
const UNIT_TOKEN_EXACT_RE = new RegExp(`^(?:${COMPOUND_UNITS_SRC}|${SIMPLE_UNITS_SRC})$`);
const SKILL_ID_RE = /^[1-5]A[PMS](?:-[A-Z]{1,3})?-\d{3}$/;
const TRACK_CODE_RE = /^[1-5]A[PMS](?:-[A-Z]{1,3})?$/;

const AR = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/;
const OPS = /[=+\-−×÷*/^_<>≤≥≠≈√π⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿⁱ₀₁₂₃₄₅₆₇₈₉₊₋ₙᵢ∞%°∈∉⊂∪∩⇒⇔→⊥∥∠ΔΓαβγθλμΩ'’′″∫|]/;
const ACRONYM = /^\(?[A-Z]{2,}[a-z]*\)?$/;
const DASH = /^[-–—]$/;
const AR_POINT_TAG_RE = /(\(\s*\d+(?:[.,]\d+)?\s*ن\s*\))/g;

function classify(core: string): Tk['c'] {
  if (AR.test(core)) return 'text';
  if (SKILL_ID_RE.test(core) || TRACK_CODE_RE.test(core)) return 'code';
  if (/\.\.|…|__/.test(core)) return 'math';
  if (/[0-9\u0660-\u0669]/.test(core) || OPS.test(core) || /[()[\]{}]/.test(core)) return 'math';
  if (/^[A-Za-z]$/.test(core) || /^[A-Z]{2,3}$/.test(core) || /^[DC][fgh]$/.test(core)) return 'letters';
  return 'text';
}

function normalizeAngleNotations(raw: string): string {
  let s = raw;
  s = s.replace(/\\widehat\{([A-Za-z]{1,3})\}/g, '∠$1');
  s = s.replace(/([A-Za-z]{1,3})\u0302/g, '∠$1');
  s = s.replace(/(?<![A-Za-z∠])([A-Z]{3}|[A-Z])\s*=\s*(\d+(?:[.,]\d+)?\s*°)(?![CF])/g, '∠$1 = $2');
  s = s.replace(/\b(sin|cos|tan)\s*\(\s*([A-Z]{3})\s*\)/g, '$1(∠$2)');
  s = s.replace(/(?<![A-Za-z∠])\b([A-Z]{3})\s*=\s*([A-Z]{3})\b/g, '∠$1 = ∠$2');
  s = s.replace(/((?:قيس\s+)?(?:ال)?زاوية\s+)([A-Z]{3}|[A-Z])(?![A-Za-z])/g, '$1∠$2');
  return s;
}

export function segmentMathLine(rawLine: string): MathSegment[] {
  // Keep Arabic point badges like "(1 ن)" or "(1.5 ن)" as pure RTL text so "(" never merges into preceding LTR math
  if (AR_POINT_TAG_RE.test(rawLine)) {
    AR_POINT_TAG_RE.lastIndex = 0;
    const parts = rawLine.split(AR_POINT_TAG_RE);
    const merged: MathSegment[] = [];
    for (const part of parts) {
      if (!part) continue;
      if (/^\(\s*\d+(?:[.,]\d+)?\s*ن\s*\)$/.test(part)) {
        merged.push({ t: 'text', v: ` ${part}` });
      } else {
        for (const seg of segmentMathLine(part)) {
          const last = merged[merged.length - 1];
          if (seg.t === 'text' && last && last.t === 'text') last.v += seg.v;
          else merged.push(seg);
        }
      }
    }
    return merged;
  }

  // Normalize geometric parallel notation `//` -> `∥`, angle hats, and keep PGCD/PPCM arguments atomic LTR
  const line = normalizeAngleNotations(
    rawLine
      .replace(/(?<!:)\/\//g, '∥')
      .replace(/\b(PGCD|PPCM)\s*\(\s*([^()]+?)\s*\)/g, (_m, fn: string, inner: string) => {
        const compactInner = inner.replace(/\s*;\s*/g, ';');
        return `${fn}(${compactInner})`;
      })
  );

  const rawParts = line.split(/(\s+)/).filter((x) => x !== '');
  let parenDepth = 0;

  const tks: Tk[] = rawParts.map((v) => {
    if (/^\s+$/.test(v)) return { v, c: 'ws' as const, trail: '' };

    const opensInToken = (v.match(/\(/g) || []).length;
    const closesInToken = (v.match(/\)/g) || []).length;
    const depthBefore = parenDepth;
    parenDepth = Math.max(0, parenDepth + opensInToken - closesInToken);

    // Keep standalone `;` inside parentheses (e.g. PGCD(2024 ; 1144), A(6 ; 9)) as math
    if (v === ';' && (depthBefore > 0 || parenDepth > 0)) {
      return { v: ';', c: 'math' as const, trail: '' };
    }

    // Never strip fill-in-the-blank ellipses (`..`, `...`, `…`) as trailing sentence punctuation
    if (/(?:\.\.|…)$/.test(v)) {
      return { v, c: classify(v), trail: '' };
    }
    // Keep ASCII comma or semicolon inside open parentheses like `(AC=6cm,` or `PGCD(2024;`
    if (parenDepth > 0 && /[,;]$/.test(v)) {
      return { v, c: classify(v), trail: '' };
    }
    const m = /^(.*?)([.,:;،؛؟!]+)$/.exec(v);
    const core = m && m[1] ? m[1] : v;
    const trail = m && m[1] ? m[2] : '';
    return { v: core, c: classify(core), trail };
  });

  // Keep standalone `;` between two math tokens (e.g. French intervals ]-2 ; +∞[, [0 ; 5]) as math
  for (let k = 1; k < tks.length - 1; k++) {
    if (tks[k].v === ';' && tks[k].c !== 'math') {
      let prevIdx = k - 1;
      while (prevIdx >= 0 && tks[prevIdx].c === 'ws') prevIdx--;
      let nextIdx = k + 1;
      while (nextIdx < tks.length && tks[nextIdx].c === 'ws') nextIdx++;
      if (
        prevIdx >= 0 &&
        nextIdx < tks.length &&
        (tks[prevIdx].c === 'math' || tks[prevIdx].c === 'letters') &&
        !tks[prevIdx].trail &&
        (tks[nextIdx].c === 'math' || tks[nextIdx].c === 'letters')
      ) {
        tks[k] = { v: ';', c: 'math', trail: '' };
      }
    }
  }

  // Units like "cm", "m", "L", "DA", "kg", "DA/kg", "km/h" stay attached to the number before them
  tks.forEach((t, i) => {
    if ((t.c !== 'text' && t.c !== 'math') || !UNIT_TOKEN_EXACT_RE.test(t.v)) {
      return;
    }
    let j = i - 1;
    while (j >= 0 && tks[j].c === 'ws') j--;
    if (j >= 0 && tks[j].c === 'math' && !tks[j].trail) t.c = 'math';
  });

  const segs: MathSegment[] = [];
  const pushText = (v: string) => {
    if (!v) return;
    const last = segs[segs.length - 1];
    if (last && last.t === 'text') last.v += v;
    else segs.push({ t: 'text', v });
  };

  let i = 0;
  while (i < tks.length) {
    const tk = tks[i];
    if (tk.c === 'code') {
      segs.push({ t: 'code', v: tk.v });
      pushText(tk.trail);
      i++;
      continue;
    }
    if (tk.c !== 'math' && tk.c !== 'letters') {
      pushText(tk.v + tk.trail);
      i++;
      continue;
    }
    let j = i;
    for (;;) {
      if (tks[j].trail) break;
      const nxt = tks[j + 1]?.c === 'ws' ? j + 2 : j + 1;
      if (nxt < tks.length && (tks[nxt].c === 'math' || tks[nxt].c === 'letters')) {
        j = nxt;
        continue;
      }
      break;
    }
    let run = tks.slice(i, j + 1);
    let before = '';
    let after = '';
    while (run.length > 1 && DASH.test(run[0].v)) {
      before += run[0].v + ' ';
      run = run.slice(1);
    }
    while (run.length > 1 && DASH.test(run[run.length - 1].v) && !run[run.length - 1].trail) {
      after = ' ' + run[run.length - 1].v + after;
      run = run.slice(0, -1);
    }
    pushText(before);
    const joined = run.map((t) => t.v).join(' ');
    if (run.length === 1 && DASH.test(run[0].v)) {
      pushText(run[0].v);
    } else {
      segs.push({ t: run.every((t) => ACRONYM.test(t.v)) ? 'word' : 'math', v: joined });
    }
    pushText(after + run[run.length - 1].trail);
    i = j + 1;
  }
  return segs;
}

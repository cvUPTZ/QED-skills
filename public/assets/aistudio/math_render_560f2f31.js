// ============================================================================
// QED Shared Math Text Renderer (RTL-safe, zero-dependency, screen + print)
// Publication-grade Algerian math typography across Skill Universe & Cards:
// - Strict LTR isolation (.qm) so signs/equations NEVER flip in RTL Arabic
// - Real CSS stacked fractions (.qfrac) and overbar radicals (.qsqrt)
// - Real <sup>/<sub> for ^{...}, ^(...), ^x, _{...}, _(...), _n
// - Blackboard-bold sets (ℕ, ℤ, 𝔻, ℚ, ℝ), vector arrows (.qvec), operator spacing
// - SVG RTL-flip fix + <tspan> script upgrade across all 568 bespoke SVGs
// ============================================================================
(function () {
  if (typeof document !== 'undefined' && !document.getElementById('qed-math-css')) {
    const st = document.createElement('style');
    st.id = 'qed-math-css';
    st.textContent = `
      /* Prevent RTL page inheritance from flipping equations inside bespoke SVGs */
      .evstage svg, .vstage svg, .front-stage svg, .back-viz svg { direction: ltr; unicode-bidi: isolate; }

      .qm {
        display: inline-flex;
        align-items: baseline;
        gap: 0;
        direction: ltr;
        unicode-bidi: isolate;
        font-family: 'JetBrains Mono', ui-monospace, Consolas, monospace;
        font-weight: 600;
        font-size: 0.94em;
        letter-spacing: -0.01em;
        padding: 0 3px;
        white-space: nowrap;
        color: inherit;
      }
      .qm sup, .qm sub {
        font-size: 0.72em;
        line-height: 0;
        position: relative;
        vertical-align: baseline;
        font-weight: 700;
      }
      .qm sup { top: -0.46em; }
      .qm sub { bottom: -0.24em; }

      /* Inline stacked fraction (25/4, -20/5, a/b) */
      .qm .qfrac {
        display: inline-flex;
        flex-direction: column;
        align-items: center;
        vertical-align: middle;
        line-height: 1.05;
        font-size: 0.82em;
        margin: 0 2px;
        transform: translateY(-0.08em);
      }
      .qm .qfrac .qnum {
        padding: 0 3px 1px;
        border-bottom: 1.3px solid currentColor;
      }
      .qm .qfrac .qden {
        padding: 1px 3px 0;
      }

      /* Square root with real horizontal vinculum */
      .qm .qsqrt {
        display: inline-flex;
        align-items: baseline;
        margin: 0 1px;
      }
      .qm .qrad {
        font-family: 'Cambria Math', 'STIX Two Math', 'Times New Roman', serif;
        font-size: 1.12em;
        font-weight: 700;
        line-height: 1;
        margin-right: -0.5px;
      }
      .qm .qrad-in {
        border-top: 1.35px solid currentColor;
        padding: 0.08em 2px 0 2px;
        line-height: 1.15;
      }

      /* Vector over-arrow */
      .qm .qvec {
        position: relative;
        display: inline-block;
        padding-top: 0.14em;
      }
      .qm .qvec::before {
        content: '→';
        position: absolute;
        top: -0.56em;
        left: 50%;
        transform: translateX(-50%);
        font-size: 0.72em;
        line-height: 1;
      }

      /* Blackboard-bold number sets */
      .qm .qset {
        font-family: 'Cambria Math', 'STIX Two Math', 'Segoe UI Symbol', serif;
        font-weight: 700;
        font-size: 1.06em;
      }
    `;
    document.head.appendChild(st);
  }

  function escHtml(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  const SKILL_ID_RE = /^[1-5]A[PMS](?:-[A-Z]{1,3})?-\d{3}$/;
  const SET_MAP = { N: 'ℕ', Z: 'ℤ', D: '𝔻', Q: 'ℚ', R: 'ℝ' };

  function replaceSets(str) {
    // Chain like N⊂Z⊂D⊂Q⊂R
    let out = str.replace(/\b([NZDQR])\s*⊂/g, (_, k) => `<span class="qset">${SET_MAP[k]}</span> ⊂`);
    out = out.replace(/⊂\s*([NZDQR])\b/g, (_, k) => `⊂ <span class="qset">${SET_MAP[k]}</span>`);
    // Membership like ∈N, ∉Q, ∈Z, ∈R
    out = out.replace(/([∈∉])\s*([NZDQR])\b/g, (_, op, k) => ` ${op} <span class="qset">${SET_MAP[k]}</span>`);
    return out;
  }

  function renderFractions(str) {
    // Simple numeric or single-variable fractions: 25/4, 20/5, a/b, 1/2 (skip URLs or 3+ digit years)
    return str.replace(/(^|[^a-zA-Z0-9_>])(\d{1,3}|[a-zA-Z])\/(\d{1,3}|[a-zA-Z])(?![a-zA-Z0-9_\/])/g,
      (_, pre, num, den) => `${pre}<span class="qfrac"><span class="qnum">${num}</span><span class="qden">${den}</span></span>`
    );
  }

  function renderRoots(str) {
    // √(expr) -> overbar root
    let out = str.replace(/√\(([^)]+)\)/g, (_, inner) =>
      `<span class="qsqrt"><span class="qrad">√</span><span class="qrad-in">${renderFractions(inner)}</span></span>`
    );
    // √81, √49, √x -> overbar root
    out = out.replace(/√(\d+|[a-zA-Z])/g, (_, inner) =>
      `<span class="qsqrt"><span class="qrad">√</span><span class="qrad-in">${inner}</span></span>`
    );
    return out;
  }

  function renderMathSpan(raw) {
    const trimmed = raw.trim();
    if (!trimmed) return raw;
    if (SKILL_ID_RE.test(trimmed)) {
      return `<span class="qm" dir="ltr">${escHtml(trimmed)}</span>`;
    }
    let m = escHtml(trimmed);

    // 1. ASCII operators -> publication math symbols + clean operator spacing (BEFORE injecting HTML tags!)
    m = m
      .replace(/&lt;=/g, '≤')
      .replace(/&gt;=/g, '≥')
      .replace(/!=/g, '≠')
      .replace(/=&gt;/g, '⇒')
      .replace(/-&gt;/g, '→')
      .replace(/-/g, '−')
      .replace(/\s*([=≠≤≥⊂⇒⇔])\s*/g, ' $1 ')
      .replace(/\s*([×÷])\s*/g, ' $1 ')
      .replace(/\s{2,}/g, ' ')
      .trim();

    // 2. Vectors: →AB -> over-arrow AB
    m = m.replace(/→([A-Z]{2})/g, '<span class="qvec">$1</span>');

    // 3. Scripts: ^{...}, ^(...), _{...}, _(...), then single-token ^x, _n
    m = m.replace(/\^\{([^}]+)\}/g, '<sup>$1</sup>');
    m = m.replace(/\^\(([^)]+)\)/g, '<sup>$1</sup>');
    m = m.replace(/_\{([^}]+)\}/g, '<sub>$1</sub>');
    m = m.replace(/_\(([^)]+)\)/g, '<sub>$1</sub>');
    m = m.replace(/\^([a-zA-Z0-9α-ωΑ-Ω∞])/g, '<sup>$1</sup>');
    m = m.replace(/_([a-zA-Z0-9α-ωΑ-Ω])/g, '<sub>$1</sub>');

    // 4. Square roots (with inner fractions like √(25/4)) & standalone fractions (like -20/5)
    m = renderRoots(m);
    m = renderFractions(m);

    // 5. Blackboard-bold number sets (ℕ ⊂ ℤ ⊂ 𝔻 ⊂ ℚ ⊂ ℝ, ∈ ℕ)
    m = replaceSets(m);

    return `<span class="qm" dir="ltr">${m}</span>`;
  }

  const CHUNK_RE = /[^\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]+/g;
  const HAS_MATH_SIGNAL = /[a-zA-Zα-ωΑ-ΩΔΩ∞∫∑√≤≥≠≈≡±×÷·∘∩∪∈∉⊂∀∃⇒⇔→−^_=<>²³°%\/]/;

  function fmt(raw) {
    const str = String(raw ?? '');
    if (!str) return '';
    let out = '';
    let last = 0;
    CHUNK_RE.lastIndex = 0;
    let m;
    while ((m = CHUNK_RE.exec(str)) !== null) {
      const seg = m[0];
      const idx = m.index;
      if (idx > last) out += escHtml(str.slice(last, idx));

      const leadMatch = seg.match(/^([\s،؛:.()\[\]«»؟!—–]*)/);
      const trailMatch = seg.match(/([\s،؛:.()\[\]«»؟!—–]*)$/);
      let lead = leadMatch ? leadMatch[1] : '';
      let trail = trailMatch ? trailMatch[1] : '';
      let core = seg.slice(lead.length, seg.length - trail.length);

      if (core) {
        const openP = (core.match(/\(/g) || []).length;
        const closeP = (core.match(/\)/g) || []).length;
        if (closeP > openP && lead.endsWith('(')) {
          lead = lead.slice(0, -1);
          core = '(' + core;
        }
        if (openP > closeP && trail.startsWith(')')) {
          trail = trail.slice(1);
          core = core + ')';
        }
        const openB = (core.match(/\[/g) || []).length;
        const closeB = (core.match(/\]/g) || []).length;
        if (closeB > openB && lead.endsWith('[')) {
          lead = lead.slice(0, -1);
          core = '[' + core;
        }
        if (openB > closeB && trail.startsWith(']')) {
          trail = trail.slice(1);
          core = core + ']';
        }
      }

      if (core && HAS_MATH_SIGNAL.test(core)) {
        out += escHtml(lead) + renderMathSpan(core) + escHtml(trail);
      } else {
        out += escHtml(seg);
      }
      last = idx + seg.length;
    }
    if (last < str.length) out += escHtml(str.slice(last));
    return out;
  }

  // Upgrades SVG <text> nodes:
  // 1) ^{...}, ^(...), _{...}, _(...), ^x, _n -> <tspan baseline-shift="super|sub">
  // 2) N⊂Z⊂D⊂Q⊂R -> ℕ ⊂ ℤ ⊂ 𝔻 ⊂ ℚ ⊂ ℝ
  // 3) Isolates LTR math equations inside Arabic SVG <text> using Unicode LRI/PDI (U+2066..U+2069)
  const SVG_MATH_SEG = /(?:√\(?[0-9a-zA-Z\/.,+\-−]+\)?|[−\-]?\d+(?:[.,\/]\d+)?(?:\s*[=≠≤≥<>×÷+−\-∈∉⊂]\s*[−\-]?√?\(?[0-9a-zA-Zℕℤ𝔻ℚℝ\/.,^()+\-−]+\)?)+)/g;
  function upgradeSvgText(svgStr) {
    if (!svgStr || typeof svgStr !== 'string') return svgStr;
    return svgStr.replace(/(<text\b[^>]*>)([\s\S]*?)(<\/text>)/g, (full, open, inner, close) => {
      if (inner.includes('<tspan')) return full;
      let s = inner;
      // Replace broken Windows combining right arrow (\u20D7) with clean inline arrow
      s = s.replace(/([A-Z]{2})\u20D7/g, '→$1').replace(/\u20D7/g, '');
      // Blackboard-bold sets inside SVG
      s = s.replace(/\b([NZDQR])\s*⊂/g, (_, k) => `${SET_MAP[k]} ⊂`)
           .replace(/⊂\s*([NZDQR])\b/g, (_, k) => `⊂ ${SET_MAP[k]}`)
           .replace(/([∈∉])\s*([NZDQR])\b/g, (_, op, k) => `${op} ${SET_MAP[k]}`);

      // Wrap embedded math equations inside Arabic SVG captions in Unicode LTR Isolate (\u2066..\u2069)
      if (/[\u0600-\u06FF]/.test(s)) {
        s = s.replace(SVG_MATH_SEG, m => `\u2066${m}\u2069`);
      }

      // Superscripts & subscripts -> real SVG <tspan>
      if (/[_^]/.test(s)) {
        s = s
          .replace(/\^\{([^}]+)\}/g, '<tspan baseline-shift="super" font-size="72%">$1</tspan>')
          .replace(/\^\(([^)]+)\)/g, '<tspan baseline-shift="super" font-size="72%">$1</tspan>')
          .replace(/_\{([^}]+)\}/g, '<tspan baseline-shift="sub" font-size="72%">$1</tspan>')
          .replace(/_\(([^)]+)\)/g, '<tspan baseline-shift="sub" font-size="72%">$1</tspan>')
          .replace(/\^([a-zA-Z0-9α-ωΑ-Ω∞+−-])/g, '<tspan baseline-shift="super" font-size="72%">$1</tspan>')
          .replace(/_([a-zA-Z0-9α-ωΑ-Ω])/g, '<tspan baseline-shift="sub" font-size="72%">$1</tspan>');
      }
      return open + s + close;
    });
  }

  window.QED_MATH = { fmt, escHtml, renderMathSpan, upgradeSvgText };
})();

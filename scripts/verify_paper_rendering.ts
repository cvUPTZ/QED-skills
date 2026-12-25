/**
 * QED Automated Cross-Track Paper Diagnostic Rendering & Pedagogical Gate
 *
 * Runs the ACTUAL client rendering pipeline (segmentMathLine + classifySubQuestion +
 * detectGeoContext) on real generated paper diagnostic packets across ALL tracks
 * (1AP–3AS), catching bidi corruption, mangled compare boxes, bogus SVGs, wrong
 * geometry boards, and missing-graph leaks BEFORE any PDF is exported.
 *
 * Usage:
 *   npx tsx scripts/verify_paper_rendering.ts
 *   npx tsx scripts/verify_paper_rendering.ts --track=1AS-ST
 */
import {
  generatePaperDiagnosticPacket,
  getEducatorRawDiagnosticDataset,
  getPublicDiagnosticCatalog,
  isPublishedQAGate,
} from '../server/diagnosticEngine.js';
import { segmentMathLine } from '../src/lib/mathSegment.ts';
import { classifySubQuestion } from '../src/lib/subQuestionClassifier.ts';
import { detectGeoContext, hasRenderableGeoVisual } from '../src/components/GeoGraphFigure.tsx';
import { parseExamStatement } from '../src/lib/examLineFormatter.ts';

interface Violation {
  track: string;
  itemId: string;
  rule: string;
  detail: string;
  snippet: string;
}

const MISSING_GRAPH_RE =
  /بالاعتماد\s+على\s+(?:التمثيل\s+البياني|المنحنى|الشكل\s+المقابل)|بقراءة\s+بيانية|المنحنى\s+المقابل|التمثيل\s+البياني\s+المقابل|الجدول\s+المقابل|انطلاقاً\s+من\s+(?:التمثيل\s+البياني|المنحنى|الشكل)/;

const JUSTIFICATION_RE =
  /مع\s+التعليل|علّل|علل|برّر|برر|مع\s+التبرير|باتجاه\s+تغير|باستعمال\s+اتجاه/;

const UNIT_CIRCLE_TRIG_RE =
  /المجال\s*\[|عدداً?\s+حقيقياً?|الدائرة\s+المثلثية|π\/|راديان|cos\(x\)|sin\(x\)|tan\(x\)/;

const PURE_EUCLIDEAN_RE =
  /دائرة|قطرها|نصف\s+قطرها|مثلث|متوازي\s+أضلاع|مستطيل|مربع|زاوية|منصف|محور\s+قطعة/;

const COORD_CONTEXT_RE =
  /معلم|إحداثي|فاصلة|ترتيبة|منحنى|بيانياً|دالة|\(\s*[+\-−]?\d+(?:[.,]\d+)?\s*[;؛]\s*[+\-−]?\d+(?:[.,]\d+)?\s*\)/;

function checkPrompt(
  track: string,
  itemId: string,
  promptAr: string,
  domainCode: string,
  domainAr: string,
  hasCanonicalSvg: boolean,
  violations: Violation[]
) {
  const short = promptAr.replace(/\s+/g, ' ').slice(0, 110);

  // R1: Absolute value pipe |...| must NEVER be split across text & math segments or have unbalanced | in a segment
  for (const line of promptAr.split(/\n+/)) {
    if (!line.includes('|')) continue;
    const segs = segmentMathLine(line);
    for (const seg of segs) {
      const pipeCount = (seg.v.match(/\|/g) || []).length;
      if (pipeCount === 0) continue;
      if (seg.t !== 'math' || pipeCount % 2 !== 0) {
        violations.push({
          track,
          itemId,
          rule: 'R1_ABS_VALUE_BIDI_SPLIT',
          detail: `Pipe expression split into ${seg.t} segment "${seg.v}" (${pipeCount} pipe(s))`,
          snippet: line.slice(0, 110),
        });
        break;
      }
    }
  }

  // R2: Domain/curve symbols (Df, Dg, Cf, Cg) must NEVER be split into Arabic text when adjacent to math
  for (const line of promptAr.split(/\n+/)) {
    if (!/\b[DC][fgh]\b/.test(line)) continue;
    const segs = segmentMathLine(line);
    for (const seg of segs) {
      if (seg.t === 'text' && /\b[DC][fgh]\b/.test(seg.v)) {
        violations.push({
          track,
          itemId,
          rule: 'R2_DOMAIN_SYMBOL_SPLIT',
          detail: `Domain/curve symbol leaked into RTL text segment "${seg.v}"`,
          snippet: line.slice(0, 110),
        });
      }
    }
  }

  // R9: No unmatched outer Arabic parentheses trapped inside a math segment (excluding rays like [AB))
  for (const line of promptAr.split(/\n+/)) {
    if (!line.includes('(') && !line.includes(')')) continue;
    const segs = segmentMathLine(line);
    for (const seg of segs) {
      if (seg.t !== 'math') continue;
      if (/\[[A-Za-z][A-Za-z0-9'′]{1,2}\)$/.test(seg.v)) continue;
      const opens = (seg.v.match(/\(/g) || []).length;
      const closes = (seg.v.match(/\)/g) || []).length;
      if ((seg.v.startsWith('(') && opens > closes) || (seg.v.endsWith(')') && closes > opens)) {
        violations.push({
          track,
          itemId,
          rule: 'R9_UNMATCHED_OUTER_PAREN_IN_MATH',
          detail: `Unmatched outer parenthesis trapped in LTR math segment "${seg.v}"`,
          snippet: line.slice(0, 110),
        });
        break;
      }
    }
  }

  // R7: No bogus right_triangle SVG on unit-circle / real-number trigonometry
  const geo = detectGeoContext(promptAr, domainCode, false);
  if (
    geo.schematic === 'right_triangle' &&
    UNIT_CIRCLE_TRIG_RE.test(promptAr) &&
    !/مثلث|قائم\s+في|\b[A-Z]{3}\b/.test(promptAr)
  ) {
    violations.push({
      track,
      itemId,
      rule: 'R7_BOGUS_TRIG_TRIANGLE',
      detail: `Procedural right_triangle triggered on unit-circle/real-number trig prompt`,
      snippet: short,
    });
  }

  // R8: Missing-graph / reading-from-absent-figure leak
  if (MISSING_GRAPH_RE.test(promptAr) && !hasCanonicalSvg && !hasRenderableGeoVisual(geo)) {
    violations.push({
      track,
      itemId,
      rule: 'R8_MISSING_GRAPH_LEAK',
      detail: `Prompt references an external graph/figure/table with no renderable visual`,
      snippet: short,
    });
  }

  // Parse into sub-questions just like PaperDiagnosticSheet does
  const parsed = parseExamStatement(promptAr);
  const sharedIntro = parsed
    .filter((l) => l.kind === 'context')
    .map((l) => l.text)
    .join(' ');
  const subLines = parsed.filter((l) => l.kind === 'question' || l.kind === 'subquestion');
  const targets = subLines.length > 0 ? subLines.map((l) => l.text) : [promptAr];

  for (const subText of targets) {
    const cls = classifySubQuestion({
      subText,
      sharedIntro,
      fullExerciseText: promptAr,
      domainAr,
      track,
    });

    // R4: No bare compare box when justification/proof is requested
    if (
      cls.primitive === 'select_order' &&
      cls.selectConfig?.mode === 'compare' &&
      JUSTIFICATION_RE.test(subText)
    ) {
      violations.push({
        track,
        itemId,
        rule: 'R4_COMPARE_ON_JUSTIFICATION',
        detail: `Bare compare box selected for a prompt requiring justification/proof`,
        snippet: subText.slice(0, 110),
      });
    }

    // R5: No truncated decimal-comma compare operands
    if (cls.primitive === 'select_order' && cls.selectConfig?.mode === 'compare' && cls.selectConfig.pairs) {
      for (const p of cls.selectConfig.pairs) {
        if (!p.left.trim() || !p.right.trim()) {
          violations.push({
            track,
            itemId,
            rule: 'R5_EMPTY_COMPARE_PAIR',
            detail: `Empty compare pair operand: "${p.left}" vs "${p.right}"`,
            snippet: subText.slice(0, 110),
          });
        }
        // Check if either operand was truncated before a decimal comma in the source text (e.g. "1/4" when text has "1/4,5")
        const escLeft = p.left.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const escRight = p.right.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        if (
          (p.left !== 'الطرف الأول' && new RegExp(`${escLeft}[.,]\\d`).test(subText)) ||
          (p.right !== 'الطرف الثاني' && new RegExp(`${escRight}[.,]\\d`).test(subText))
        ) {
          violations.push({
            track,
            itemId,
            rule: 'R5_TRUNCATED_COMPARE_OPERAND',
            detail: `Truncated decimal operand in compare pair: "${p.left}" vs "${p.right}"`,
            snippet: subText.slice(0, 110),
          });
        }
      }
    }

    // R6: No Cartesian plane on pure Euclidean geometry constructions
    const combined = `${sharedIntro} ${subText}`;
    if (
      cls.primitive === 'direct_svg' &&
      cls.workspaceProfile.recommendedBoard === 'plane' &&
      PURE_EUCLIDEAN_RE.test(combined) &&
      !COORD_CONTEXT_RE.test(combined)
    ) {
      violations.push({
        track,
        itemId,
        rule: 'R6_CARTESIAN_ON_EUCLIDEAN',
        detail: `Cartesian (O; x, y) board assigned to pure Euclidean geometry construction`,
        snippet: subText.slice(0, 110),
      });
    }
  }
}

function runUnitRegressionAssertions(): string[] {
  const failures: string[] = [];

  // 1. Pipe absolute value expressions must stay intact in a single math segment
  for (const expr of [
    'حل المعادلة |x - 3| = 5 والمتراجحة |x + 2| ≤ 4.',
    'ترجم إلى حصر: |x - c| ≤ r',
  ]) {
    const segs = segmentMathLine(expr);
    const bad = segs.find((s) => s.v.includes('|') && (s.t !== 'math' || (s.v.match(/\|/g) || []).length % 2 !== 0));
    if (bad) failures.push(`Unit R1 failed on "${expr}": bad segment ${JSON.stringify(bad)}`);
  }

  // 2. Compare + justification must NOT become a bare compare box
  const justPrompt = 'قارن بين (-3,4)² و (-2,9)² ثم بين 1/3,2 و 1/4,5 مع التعليل باتجاه تغير الدالة المرجعية.';
  const clsJust = classifySubQuestion({ subText: justPrompt, track: '1AS-ST' });
  if (clsJust.primitive === 'select_order' && clsJust.selectConfig?.mode === 'compare') {
    failures.push(`Unit R4 failed: bare compare box chosen for justification prompt`);
  }

  // 3. Pure compare with decimal-comma fractions must extract full intact operands
  const pureCmp = 'قارن بين 1/3,2 و 1/4,5';
  const clsCmp = classifySubQuestion({ subText: pureCmp, track: '1AS-ST' });
  const pair0 = clsCmp.selectConfig?.pairs?.[0];
  if (!pair0 || pair0.left !== '1/3,2' || pair0.right !== '1/4,5') {
    failures.push(`Unit R5 failed: expected (1/3,2 vs 1/4,5), got ${JSON.stringify(pair0)}`);
  }

  // 4. Unit-circle cos(x)/sin(x) must NOT draw a right_triangle
  const trigPrompt = 'ليكن x عدداً حقيقياً من المجال [0 ; π/2] حيث cos(x) = 3/5، احسب القيمة المضبوطة لـ sin(x).';
  const geoTrig = detectGeoContext(trigPrompt);
  if (geoTrig.schematic === 'right_triangle') {
    failures.push(`Unit R7 failed: right_triangle triggered on unit-circle trig prompt`);
  }

  // 5. Set symbols (N, Z, D, Q, R) normalized to blackboard bold & outer Arabic parens stay in RTL text
  const setPrompt = 'بسّط كل عدد مما يلي ثم عيّن أصغر مجموعة عددية (من بين N ، Z ، D ، Q ، R) ينتمي إليها:';
  const setSegs = segmentMathLine(setPrompt);
  const mathVals = setSegs.filter((s) => s.t === 'math').map((s) => s.v);
  if (!mathVals.includes('ℕ') || !mathVals.includes('ℝ')) {
    failures.push(`Unit R9a failed: expected ℕ..ℝ blackboard bold set symbols, got ${JSON.stringify(mathVals)}`);
  }
  if (setSegs.some((s) => s.t === 'math' && (s.v.includes('(') || s.v.includes(')')))) {
    failures.push(`Unit R9b failed: outer Arabic parenthesis trapped in math segment: ${JSON.stringify(setSegs)}`);
  }

  // 6. Givens (المعطيات) and request (المطلوب) must be separated onto distinct lines
  const grPrompt = 'ليكن x عدداً حقيقياً من المجال [0 ; π/2] حيث cos(x) = 3/5، احسب القيمة المضبوطة لـ sin(x).';
  const grLines = parseExamStatement(grPrompt);
  if (grLines.length < 2 || grLines[0].kind !== 'context' || grLines[1].kind !== 'question') {
    failures.push(`Unit R10 failed: expected givens(context) + request(question) on separate lines, got ${JSON.stringify(grLines)}`);
  }

  return failures;
}

function main() {
  const args = process.argv.slice(2);
  const trackArg = args.find((a) => a.startsWith('--track='))?.split('=')[1];
  const unitFailures = runUnitRegressionAssertions();
  if (unitFailures.length > 0) {
    console.error('FAIL: Unit regression assertions failed:\n  ' + unitFailures.join('\n  '));
    process.exit(1);
  }

  const catalog = getPublicDiagnosticCatalog();
  const tracks = trackArg
    ? [trackArg]
    : catalog.tracks.map((t: { track: string }) => t.track);

  const violations: Violation[] = [];
  let totalItemsChecked = 0;

  for (const track of tracks) {
    // Test 2 paper packets per track
    for (let runIdx = 0; runIdx < 2; runIdx++) {
      const packet = generatePaperDiagnosticPacket({
        track,
        scope: 'full',
        packetMode: 'diagnostic',
      });
      for (const item of packet.studentItems) {
        totalItemsChecked++;
        checkPrompt(
          track,
          `Q${item.questionNumber}:${item.titleAr.slice(0, 24)}`,
          item.statementAr,
          '',
          item.domainAr || '',
          Boolean(item.figureSvg),
          violations
        );
      }
    }
  }

  // Also scan EVERY published step in diagnostic_runner.json across all selected tracks
  const rawDataset = getEducatorRawDiagnosticDataset();
  const domainBySkill = new Map(
    rawDataset.diagnosticMaster.map((s) => [s.skillId, { domainCode: s.domainCode, domainAr: s.domainAr }])
  );
  let totalStepsScanned = 0;
  for (const st of rawDataset.realExamDiagnosticBank) {
    if (trackArg && st.track !== trackArg) continue;
    if (!isPublishedQAGate(st.qaGate)) continue;
    totalStepsScanned++;
    const dom = domainBySkill.get(st.skillId);
    checkPrompt(
      st.track,
      st.stepId || st.skillId,
      st.statementAr || '',
      dom?.domainCode || '',
      dom?.domainAr || '',
      Boolean(st.hasFigure),
      violations
    );
  }

  console.log(
    `\nQED Paper Rendering & Pedagogical Gate — ${tracks.length} tracks, ${totalItemsChecked} generated packet items + ${totalStepsScanned} published steps checked.`
  );
  if (violations.length === 0) {
    console.log('PASS: 0 rendering / bidi / classifier / SVG violations across all tested tracks.\n');
    process.exit(0);
  }

  // Deduplicate identical (track, itemId, rule) across seeds
  const seen = new Set<string>();
  const unique = violations.filter((v) => {
    const k = `${v.track}|${v.itemId}|${v.rule}|${v.detail}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });

  console.error(`FAIL: ${unique.length} unique violation(s) detected:\n`);
  for (const v of unique) {
    console.error(`  [${v.rule}] ${v.track} / ${v.itemId}`);
    console.error(`    Detail : ${v.detail}`);
    console.error(`    Snippet: ${v.snippet}`);
  }
  console.error('');
  process.exit(1);
}

main();

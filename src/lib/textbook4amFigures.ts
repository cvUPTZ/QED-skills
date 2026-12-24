// ============================================================================
// QED — Canonical 4AM Verified Vector Figures (Print-Ready Monochrome SVGs)
// Grounded in the Algerian 4AM Digital Textbook (Chapters 9–10) & BEM Exams.
// Every figure declares its exact `vertices` list for Stage 3 QC Gate auditing:
//   - ZERO duplicate vertex labels
//   - ZERO invented/phantom vertices absent from the statement
//   - Crisp monochrome archival ink (#000000) for screen + A4 print/PDF
// ============================================================================

export interface CanonicalGeoFigure {
  figureId: string;
  exerciseIds: string[];
  titleAr: string;
  textbookRefAr: string;
  vertices: string[];
  captionAr: string;
  svg: string;
}

const FONT = "STIX Two Text, Georgia, 'Times New Roman', serif";

const CANONICAL_4AM_FIGURES: CanonicalGeoFigure[] = [
  {
    figureId: 'FIG-4AM-GAS-M22-E05',
    exerciseIds: ['DZ-4AM-T1-M22-E05', 'BEM-4AM-SITUATION-GAS'],
    titleAr: 'مسارا محطتي الغاز D و S نحو المتوسطة E (طالس + النسب المثلثية)',
    textbookRefAr: 'الباب 9 ص 110 · الباب 10 ص 122',
    vertices: ['D', 'F', 'H', 'E', 'S', 'M', 'N'],
    captionAr: 'الشكل غير مرسوم بالأطوال الحقيقية — المثلث HFD قائم في F و (NS) ∥ (EH)',
    svg: `<svg viewBox="0 0 540 245" width="100%" direction="ltr" style="direction:ltr;unicode-bidi:isolate;max-width:520px;margin:0 auto;display:block" xmlns="http://www.w3.org/2000/svg">
  <rect x="0" y="0" width="540" height="245" fill="#FFFFFF"/>
  <!-- Right triangle HFD (right angle at F) -->
  <!-- D(68,186), F(68,78), H(216,78) -->
  <polygon points="68,186 68,78 216,78" fill="none" stroke="#000000" stroke-width="1.5" stroke-linejoin="round"/>
  <!-- Right angle square at F(68,78) -->
  <polyline points="68,91 81,91 81,78" fill="none" stroke="#000000" stroke-width="1.1"/>
  <!-- Angle 50 deg arc at D(68,186) between DF(up) and DH(to 216,78) -->
  <path d="M 68,158 A 28,28 0 0,1 90,169" fill="none" stroke="#000000" stroke-width="1.15"/>
  <text x="86" y="152" font-family="${FONT}" font-size="12" fill="#000000">50°</text>

  <!-- Thales triangle MHE: M(476,78), H(216,78), E(276,204) -->
  <!-- S on [MH] at (368,78), N on [ME] at (393,130.5) so (NS) // (EH) -->
  <line x1="216" y1="78" x2="476" y2="78" stroke="#000000" stroke-width="1.5"/>
  <line x1="216" y1="78" x2="276" y2="204" stroke="#000000" stroke-width="1.5"/>
  <line x1="276" y1="204" x2="476" y2="78" stroke="#000000" stroke-width="1.5"/>
  <!-- Parallel segment NS -->
  <line x1="368" y1="78" x2="393" y2="130.5" stroke="#000000" stroke-width="1.45"/>

  <!-- Parallel double-tick marks on EH and NS -->
  <line x1="241" y1="139" x2="251" y2="135" stroke="#000000" stroke-width="1.1"/>
  <line x1="244" y1="145" x2="254" y2="141" stroke="#000000" stroke-width="1.1"/>
  <line x1="376" y1="103" x2="386" y2="99" stroke="#000000" stroke-width="1.1"/>
  <line x1="379" y1="109" x2="389" y2="105" stroke="#000000" stroke-width="1.1"/>

  <!-- Vertex dots -->
  <circle cx="68" cy="186" r="2.6" fill="#000000"/>
  <circle cx="68" cy="78" r="2.6" fill="#000000"/>
  <circle cx="216" cy="78" r="2.6" fill="#000000"/>
  <circle cx="276" cy="204" r="2.6" fill="#000000"/>
  <circle cx="368" cy="78" r="2.6" fill="#000000"/>
  <circle cx="476" cy="78" r="2.6" fill="#000000"/>
  <circle cx="393" cy="130.5" r="2.6" fill="#000000"/>

  <!-- Vertex labels (7 unique vertices: D, F, H, E, S, M, N) -->
  <text x="51" y="198" font-family="${FONT}" font-style="italic" font-weight="700" font-size="15" fill="#000000">D</text>
  <text x="53" y="71" font-family="${FONT}" font-style="italic" font-weight="700" font-size="15" fill="#000000">F</text>
  <text x="210" y="65" font-family="${FONT}" font-style="italic" font-weight="700" font-size="15" fill="#000000">H</text>
  <text x="270" y="224" font-family="${FONT}" font-style="italic" font-weight="700" font-size="15" fill="#000000">E</text>
  <text x="364" y="65" font-family="${FONT}" font-style="italic" font-weight="700" font-size="15" fill="#000000">S</text>
  <text x="484" y="83" font-family="${FONT}" font-style="italic" font-weight="700" font-size="15" fill="#000000">M</text>
  <text x="401" y="143" font-family="${FONT}" font-style="italic" font-weight="700" font-size="15" fill="#000000">N</text>

  <!-- Dimension annotations -->
  <text x="150" y="146" font-family="${FONT}" font-size="12" fill="#000000">12 km</text>
  <text x="276" y="69" font-family="${FONT}" font-size="12" fill="#000000">25 km</text>
  <text x="404" y="69" font-family="${FONT}" font-size="12" fill="#000000">18 km</text>
  <text x="434" y="122" font-family="${FONT}" font-size="12" fill="#000000">15 km</text>
  <text x="328" y="114" font-family="${FONT}" font-size="12" fill="#000000">10 km</text>

  <!-- Subtle legend for parallel relation -->
  <text x="18" y="232" font-family="${FONT}" font-size="11.5" fill="#333333">(NS) ∥ (EH)</text>
</svg>`,
  },
  {
    figureId: 'FIG-4AM-RECT-M12-E05',
    exerciseIds: ['DZ-4AM-T1-M12-E05', 'BEM-4AM-SITUATION-RECT'],
    titleAr: 'المستطيل ABCD والمثلث المجاور SMB (النسب المثلثية + طالس)',
    textbookRefAr: 'الباب 9 ص 111 · الباب 10 ص 123',
    vertices: ['A', 'B', 'C', 'D', 'S', 'L', 'M'],
    captionAr: 'الشكل غير مرسوم بالأطوال الحقيقية — ABCD مستطيل، L ∈ [AD]، S ∈ [AB]، والنقط L، S، M في استقامية',
    svg: `<svg viewBox="0 0 540 250" width="100%" direction="ltr" style="direction:ltr;unicode-bidi:isolate;max-width:520px;margin:0 auto;display:block" xmlns="http://www.w3.org/2000/svg">
  <rect x="0" y="0" width="540" height="250" fill="#FFFFFF"/>
  <!-- Rectangle ABCD: A(70,115), B(360,115), C(360,222), D(70,222) -->
  <rect x="70" y="115" width="290" height="107" fill="none" stroke="#000000" stroke-width="1.5"/>
  <!-- Right angles at A, B, C, D -->
  <polyline points="70,126 81,126 81,115" fill="none" stroke="#000000" stroke-width="1"/>
  <polyline points="349,115 349,126 360,126" fill="none" stroke="#000000" stroke-width="1"/>
  <polyline points="349,222 349,211 360,211" fill="none" stroke="#000000" stroke-width="1"/>
  <polyline points="70,211 81,211 81,222" fill="none" stroke="#000000" stroke-width="1"/>
  <!-- Right angle at B outside for triangle SMB -->
  <polyline points="349,115 349,104 360,104" fill="none" stroke="#000000" stroke-width="1"/>

  <!-- Diagonal BD inside rectangle -->
  <line x1="360" y1="115" x2="70" y2="222" stroke="#000000" stroke-width="1" stroke-dasharray="4,3"/>

  <!-- S on [AB] at (140,115), L on [AD] at (70,152) -->
  <!-- Collinear line L(70,152) -> S(140,115) -> M(360,28) on line (BC) extended upward! -->
  <!-- Wait: slope (115-152)/(140-70) = -37/70 = -0.5286; at x=360, y = 115 - 0.5286*(220) = -1.3 -> adjust L to (70,145) => slope -30/70 = -0.4286, at x=360: y = 115 - 0.4286*220 = 20.7 -->
  <line x1="70" y1="145" x2="360" y2="21" stroke="#000000" stroke-width="1.5"/>
  <!-- Segment MB extending [CB) upward from B(360,115) to M(360,21) -->
  <line x1="360" y1="115" x2="360" y2="21" stroke="#000000" stroke-width="1.5"/>

  <!-- Angle 38 deg arc at S(140,115) between SA(left) and SL(down-left) -->
  <path d="M 114,115 A 26,26 0 0,0 117,125" fill="none" stroke="#000000" stroke-width="1.15"/>
  <text x="90" y="131" font-family="${FONT}" font-size="11.5" fill="#000000">38°</text>

  <!-- Vertex dots -->
  <circle cx="70" cy="115" r="2.6" fill="#000000"/>
  <circle cx="360" cy="115" r="2.6" fill="#000000"/>
  <circle cx="360" cy="222" r="2.6" fill="#000000"/>
  <circle cx="70" cy="222" r="2.6" fill="#000000"/>
  <circle cx="140" cy="115" r="2.6" fill="#000000"/>
  <circle cx="70" cy="145" r="2.6" fill="#000000"/>
  <circle cx="360" cy="21" r="2.6" fill="#000000"/>

  <!-- Vertex labels (7 unique vertices: A, B, C, D, S, L, M — ZERO duplicate B) -->
  <text x="53" y="112" font-family="${FONT}" font-style="italic" font-weight="700" font-size="15" fill="#000000">A</text>
  <text x="369" y="120" font-family="${FONT}" font-style="italic" font-weight="700" font-size="15" fill="#000000">B</text>
  <text x="369" y="230" font-family="${FONT}" font-style="italic" font-weight="700" font-size="15" fill="#000000">C</text>
  <text x="52" y="232" font-family="${FONT}" font-style="italic" font-weight="700" font-size="15" fill="#000000">D</text>
  <text x="136" y="104" font-family="${FONT}" font-style="italic" font-weight="700" font-size="15" fill="#000000">S</text>
  <text x="53" y="151" font-family="${FONT}" font-style="italic" font-weight="700" font-size="15" fill="#000000">L</text>
  <text x="369" y="26" font-family="${FONT}" font-style="italic" font-weight="700" font-size="15" fill="#000000">M</text>

  <!-- Dimensions -->
  <text x="86" y="108" font-family="${FONT}" font-size="11.5" fill="#000000">150 m</text>
  <text x="234" y="108" font-family="${FONT}" font-size="11.5" fill="#000000">640 m</text>
  <text x="200" y="238" font-family="${FONT}" font-size="11.5" fill="#000000">AB = 790 m</text>
  <text x="16" y="186" font-family="${FONT}" font-size="11.5" fill="#000000">580 m</text>
</svg>`,
  },
  {
    figureId: 'FIG-4AM-TB-CH09-THALES',
    exerciseIds: ['BEM-4AM-EX04-THALES', 'DZ-4AM-T1-M08-E03'],
    titleAr: 'مثلث RST وخاصية طالس (الباب 9 — الكتاب المدرسي 4AM)',
    textbookRefAr: 'الباب 9 · ص 110 (خاصية طالس وعكسها)',
    vertices: ['R', 'S', 'T', 'E', 'F'],
    captionAr: 'الشكل غير مرسوم بالأطوال الحقيقية — E ∈ [RS]، F ∈ [RT] و (EF) ∥ (ST)',
    svg: `<svg viewBox="0 0 420 205" width="100%" direction="ltr" style="direction:ltr;unicode-bidi:isolate;max-width:400px;margin:0 auto;display:block" xmlns="http://www.w3.org/2000/svg">
  <rect x="0" y="0" width="420" height="205" fill="#FFFFFF"/>
  <!-- Triangle R(205,28), S(82,175), T(338,175) -->
  <polygon points="205,28 82,175 338,175" fill="none" stroke="#000000" stroke-width="1.5" stroke-linejoin="round"/>
  <!-- E on [RS] at 1/3: (164,77), F on [RT] at 1/3: (249.3,77) -->
  <line x1="164" y1="77" x2="249.3" y2="77" stroke="#000000" stroke-width="1.45"/>
  <!-- Parallel chevron marks -->
  <polyline points="203,73 209,77 203,81" fill="none" stroke="#000000" stroke-width="1.15"/>
  <polyline points="207,171 213,175 207,179" fill="none" stroke="#000000" stroke-width="1.15"/>
  <!-- Dots -->
  <circle cx="205" cy="28" r="2.5" fill="#000000"/>
  <circle cx="82" cy="175" r="2.5" fill="#000000"/>
  <circle cx="338" cy="175" r="2.5" fill="#000000"/>
  <circle cx="164" cy="77" r="2.5" fill="#000000"/>
  <circle cx="249.3" cy="77" r="2.5" fill="#000000"/>
  <!-- Labels -->
  <text x="200" y="20" font-family="${FONT}" font-style="italic" font-weight="700" font-size="15" fill="#000000">R</text>
  <text x="64" y="185" font-family="${FONT}" font-style="italic" font-weight="700" font-size="15" fill="#000000">S</text>
  <text x="346" y="185" font-family="${FONT}" font-style="italic" font-weight="700" font-size="15" fill="#000000">T</text>
  <text x="146" y="80" font-family="${FONT}" font-style="italic" font-weight="700" font-size="15" fill="#000000">E</text>
  <text x="257" y="80" font-family="${FONT}" font-style="italic" font-weight="700" font-size="15" fill="#000000">F</text>
  <!-- Lengths -->
  <text x="155" y="50" font-family="${FONT}" font-size="12" fill="#000000">2 cm</text>
  <text x="195" y="193" font-family="${FONT}" font-size="12" fill="#000000">9 cm</text>
  <text x="18" y="24" font-family="${FONT}" font-size="11.5" fill="#333333">(EF) ∥ (ST)</text>
</svg>`,
  },
  {
    figureId: 'FIG-4AM-TB-CH10-TRIG',
    exerciseIds: ['BEM-4AM-EX04-TRIG', 'DZ-4AM-T1-M20-E03'],
    titleAr: 'مثلث قائم RST وحساب النسب المثلثية (الباب 10 — الكتاب المدرسي 4AM)',
    textbookRefAr: 'الباب 10 · ص 122 (النسب المثلثية في المثلث القائم)',
    vertices: ['R', 'S', 'T'],
    captionAr: 'المثلث RST قائم في S حيث RT = 6 cm',
    svg: `<svg viewBox="0 0 380 185" width="100%" direction="ltr" style="direction:ltr;unicode-bidi:isolate;max-width:360px;margin:0 auto;display:block" xmlns="http://www.w3.org/2000/svg">
  <rect x="0" y="0" width="380" height="185" fill="#FFFFFF"/>
  <!-- Right triangle S(88,150), T(88,38), R(302,150) -->
  <polygon points="88,150 88,38 302,150" fill="none" stroke="#000000" stroke-width="1.5" stroke-linejoin="round"/>
  <!-- Right angle at S -->
  <polyline points="88,136 102,136 102,150" fill="none" stroke="#000000" stroke-width="1.15"/>
  <!-- Angle arc at R -->
  <path d="M 272,150 A 30,30 0 0,1 275.5,136" fill="none" stroke="#000000" stroke-width="1.15"/>
  <!-- Dots -->
  <circle cx="88" cy="150" r="2.5" fill="#000000"/>
  <circle cx="88" cy="38" r="2.5" fill="#000000"/>
  <circle cx="302" cy="150" r="2.5" fill="#000000"/>
  <!-- Labels -->
  <text x="72" y="162" font-family="${FONT}" font-style="italic" font-weight="700" font-size="15" fill="#000000">S</text>
  <text x="73" y="34" font-family="${FONT}" font-style="italic" font-weight="700" font-size="15" fill="#000000">T</text>
  <text x="310" y="158" font-family="${FONT}" font-style="italic" font-weight="700" font-size="15" fill="#000000">R</text>
  <text x="200" y="84" font-family="${FONT}" font-size="12.5" fill="#000000">6 cm</text>
  <text x="64" y="100" font-family="${FONT}" font-size="12.5" fill="#000000">?</text>
</svg>`,
  },
];

const FIGURE_BY_EXERCISE_ID = new Map<string, CanonicalGeoFigure>();
for (const fig of CANONICAL_4AM_FIGURES) {
  for (const exId of fig.exerciseIds) {
    FIGURE_BY_EXERCISE_ID.set(exId, fig);
  }
}

export function getCanonical4amFigure(
  exerciseId?: string | null,
  statementAr?: string
): CanonicalGeoFigure | null {
  if (exerciseId && FIGURE_BY_EXERCISE_ID.has(exerciseId)) {
    return FIGURE_BY_EXERCISE_ID.get(exerciseId) ?? null;
  }
  const st = statementAr || '';
  if (st.includes('محطتان للغاز') && st.includes('DH = 12 km')) {
    return FIGURE_BY_EXERCISE_ID.get('DZ-4AM-T1-M22-E05') ?? null;
  }
  if (st.includes('AB = 790 m') && st.includes('AD = 580 m') && st.includes('AS = 150 m')) {
    return FIGURE_BY_EXERCISE_ID.get('DZ-4AM-T1-M12-E05') ?? null;
  }
  return null;
}

export interface SvgVertexAuditResult {
  ok: boolean;
  svgVertices: string[];
  duplicateVertices: string[];
  inventedVertices: string[];
}

const EXCLUDED_UPPER_TOKENS = new Set([
  'DA', 'CM', 'MM', 'KM', 'DM', 'HM', 'ML', 'CL', 'DL', 'HL', 'KG', 'MG',
  'PGCD', 'PPCM', 'TVI', 'BAC', 'BEM', 'ONPS', 'COS', 'SIN', 'TAN', 'II', 'III', 'IV',
]);

/**
 * Stage 3 QC Gate — Deterministic SVG Vertex Coherence Auditor.
 * Extracts single-letter italic/bold vertex <text> nodes from an SVG and checks:
 *   1. ZERO duplicated vertex labels (e.g. two `B`s on the same triangle)
 *   2. ZERO invented/phantom vertices absent from `statementAr`
 */
export function auditSvgVertexCoherence(
  svg: string,
  statementAr: string
): SvgVertexAuditResult {
  const vertexMatches = Array.from(
    svg.matchAll(/<text[^>]*font-style="italic"[^>]*>\s*([A-Z])\s*<\/text>/g)
  );
  const svgVertices = vertexMatches.map((m) => m[1]);
  const counts = new Map<string, number>();
  for (const v of svgVertices) {
    counts.set(v, (counts.get(v) || 0) + 1);
  }
  const duplicateVertices = Array.from(counts.entries())
    .filter(([, c]) => c > 1)
    .map(([v]) => v);

  const promptPoints = new Set(
    (statementAr.match(/\b[A-Z]{1,4}\b/g) || [])
      .filter((w) => !EXCLUDED_UPPER_TOKENS.has(w))
      .flatMap((w) => w.split(''))
  );

  const inventedVertices =
    promptPoints.size >= 2
      ? Array.from(new Set(svgVertices)).filter((v) => !promptPoints.has(v))
      : [];

  return {
    ok: duplicateVertices.length === 0 && inventedVertices.length === 0,
    svgVertices,
    duplicateVertices,
    inventedVertices,
  };
}

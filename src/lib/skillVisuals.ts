import {
  DOMAIN_META,
  GRADE_INDEX,
  GRADES_META,
  NODE_BY_ID,
  PREREQS_MAP,
  SkillNode,
  UNLOCKS_MAP,
  getNodeActivities,
  getNodeSteps,
  getSkillAncestors,
  getSkillDescendants,
} from './curriculum';

export type VisualAct = 'meaning' | 'misconception' | 'path';

function esc(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function vShort(str: string, max = 20): string {
  const s = String(str).trim();
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

function vWrap2(str: string, max = 44): string[] {
  const words = String(str).trim().split(/\s+/);
  const l1: string[] = [];
  const l2: string[] = [];
  for (const w of words) {
    if ((l1.join(' ') + ' ' + w).trim().length <= max && l2.length === 0) {
      l1.push(w);
    } else {
      l2.push(w);
    }
  }
  let b = l2.join(' ');
  if (b.length > max + 4) b = `${b.slice(0, max + 2)}…`;
  return b ? [l1.join(' '), b] : [l1.join(' ')];
}

function vSphere(cx: number, cy: number, r: number, color: string): string {
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}" fill-opacity="0.92" stroke="var(--surface)" stroke-width="1.5"/>`;
}

function vOrbit(cx: number, cy: number, r: number, color: string): string {
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${color}" stroke-opacity="0.18" stroke-width="1.2" stroke-dasharray="4 4"/>`;
}

function gradeColor(grade: string): string {
  const found = GRADES_META.find((g) => g[0] === grade);
  return found ? found[2] : '#25788C';
}

function nodeAccent(node: SkillNode): string {
  return DOMAIN_META[node.d]?.colorLight ?? '#25788C';
}

/**
 * Act 1: Real Concept-Aware Mathematical Visual Explainer.
 * Inspects each skill's exact Arabic title, description, grade, and domain
 * to render one of 16 bespoke mathematical diagrams (ten-frame, place-value table,
 * number-line jumps, multiplication array, fraction bar, decimal shift,
 * algebraic curve & tangent, complex plane/circle, parallel & perpendicular,
 * right-triangle/Pythagoras, angles, symmetry, coordinate grid, clock/duration,
 * unit conversion table, measurement ruler, proportion table, bar chart).
 */
export function buildMeaningSvg(node: SkillNode): string {
  const c = nodeAccent(node);
  const txt = `${node.name} ${node.desc}`;
  const dm = node.d;
  const ink = 'var(--ink)';
  const mut = 'var(--mut)';
  const bd = 'var(--bd)';
  const ok = 'var(--qed-ok)';

  // 1. Place value table (المراتب / الآلاف / الملايين / تفكيك)
  if (/مئات|آلاف|ملايين|تفكيك|رتبة|مرتبة|النظام العشري/.test(txt)) {
    const isBig = /ملايين|آلاف/.test(txt) || ['4AP', '5AP'].includes(node.g);
    const cols = isBig ? ['مئات الآلاف', 'عشرات الآلاف', 'آلاف', 'مئات', 'عشرات', 'وحدات'] : ['مئات', 'عشرات', 'وحدات'];
    const digits = isBig ? ['2', '9', '6', '4', '5', '0'] : ['4', '2', '7'];
    const w = Math.min(76, 380 / cols.length);
    const x0 = 230 - (cols.length * w) / 2;
    const cells = cols
      .map((lb, i) => {
        const x = x0 + i * w;
        const hi = i === 0 || i === cols.length - 2;
        return `<rect x="${x}" y="26" width="${w}" height="28" fill="none" stroke="${bd}" stroke-width="1.3"/>
        <text x="${x + w / 2}" y="44" text-anchor="middle" font-size="${isBig ? 9.5 : 11}" font-weight="600" fill="${mut}">${esc(lb)}</text>
        <rect x="${x}" y="54" width="${w}" height="44" fill="${hi ? c : 'none'}" fill-opacity="${hi ? 0.14 : 0}" stroke="${bd}" stroke-width="1.3"/>
        <text class="vpop" style="animation-delay:${i * 95}ms" x="${x + w / 2}" y="82" text-anchor="middle" font-size="18" font-weight="700" fill="${hi ? c : ink}" font-family="IBM Plex Mono,monospace">${digits[i]}</text>`;
      })
      .join('');
    const caption = isBig ? '296 450 = 296 × 1000 + 450' : '427 = 400 + 20 + 7';
    return `<svg viewBox="0 0 460 150">${cells}<text class="vfade" x="230" y="128" text-anchor="middle" font-size="11.5" font-weight="600" fill="${ok}" font-family="IBM Plex Mono,monospace">${caption}</text></svg>`;
  }

  // 2. Ten-frame counting (1AP / 2AP counting)
  if (/عدّ|كميات|أرقام|عشرات|تجميع|إحصاء عناصر/.test(txt)) {
    let cells = '';
    for (let i = 0; i < 10; i++) {
      const x = 105 + (i % 5) * 62;
      const y = 38 + Math.floor(i / 5) * 48;
      cells += `<rect x="${x - 21}" y="${y - 19}" width="42" height="38" rx="6" fill="none" stroke="${bd}" stroke-width="1.4"/>`;
      if (i < 7) {
        cells += `<g class="vpop" style="animation-delay:${i * 75}ms"><circle cx="${x}" cy="${y}" r="13" fill="${c}" fill-opacity="0.88"/><text x="${x}" y="${y + 4}" text-anchor="middle" font-size="11" font-weight="700" fill="#FFFFFF" font-family="IBM Plex Mono,monospace">${i + 1}</text></g>`;
      }
    }
    return `<svg viewBox="0 0 460 150">${cells}<path class="vdraw2" d="M84,122 H376" stroke="${c}" stroke-width="1.8" fill="none" opacity="0.65"/><text x="230" y="140" text-anchor="middle" font-size="11" fill="${mut}" font-family="IBM Plex Mono,monospace">7 + 3 = 10  ·  1 : 1</text></svg>`;
  }

  // 3. Fractions / Decimals / Ratios
  if (/كسر|عشري|نصف|ضعف|نسبة|مئوية|أعشار/.test(txt)) {
    if (/عشري|فاصلة|أعشار|0,1|10/.test(txt) && /ضرب|قسمة|إزاحة|تدوير/.test(txt)) {
      return `<svg viewBox="0 0 460 150">${vOrbit(230, 68, 60, c)}
        <text class="vpop" x="122" y="74" text-anchor="middle" font-size="22" font-weight="700" fill="${ink}" font-family="IBM Plex Mono,monospace">48,5</text>
        <path class="vdraw" d="M174,64 Q230,22 286,64" fill="none" stroke="${c}" stroke-width="2.4"/>
        <text class="vfade" x="230" y="38" text-anchor="middle" font-size="12" font-weight="700" fill="${c}" font-family="IBM Plex Mono,monospace">× 0,1</text>
        <text class="vpop" style="animation-delay:280ms" x="338" y="74" text-anchor="middle" font-size="23" font-weight="700" fill="${ok}" font-family="IBM Plex Mono,monospace">4,85</text>
        <text class="vfade" x="230" y="132" text-anchor="middle" font-size="11" fill="${mut}">إزاحة الفاصلة رتبة واحدة نحو اليسار</text></svg>`;
    }
    let segs = '';
    for (let i = 0; i < 5; i++) {
      const x = 68 + i * 65;
      const fill = i < 3;
      segs += `<rect class="vpop" style="animation-delay:${i * 80}ms" x="${x}" y="38" width="58" height="44" rx="5" fill="${fill ? c : 'none'}" fill-opacity="${fill ? 0.82 : 0}" stroke="${fill ? c : bd}" stroke-width="1.8"/>`;
    }
    return `<svg viewBox="0 0 460 150">${segs}<path class="vdraw2" d="M68,100 H256" stroke="${ok}" stroke-width="2.4" fill="none"/><text class="vfade" x="162" y="124" text-anchor="middle" font-size="13" font-weight="700" fill="${ok}" font-family="IBM Plex Mono,monospace">3 / 5 = 0.60 = 60%</text></svg>`;
  }

  // 4. Proportion table
  if (/تناسب|تناسبية|سلم|خريطة|سرعة/.test(txt)) {
    const r1 = [1, 3, 5];
    const r2 = [4, 12, 20];
    let g = '';
    for (let i = 0; i < 3; i++) {
      const x = 112 + i * 74;
      g += `<rect x="${x}" y="30" width="72" height="34" fill="none" stroke="${bd}" stroke-width="1.3"/>
      <text class="vpop" style="animation-delay:${i * 80}ms" x="${x + 36}" y="52" text-anchor="middle" font-size="14" font-weight="700" fill="${ink}" font-family="IBM Plex Mono,monospace">${r1[i]}</text>
      <rect x="${x}" y="64" width="72" height="34" fill="${c}" fill-opacity="0.12" stroke="${bd}" stroke-width="1.3"/>
      <text class="vpop" style="animation-delay:${180 + i * 80}ms" x="${x + 36}" y="86" text-anchor="middle" font-size="14" font-weight="700" fill="${ok}" font-family="IBM Plex Mono,monospace">${r2[i]}</text>`;
    }
    return `<svg viewBox="0 0 460 150">${g}<path class="vdraw2" d="M338,47 Q376,64 338,81" fill="none" stroke="${c}" stroke-width="2.2"/><text class="vfade" x="384" y="69" font-size="12.5" font-weight="700" fill="${c}" font-family="IBM Plex Mono,monospace">×4</text><text class="vfade" x="230" y="128" text-anchor="middle" font-size="11" fill="${mut}">معامل التناسبية ثابت بين السطرين</text></svg>`;
  }

  // 5. Multiplication / Division / PGCD / Primes
  if (/ضرب|جداء|قسمة|مضاعفات|قواسم|أولي|قاسم/.test(txt)) {
    let dots = '';
    for (let r = 0; r < 3; r++) {
      for (let k = 0; k < 4; k++) {
        const x = 148 + k * 54;
        const y = 34 + r * 36;
        dots += `<circle class="vpop" style="animation-delay:${(r * 4 + k) * 50}ms" cx="${x}" cy="${y}" r="10.5" fill="${c}" fill-opacity="0.86"/>`;
      }
    }
    return `<svg viewBox="0 0 460 150"><rect class="vdraw" x="122" y="16" width="216" height="106" rx="10" fill="none" stroke="${c}" stroke-opacity="0.45" stroke-width="1.5" stroke-dasharray="5 5"/>${dots}<text x="92" y="74" text-anchor="middle" font-size="13" font-weight="700" fill="${ink}" font-family="IBM Plex Mono,monospace">3</text><text x="230" y="142" text-anchor="middle" font-size="12" font-weight="700" fill="${mut}" font-family="IBM Plex Mono,monospace">3 × 4 = 12  ·  12 ÷ 4 = 3</text></svg>`;
  }

  // 6. Number line: Addition / Subtraction / Inequalities / Relative numbers
  if (/جمع|طرح|مقارنة|ترتيب|حصر|متمم|فروق|مجاميع|نسبي|متراجحة|مجال|قيمة مطلقة/.test(txt) && dm === 'NUM') {
    const isRel = /نسبي|متراجحة|مجال|قيمة مطلقة/.test(txt) || ['2AM', '3AM', '4AM', '1AS'].includes(node.g);
    let ticks = '';
    for (let i = 0; i <= 10; i++) {
      const x = 42 + i * 37.6;
      const val = isRel ? i - 5 : i;
      ticks += `<line x1="${x}" y1="90" x2="${x}" y2="102" stroke="${mut}" stroke-width="1.4"/><text x="${x}" y="120" text-anchor="middle" font-size="10.5" fill="${mut}" font-family="IBM Plex Mono,monospace">${val}</text>`;
    }
    if (/متراجحة|مجال/.test(txt)) {
      const x0 = 42 + 3 * 37.6; // -2
      return `<svg viewBox="0 0 460 150"><line class="vdraw" x1="34" y1="96" x2="426" y2="96" stroke="${ink}" stroke-width="2" opacity="0.65"/>${ticks}<line class="vdraw2" x1="${x0}" y1="96" x2="426" y2="96" stroke="${ok}" stroke-width="5" stroke-linecap="round"/><circle class="vpop" cx="${x0}" cy="96" r="7.5" fill="${ok}"/><circle class="vpulse" cx="${x0}" cy="96" r="14" fill="none" stroke="${ok}" stroke-width="1.6"/><text class="vfade" x="280" y="54" text-anchor="middle" font-size="12.5" font-weight="700" fill="${ok}" font-family="IBM Plex Mono,monospace">x ≥ -2  ·  [-2 ; +∞[</text></svg>`;
    }
    return `<svg viewBox="0 0 460 150"><line class="vdraw" x1="34" y1="96" x2="426" y2="96" stroke="${ink}" stroke-width="2" opacity="0.7"/>${ticks}<circle class="vpop" cx="${42 + 3 * 37.6}" cy="96" r="7" fill="${c}"/><path class="vdraw2" d="M${42 + 3 * 37.6},88 Q${42 + 5.5 * 37.6},24 ${42 + 8 * 37.6},88" fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="round"/><circle class="vpop" style="animation-delay:420ms" cx="${42 + 8 * 37.6}" cy="96" r="8" fill="${ok}"/><circle class="vpulse" cx="${42 + 8 * 37.6}" cy="96" r="14" fill="none" stroke="${ok}" stroke-width="1.6"/><text class="vfade" x="${42 + 5.5 * 37.6}" y="44" text-anchor="middle" font-size="12" font-weight="700" fill="${c}" font-family="IBM Plex Mono,monospace">+5</text></svg>`;
  }

  // 7. Functions / Calculus / Equations / Sequences / Algebra
  if (/دالة|نهاية|مشتق|تكامل|متتالية|معادلة|حرفية|نشر|تحليل|لوغاريتم|أسي|جذر|قوى|مركب|كثير حدود/.test(txt)) {
    const isSeq = /متتالية/.test(txt);
    if (isSeq) {
      let pts = '';
      const vals = [18, 34, 54, 72, 86, 95];
      vals.forEach((v, i) => {
        const x = 96 + i * 54;
        const y = 122 - v;
        pts += `<line x1="${x}" y1="122" x2="${x}" y2="${y}" stroke="${c}" stroke-opacity="0.35" stroke-dasharray="3 3"/><circle class="vpop" style="animation-delay:${i * 95}ms" cx="${x}" cy="${y}" r="6" fill="${i === vals.length - 1 ? ok : c}"/><text x="${x}" y="137" text-anchor="middle" font-size="9.5" fill="${mut}" font-family="IBM Plex Mono,monospace">u${i}</text>`;
      });
      return `<svg viewBox="0 0 460 150"><line x1="66" y1="122" x2="404" y2="122" stroke="${mut}" stroke-width="1.4"/><line class="vdraw2" x1="66" y1="22" x2="404" y2="22" stroke="${ok}" stroke-width="1.5" stroke-dasharray="5 4"/>${pts}<text x="398" y="16" text-anchor="end" font-size="10.5" font-weight="700" fill="${ok}" font-family="IBM Plex Mono,monospace">lim uₙ = L</text></svg>`;
    }
    return `<svg viewBox="0 0 460 150"><line x1="60" y1="118" x2="405" y2="118" stroke="${mut}" stroke-width="1.3"/><line x1="120" y1="16" x2="120" y2="136" stroke="${mut}" stroke-width="1.3"/><path class="vdraw" d="M72,110 C135,112 165,28 235,64 C295,95 340,36 392,22" fill="none" stroke="${c}" stroke-width="3" stroke-linecap="round"/><line class="vdraw2" x1="175" y1="42" x2="295" y2="86" stroke="${ok}" stroke-width="1.9" stroke-dasharray="5 4"/><circle class="vpop" style="animation-delay:360ms" cx="235" cy="64" r="6" fill="${ok}"/><circle class="vpulse" cx="235" cy="64" r="13" fill="none" stroke="${ok}" stroke-width="1.4"/><text x="398" y="112" font-size="11" fill="${mut}" font-family="IBM Plex Mono,monospace">x</text><text x="128" y="24" font-size="11" fill="${mut}" font-family="IBM Plex Mono,monospace">f(x)</text></svg>`;
  }

  // 8. Geometry (circle / parallel / symmetry / angles / grid / triangle)
  if (dm === 'GEO' || /زاوية|مثلث|توازي|تعامد|دائرة|تناظر|مرصوفة|مجسم|مسلك|مستقيم|مضلع|مربع|مستطيل|أشعة|معلم|فيثاغورس|طاليس/.test(txt)) {
    if (/دائرة|مدور|قرص/.test(txt)) {
      return `<svg viewBox="0 0 460 150">${vOrbit(230, 74, 62, c)}<circle class="vdraw" cx="230" cy="74" r="52" fill="${c}" fill-opacity="0.08" stroke="${c}" stroke-width="2.6"/><line class="vdraw2" x1="230" y1="74" x2="282" y2="74" stroke="${ok}" stroke-width="2.2"/><circle class="vpop" cx="230" cy="74" r="5" fill="${ink}"/><text x="256" y="66" text-anchor="middle" font-size="12" font-weight="700" fill="${ok}" font-family="IBM Plex Mono,monospace">r</text></svg>`;
    }
    if (/توازي|تعامد/.test(txt)) {
      return `<svg viewBox="0 0 460 150"><line class="vdraw" x1="65" y1="108" x2="395" y2="108" stroke="${ink}" stroke-width="2.2"/><line class="vdraw2" x1="165" y1="22" x2="165" y2="118" stroke="${c}" stroke-width="2.4"/><line class="vdraw2" x1="295" y1="22" x2="295" y2="118" stroke="${ok}" stroke-width="2.4"/><path d="M165,94 H179 V108 M295,94 H309 V108" fill="none" stroke="#C83E2B" stroke-width="1.8"/><text class="vfade" x="230" y="56" text-anchor="middle" font-size="15" font-weight="700" fill="${c}" font-family="IBM Plex Mono,monospace">(d₁) ∥ (d₂)</text></svg>`;
    }
    if (/تناظر/.test(txt)) {
      return `<svg viewBox="0 0 460 150"><line class="vdraw" x1="230" y1="16" x2="230" y2="128" stroke="#C83E2B" stroke-width="2" stroke-dasharray="5 4"/><polygon class="vpop" points="210,34 134,72 210,110" fill="${c}" fill-opacity="0.2" stroke="${c}" stroke-width="2.2"/><polygon class="vpop" style="animation-delay:280ms" points="250,34 326,72 250,110" fill="${ok}" fill-opacity="0.2" stroke="${ok}" stroke-width="2.2" stroke-dasharray="5 3"/></svg>`;
    }
    if (/زاوية|زوايا|منقلة/.test(txt)) {
      return `<svg viewBox="0 0 460 150"><path class="vdraw" d="M125,98 H70 L114,50" fill="none" stroke="${c}" stroke-width="2.4"/><path class="vdraw" d="M255,98 H200 V42" fill="none" stroke="${ok}" stroke-width="2.4"/><path d="M200,84 H214 V98" fill="none" stroke="${ok}" stroke-width="1.6"/><path class="vdraw2" d="M395,98 H335 L302,54" fill="none" stroke="#C83E2B" stroke-width="2.4"/><text x="96" y="122" text-anchor="middle" font-size="10.5" fill="${mut}">حادة (&lt;90°)</text><text x="225" y="122" text-anchor="middle" font-size="10.5" font-weight="700" fill="${ok}">قائمة (90°)</text><text x="348" y="122" text-anchor="middle" font-size="10.5" fill="#C83E2B">منفرجة (&gt;90°)</text></svg>`;
    }
    if (/مرصوفة|مسلك|إحداثيات|معلم|أشعة/.test(txt)) {
      let gr = '';
      for (let i = 0; i <= 6; i++) {
        gr += `<line x1="${125 + i * 35}" y1="20" x2="${125 + i * 35}" y2="125" stroke="${bd}" stroke-width="1"/>`;
      }
      for (let j = 0; j <= 3; j++) {
        gr += `<line x1="125" y1="${20 + j * 35}" x2="335" y2="${20 + j * 35}" stroke="${bd}" stroke-width="1"/>`;
      }
      return `<svg viewBox="0 0 460 150">${gr}<path class="vdraw" d="M142,107 H212 V72 H282 V37" fill="none" stroke="${c}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><circle class="vpop" cx="142" cy="107" r="6" fill="${c}"/><circle class="vpop" style="animation-delay:420ms" cx="282" cy="37" r="6.5" fill="${ok}"/></svg>`;
    }
    return `<svg viewBox="0 0 460 150"><polygon class="vdraw" points="145,122 325,122 145,28" fill="${c}" fill-opacity="0.1" stroke="${c}" stroke-width="2.6" stroke-linejoin="round"/><path class="vdraw2" d="M145,104 H163 V122" fill="none" stroke="${ok}" stroke-width="2"/><circle class="vpop" cx="145" cy="122" r="4.5" fill="${ink}"/><circle class="vpop" style="animation-delay:140ms" cx="325" cy="122" r="4.5" fill="${ink}"/><circle class="vpop" style="animation-delay:280ms" cx="145" cy="28" r="4.5" fill="${ink}"/></svg>`;
  }

  // 9. Measurement (time / duration / area-perimeter / units / ruler)
  if (dm === 'MEA' || /طول|أطوال|مساحة|محيط|ساعة|مدة|مدد|كتل|سعات|وحدات/.test(txt)) {
    if (/ساعة|مدة|مدد|وقت/.test(txt)) {
      return `<svg viewBox="0 0 460 150"><line class="vdraw" x1="72" y1="86" x2="388" y2="86" stroke="${ink}" stroke-width="2" opacity="0.7"/><path class="vdraw2" d="M110,80 Q230,18 350,80" fill="none" stroke="${c}" stroke-width="2.6"/><text class="vfade" x="230" y="40" text-anchor="middle" font-size="12.5" font-weight="700" fill="${c}">+ 1 سا 35 د</text>${vSphere(110, 86, 8.5, c)}<text x="110" y="114" text-anchor="middle" font-size="11.5" font-weight="700" fill="${ink}" font-family="IBM Plex Mono,monospace">08:15</text><circle class="vpulse" cx="350" cy="86" r="14" fill="none" stroke="${ok}" stroke-width="1.6"/>${vSphere(350, 86, 9.5, ok)}<text x="350" y="114" text-anchor="middle" font-size="11.5" font-weight="700" fill="${ok}" font-family="IBM Plex Mono,monospace">09:50</text></svg>`;
    }
    if (/مساحة|محيط/.test(txt)) {
      let gr = '';
      for (let i = 0; i < 5; i++) {
        for (let j = 0; j < 3; j++) {
          gr += `<rect class="vpop" style="animation-delay:${(i + j) * 45}ms" x="${135 + i * 38}" y="${28 + j * 28}" width="36" height="26" fill="${c}" fill-opacity="0.22" stroke="${bd}" stroke-width="1"/>`;
        }
      }
      return `<svg viewBox="0 0 460 150">${gr}<rect class="vdraw" x="134" y="27" width="190" height="84" fill="none" stroke="${ok}" stroke-width="2.8" rx="2"/><text class="vfade" x="230" y="134" text-anchor="middle" font-size="11" font-weight="600" fill="${mut}" font-family="IBM Plex Mono,monospace">S = 5 × 3 = 15 u²  ·  P = 16 u</text></svg>`;
    }
    if (/كتل|سعات|تحويل|وحدات/.test(txt)) {
      const units = /كتل/.test(txt) ? ['kg', 'hg', 'dag', 'g'] : /سعات/.test(txt) ? ['L', 'dL', 'cL', 'mL'] : ['km', 'm', 'dm', 'cm'];
      const vals = ['', '1', '0', '0'];
      const w = 78;
      const x0 = 230 - (units.length * w) / 2;
      const g = units
        .map(
          (u, i) => `<rect x="${x0 + i * w}" y="28" width="${w}" height="28" fill="none" stroke="${bd}" stroke-width="1.3"/>
          <text x="${x0 + i * w + w / 2}" y="47" text-anchor="middle" font-size="12" font-weight="700" fill="${c}" font-family="IBM Plex Mono,monospace">${u}</text>
          <rect x="${x0 + i * w}" y="56" width="${w}" height="40" fill="${vals[i] ? c : 'none'}" fill-opacity="${vals[i] ? 0.14 : 0}" stroke="${bd}" stroke-width="1.3"/>
          <text class="vpop" style="animation-delay:${i * 100}ms" x="${x0 + i * w + w / 2}" y="82" text-anchor="middle" font-size="16" font-weight="700" fill="${ink}" font-family="IBM Plex Mono,monospace">${vals[i]}</text>`
        )
        .join('');
      return `<svg viewBox="0 0 460 150">${g}<text class="vfade" x="230" y="128" text-anchor="middle" font-size="11" fill="${mut}">جدول التحويلات العشرية</text></svg>`;
    }
    let tk = '';
    for (let i = 0; i <= 12; i++) {
      const x = 70 + i * 26.6;
      const h = i % 4 === 0 ? 16 : 9;
      tk += `<line x1="${x}" y1="108" x2="${x}" y2="${108 - h}" stroke="${mut}" stroke-width="1.3"/>`;
    }
    return `<svg viewBox="0 0 460 150"><rect class="vpop" x="70" y="34" width="213" height="28" rx="5" fill="${c}" fill-opacity="0.82"/><rect x="64" y="84" width="332" height="24" rx="4" fill="none" stroke="${bd}" stroke-width="1.5"/>${tk}<path class="vdraw2" d="M70,74 H283" stroke="${ok}" stroke-width="2" stroke-dasharray="4 3"/></svg>`;
  }

  // 10. Data / Probability / Statistics (default bar chart)
  const bars = [46, 84, 62, 102, 74]
    .map((h, i) => {
      const x = 115 + i * 50;
      return `<rect class="vbar" style="animation-delay:${i * 85}ms" x="${x}" y="${122 - h}" width="32" height="${h}" rx="4" fill="${i === 3 ? ok : c}" fill-opacity="0.85"/>`;
    })
    .join('');
  return `<svg viewBox="0 0 460 150"><line x1="90" y1="122" x2="375" y2="122" stroke="${mut}" stroke-width="1.5"/>${bars}</svg>`;
}

/**
 * Act 2: Skill- & Level-Aware Misconception + Remediation Diagnostic SVG.
 * Uses the skill's real `ACT` error-analysis items + remediation hint ladder + root prerequisite grades.
 */
export function buildMisconceptionSvg(node: SkillNode): string {
  const c = nodeAccent(node);
  const ok = 'var(--qed-ok)';
  const acts = getNodeActivities(node);
  const ea = acts.filter((a) => a.kind === 'تحليل خطأ');
  const pr = [...(PREREQS_MAP.get(node.id) ?? [])].sort((a, b) => (a.w === 'n' ? 0 : 1) - (b.w === 'n' ? 0 : 1));
  const anc = getSkillAncestors(node.id);
  const prGrades = [...new Set([...anc].map((id) => NODE_BY_ID.get(id)?.g).filter(Boolean) as string[])].sort(
    (a, b) => (GRADE_INDEX[a] ?? 0) - (GRADE_INDEX[b] ?? 0)
  );

  // RTL flow: Trap on right (xA = 392) -> Remediation steps -> Mastery on left (xB = 68)
  const xA = 392;
  const xB = 68;

  if (ea.length > 0) {
    const errLines = vWrap2(ea[0].body, 44);
    const hs = ea[0].hints.slice(0, 3);
    const steps = hs
      .map((h, i) => {
        const f = (i + 1) / (hs.length + 1);
        const x = xA + (xB - xA) * f;
        const y = 84 - Math.sin(f * Math.PI) * 22;
        return `<g class="vpop" style="animation-delay:${180 + i * 180}ms">${vSphere(x, y, 10.5, c)}<text x="${x}" y="${y + 3.5}" text-anchor="middle" font-size="10" font-weight="700" fill="#FFFFFF" font-family="IBM Plex Mono,monospace">${i + 1}</text><text x="${x}" y="${y + 24}" text-anchor="middle" font-size="9.5" font-weight="600" fill="var(--ink)">${esc(vShort(h, 20))}</text></g>`;
      })
      .join('');
    const rootTag = prGrades.length ? `جذور قبلية محتملة: ${prGrades.slice(0, 4).join(' · ')}` : '';
    return `<svg viewBox="0 0 460 150">
      <text class="vfade" x="230" y="18" text-anchor="middle" font-size="11.5" font-weight="700" fill="#C83E2B">${esc(errLines[0])}</text>
      ${errLines[1] ? `<text class="vfade" x="230" y="33" text-anchor="middle" font-size="11" fill="#C83E2B" opacity="0.9">${esc(errLines[1])}</text>` : ''}
      <path class="vdraw" d="M${xA},84 Q230,36 ${xB},84" fill="none" stroke="${c}" stroke-width="2.4" stroke-linecap="round"/>
      <path class="vdraw2" d="M${xA},84 Q230,126 ${xB},84" fill="none" stroke="#C83E2B" stroke-width="1.3" stroke-dasharray="3 5" opacity="0.45"/>
      <g class="vpop"><circle class="vpulse" cx="${xA}" cy="84" r="21" fill="none" stroke="#C83E2B" stroke-width="1.6"/>${vSphere(xA, 84, 13.5, '#C83E2B')}<text x="${xA}" y="88.5" text-anchor="middle" font-size="12" font-weight="700" fill="#FFFFFF">✕</text><text x="${xA}" y="118" text-anchor="middle" font-size="10" font-weight="700" fill="#C83E2B">الفخ</text></g>
      ${steps}
      <g class="vpop" style="animation-delay:${220 + hs.length * 180}ms"><circle class="vpulse" cx="${xB}" cy="84" r="21" fill="none" stroke="${ok}" stroke-width="1.6"/>${vSphere(xB, 84, 13.5, ok)}<text x="${xB}" y="88.5" text-anchor="middle" font-size="12" font-weight="700" fill="#FFFFFF">✓</text><text x="${xB}" y="118" text-anchor="middle" font-size="10" font-weight="700" fill="${ok}">التصحيح</text></g>
      ${rootTag ? `<text class="vfade" x="230" y="143" text-anchor="middle" font-size="10" fill="var(--mut)">${esc(rootTag)}</text>` : ''}
    </svg>`;
  }

  // 2-tier Diagnostic Back-Trace Tree with real prerequisite grades
  if (pr.length > 0) {
    const list = pr.slice(0, 3);
    const cx = 96;
    const px = 240;
    const rx = 382;
    const gpIds = [
      ...new Set(list.flatMap((e) => (PREREQS_MAP.get(e.s) ?? []).map((x) => x.s))),
    ]
      .filter((id) => !list.some((e) => e.s === id))
      .slice(0, 2);
    const yL = (len: number, i: number) => (len === 1 ? 72 : len === 2 ? 44 + i * 56 : 28 + i * 44);

    const rows = list
      .map((e, i) => {
        const nd = NODE_BY_ID.get(e.s);
        if (!nd) return '';
        const y = yL(list.length, i);
        const nc = nodeAccent(nd);
        return `<path class="vbeam" d="M${cx},72 Q${(cx + px) / 2},${y} ${px},${y}" fill="none" stroke="${nc}" stroke-width="2.1"/>
        <g class="vpop" style="animation-delay:${110 + i * 110}ms">${vSphere(px, y, 11, nc)}<text x="${px}" y="${y + 3.2}" text-anchor="middle" font-size="8" font-weight="700" fill="#FFFFFF" font-family="IBM Plex Mono,monospace">${nd.g}</text><text x="${px}" y="${y + 22}" text-anchor="middle" font-size="9.5" font-weight="600" fill="var(--ink)">${esc(vShort(nd.name, 18))}</text></g>`;
      })
      .join('');

    const roots = gpIds
      .map((id, i) => {
        const nd = NODE_BY_ID.get(id);
        if (!nd) return '';
        const y = yL(gpIds.length, i);
        const parY = yL(list.length, Math.min(i, list.length - 1));
        const nc = nodeAccent(nd);
        return `<path class="vdraw2" d="M${px},${parY} Q${(px + rx) / 2},${y} ${rx},${y}" fill="none" stroke="${nc}" stroke-width="1.5" stroke-dasharray="4 3" opacity="0.8"/>
        <g class="vpop" style="animation-delay:${320 + i * 110}ms">${vSphere(rx, y, 9.5, nc)}<text x="${rx}" y="${y + 3}" text-anchor="middle" font-size="7.5" font-weight="700" fill="#FFFFFF" font-family="IBM Plex Mono,monospace">${nd.g}</text><text x="${rx}" y="${y + 20}" text-anchor="middle" font-size="9" fill="var(--mut)">${esc(vShort(nd.name, 15))}</text></g>`;
      })
      .join('');

    return `<svg viewBox="0 0 460 150">${vOrbit(cx, 72, 34, c)}${roots}${rows}<circle class="vpulse" cx="${cx}" cy="72" r="22" fill="none" stroke="#C83E2B" stroke-width="1.6"/>${vSphere(cx, 72, 14, c)}<text x="${cx}" y="76" text-anchor="middle" font-size="8.5" font-weight="700" fill="#FFFFFF" font-family="IBM Plex Mono,monospace">${node.g}</text><text class="vfade" x="230" y="143" text-anchor="middle" font-size="10.5" fill="var(--mut)">${esc(`تشخيص ارتدادي عبر ${prGrades.length} مستويات: ${prGrades.slice(0, 5).join(' ← ')}`)}</text></svg>`;
  }

  // Foundational entry-point skill -> Origin Starburst showing downstream reach
  const outN = (UNLOCKS_MAP.get(node.id) ?? []).slice(0, 4);
  const descCount = getSkillDescendants(node.id).size;
  const rays = outN
    .map((e, i) => {
      const nd = NODE_BY_ID.get(e.t);
      if (!nd) return '';
      const a = -Math.PI / 2 + (i - (outN.length - 1) / 2) * 0.7;
      const x = 230 + Math.cos(a) * 125;
      const y = 74 + Math.sin(a) * 52;
      const nc = nodeAccent(nd);
      return `<path class="vbeam" d="M230,74 Q${(230 + x) / 2},${(74 + y) / 2 - 12} ${x},${y}" fill="none" stroke="${nc}" stroke-width="2"/><g class="vpop" style="animation-delay:${160 + i * 100}ms">${vSphere(x, y, 9.5, nc)}<text x="${x}" y="${y + 20}" text-anchor="middle" font-size="9" font-weight="600" fill="var(--ink)">${esc(vShort(nd.name, 15))}</text></g>`;
    })
    .join('');

  return `<svg viewBox="0 0 460 150">${vOrbit(230, 74, 52, ok)}${rays}<circle class="vpulse" cx="230" cy="74" r="23" fill="none" stroke="${ok}" stroke-width="1.8"/>${vSphere(230, 74, 15, ok)}<text x="230" y="79" text-anchor="middle" font-size="12" font-weight="700" fill="#FFFFFF">★</text><text class="vfade" x="230" y="143" text-anchor="middle" font-size="10.5" font-weight="600" fill="${ok}">${esc(`نقطة انطلاق تأسيسية (${node.g}) — تغذّي ${descCount} مهارة لاحقة`)}</text></svg>`;
}

/**
 * Act 3: 12-Grade Orbital Spine + Level-Specific Learning Path Constellation.
 */
export function buildLearningPathSvg(node: SkillNode): string {
  const c = nodeAccent(node);
  const anc = getSkillAncestors(node.id);
  const dn = getSkillDescendants(node.id);
  const ancG = new Set([...anc].map((id) => NODE_BY_ID.get(id)?.g).filter(Boolean));
  const dnG = new Set([...dn].map((id) => NODE_BY_ID.get(id)?.g).filter(Boolean));
  const myI = GRADE_INDEX[node.g] ?? 0;

  // Top 12-grade progression spine (1AP right -> 3AS left in RTL)
  const spine = GRADES_META.map((g, i) => {
    const x = 424 - i * 35.2;
    const isMe = i === myI;
    const isA = ancG.has(g[0]);
    const isD = dnG.has(g[0]);
    const act = isMe || isA || isD;
    const r = isMe ? 7.5 : act ? 5 : 3;
    const op = act ? 1 : 0.24;
    const gc = g[2] || gradeColor(g[0]);
    return `<g opacity="${op}">${isMe ? `<circle class="vpulse" cx="${x}" cy="20" r="12" fill="none" stroke="${gc}" stroke-width="1.6"/>` : ''}<circle cx="${x}" cy="20" r="${r}" fill="${act ? gc : 'var(--mut)'}"/><text x="${x}" y="35" text-anchor="middle" font-size="${isMe ? 8.5 : 7.5}" font-weight="${isMe ? 700 : 500}" fill="${isMe ? gc : 'var(--mut)'}" font-family="IBM Plex Mono,monospace">${g[0]}</text></g>`;
  }).join('');

  const pr = [...(PREREQS_MAP.get(node.id) ?? [])].sort((a, b) => (a.w === 'n' ? 0 : 1) - (b.w === 'n' ? 0 : 1)).slice(0, 3);
  const un = [...(UNLOCKS_MAP.get(node.id) ?? [])].slice(0, 3);
  const xPr = 378;
  const xUn = 82;
  const cx = 230;
  const cy = 84;
  const yPos = (len: number, i: number) => (len === 1 ? cy : len === 2 ? 62 + i * 44 : 48 + i * 36);

  const prSvg = pr
    .map((e, i) => {
      const nd = NODE_BY_ID.get(e.s);
      if (!nd) return '';
      const y = yPos(pr.length, i);
      const rec = e.w !== 'n';
      const nc = nodeAccent(nd);
      return `<path class="${rec ? 'vdraw' : 'vbeam'}" d="M${xPr},${y} Q${(xPr + cx) / 2},${y} ${cx},${cy}" fill="none" stroke="${nc}" stroke-width="${rec ? 1.4 : 2.2}" ${rec ? 'stroke-dasharray="3 4"' : ''} opacity="0.9"/>
      <g class="vpop" style="animation-delay:${i * 95}ms">${vSphere(xPr, y, 10, nc)}<text x="${xPr}" y="${y + 3.2}" text-anchor="middle" font-size="7.5" font-weight="700" fill="#FFFFFF" font-family="IBM Plex Mono,monospace">${nd.g}</text><text x="${xPr - 15}" y="${y + 3.5}" text-anchor="end" font-size="9.5" font-weight="600" fill="var(--ink)">${esc(vShort(nd.name, 14))}</text></g>`;
    })
    .join('');

  const unSvg = un
    .map((e, i) => {
      const nd = NODE_BY_ID.get(e.t);
      if (!nd) return '';
      const y = yPos(un.length, i);
      const nc = nodeAccent(nd);
      return `<path class="vbeam" d="M${cx},${cy} Q${(cx + xUn) / 2},${y} ${xUn},${y}" fill="none" stroke="${nc}" stroke-width="2.2" opacity="0.9"/>
      <g class="vpop" style="animation-delay:${160 + i * 95}ms">${vSphere(xUn, y, 10, nc)}<text x="${xUn}" y="${y + 3.2}" text-anchor="middle" font-size="7.5" font-weight="700" fill="#FFFFFF" font-family="IBM Plex Mono,monospace">${nd.g}</text><text x="${xUn + 15}" y="${y + 3.5}" text-anchor="start" font-size="9.5" font-weight="600" fill="var(--ink)">${esc(vShort(nd.name, 14))}</text></g>`;
    })
    .join('');

  const steps = getNodeSteps(node);
  const stepPhases = [...new Set(steps.map((s) => s.phaseLabel))];
  const totalMins = steps.reduce((a, b) => a + b.minutes, 0);
  const planTxt = stepPhases.length ? `${stepPhases.slice(0, 3).join(' ← ')} · ${totalMins} د` : '';

  return `<svg viewBox="0 0 460 150">
    <line x1="36" y1="20" x2="424" y2="20" stroke="var(--bd)" stroke-width="1.2" stroke-dasharray="3 3"/>
    ${spine}
    ${vOrbit(cx, cy, 32, c)}
    ${prSvg}${unSvg}
    <g class="vpop">${vSphere(cx, cy, 14.5, c)}<text x="${cx}" y="${cy + 3.5}" text-anchor="middle" font-size="8.5" font-weight="700" fill="#FFFFFF" font-family="IBM Plex Mono,monospace">${node.g}</text></g>
    <text x="${cx}" y="128" text-anchor="middle" font-size="10.5" font-weight="700" fill="var(--ink)">${esc(`السوابق ${anc.size}  ·  اللاحقات ${dn.size}`)}</text>
    ${planTxt ? `<text x="${cx}" y="143" text-anchor="middle" font-size="9.5" fill="var(--mut)">${esc(planTxt)}</text>` : ''}
  </svg>`;
}

export function buildVisualActCaption(node: SkillNode, act: VisualAct): { text: string; isError?: boolean } {
  if (act === 'meaning') {
    return { text: node.desc };
  }
  if (act === 'misconception') {
    const ea = getNodeActivities(node).filter((a) => a.kind === 'تحليل خطأ');
    if (ea.length > 0) {
      return { text: `الخطأ الشائع: ${ea[0].body}`, isError: true };
    }
    const prCount = (PREREQS_MAP.get(node.id) ?? []).length;
    return {
      text:
        prCount > 0
          ? 'نتحقق من المتطلبات القبلية المباشرة لتحديد جذر الصعوبة بدقة.'
          : 'مهارة تأسيسية مباشرة بلا متطلبات سابقة.',
      isError: false,
    };
  }
  const anc = getSkillAncestors(node.id).size;
  const dn = getSkillDescendants(node.id).size;
  return { text: `تمتد هذه المهارة عبر ${anc} مهارة سابقة وتفتح الطريق أمام ${dn} مهارة لاحقة.` };
}

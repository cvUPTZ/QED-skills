// ============================================================================
// QED Skill Universe — In-HTML Parametric Diagnostic & BKT Mastery Engine
// Covers all 17 4AM (BEM) skills with formula-bound misconception distractors
// and real confidence-weighted Bayesian Knowledge Tracing (BKT).
// ============================================================================
(function () {
  const STORE_KEY = 'qed_uni_bkt_v1';

  // Deterministic PRNG (Mulberry32)
  function rngOf(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const ri = (r, lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
  const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
  const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) { [a, b] = [b, a % b]; } return a; };

  function buildItem(r, q, ans, traps) {
    const seen = new Set([String(ans)]);
    const opts = [{ v: String(ans), ok: true, why: 'إجابة صحيحة.' }];
    for (const [v, why] of traps) {
      const sv = String(v);
      if (seen.has(sv)) continue;
      seen.add(sv);
      opts.push({ v: sv, ok: false, why });
      if (opts.length === 4) break;
    }
    // Deterministic Fisher-Yates shuffle
    for (let i = opts.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [opts[i], opts[j]] = [opts[j], opts[i]];
    }
    return { q, ans: String(ans), opts };
  }

  // Real confidence-weighted BKT update (matches src/features/diagnostic/masteryEngine.ts)
  function bktUpdate(pL, correct, conf) {
    const adj = conf === 'sure' ? { sf: 0.6, gf: 0.85 } : conf === 'guess' ? { sf: 1.4, gf: 1.4 } : { sf: 1, gf: 1 };
    const slip = Math.min(0.45, Math.max(0.02, 0.10 * adj.sf));
    const guess = Math.min(0.45, Math.max(0.01, 0.25 * adj.gf));
    const num = correct ? pL * (1 - slip) : pL * slip;
    const den = correct ? num + (1 - pL) * guess : num + (1 - pL) * (1 - guess);
    return den <= 0 ? pL : Math.min(0.999, Math.max(0.001, num / den));
  }

  // All 17 4AM (BEM) Parametric Generators — 0 random distractors, 100% misconception-bound
  const GEN = {
    '4AM-001': (r) => {
      const g = pick(r, [6, 9, 12, 14, 15, 18, 21]);
      const p = pick(r, [3, 5, 7]);
      const q = pick(r, [2, 4, 8].filter(x => gcd(x, p) === 1));
      const a = g * p, b = g * q;
      const hi = Math.max(a, b), lo = Math.min(a, b);
      const rem = hi % lo;
      return buildItem(r,
        `احسب PGCD(${hi} ; ${lo}) باستعمال خوارزمية إقليدس:`,
        `${g}`,
        [
          [`${rem || lo}`, 'أخذت الباقي الأول (أو القاسم) قبل الوصول إلى آخر باقٍ غير معدوم.'],
          [`${g * 2}`, 'ضاعفت القاسم المشترك الأكبر بالخطأ.'],
          [`${hi - lo}`, 'اكتفيت بالفرق الأول بين العددين دون إكمال القسمات المتتالية.'],
          [`${lo}`, 'أخذت العدد الأصغر نفسه كقاسم مشترك أكبر دون التحقق من قابلية القسمة.'],
          [`${Math.max(2, Math.floor(g / 2))}`, 'توقّفت عند قاسم مشترك أصغر من القاسم المشترك الأكبر.'],
          ['1', 'افترضت أن العددين أوليان فيما بينهما دون حساب القاسم المشترك.'],
        ]);
    },
    '4AM-002': (r) => {
      const k = ri(r, 3, 12);
      const a = k * k;
      return buildItem(r,
        `ما هي حلول المعادلة: x² = ${a} ؟`,
        `${k} و ${-k}`,
        [
          [`${k} فقط`, 'نسيت الحل السالب! لأن (-x)² = x² فالمعادلة x² = a (مع a > 0) لها حلان متعاكسان.'],
          [`${a / 2}`, 'قسمت العدد على 2 بدل حساب الجذر التربيعي!'],
          [`لا يوجد حل`, 'المعادلة لا تقبل حلاً فقط عندما يكون الطرف الثاني سالباً (a < 0).'],
          [`${a} و ${-a}`, 'أخذت العدد نفسه بدل جذره التربيعي.'],
        ]);
    },
    '4AM-003': (r) => {
      const b = pick(r, [2, 3, 5]);
      const m = ri(r, 2, 4), n = ri(r, 2, 5);
      const A = m * m * b, B = n * n * b;
      return buildItem(r,
        `بسّط العبارة √${A} + √${B} على الشكل a√${b}:`,
        `${m + n}√${b}`,
        [
          [`√${A + B}`, 'خطأ شائع: √A + √B ≠ √(A + B)! لا نجمع ما تحت الجذرين.'],
          [`${m * n}√${b}`, 'ضربت المعاملين بدل جمعهما بعد التبسيط.'],
          [`${m + n}√${2 * b}`, 'جمعت ما تحت الجذر أيضاً بعد إخراج المعامل.'],
          [`${Math.abs(m - n) || 1}√${b}`, 'طرحت المعاملين بدل جمعهما.'],
        ]);
    },
    '4AM-004': (r) => {
      const k = pick(r, [2, 3]);
      const AM = ri(r, 2, 5), AN = ri(r, 3, 6);
      const AB = AM * k, AC = AN * k;
      return buildItem(r,
        `في مثلث ABC حيث (MN) ∥ (BC): AM = ${AM}، AB = ${AB}، AN = ${AN}. احسب الطول AC:`,
        `${AC}`,
        [
          [`${AN + (AB - AM)}`, 'استعملت الفرق (جمعاً وطرحاً) بدل التناسب في مبرهنة طالس!'],
          [`${(AM * AN / AB).toFixed(1).replace('.0', '')}`, 'قلبت إحدى النسبتين في مساواة طالس (AM/AB = AN/AC).'],
          [`${AB + AN}`, 'جمعت الطولين بدل تطبيق الرابع المتناسب.'],
          [`${AC + k}`, 'خطأ في تطبيق معامل التكبير على AC.'],
        ]);
    },
    '4AM-005': (r) => {
      const triples = [[3, 4, 5], [6, 8, 10], [5, 12, 13], [8, 15, 17]];
      const [opp, adj, hyp] = pick(r, triples);
      return buildItem(r,
        `في مثلث قائم، طول الضلع المجاور للزاوية α هو ${adj} والوتر هو ${hyp} والمقابل هو ${opp}. ما قيمة cos(α)؟`,
        `${adj}/${hyp}`,
        [
          [`${opp}/${hyp}`, 'هذا هو sin(α) (المقابل على الوتر) وليس cos(α) (المجاور على الوتر)!'],
          [`${opp}/${adj}`, 'هذا هو tan(α) (المقابل على المجاور) وليس cos(α)!'],
          [`${hyp}/${adj}`, 'قلبت النسبة: جيب التمام يكون دائماً ≤ 1 (المجاور ÷ الوتر).'],
          [`${adj}/${opp}`, 'استعملت المجاور على المقابل بدل المجاور على الوتر.'],
        ]);
    },
    '4AM-006': (r) => {
      const a = ri(r, 2, 5), b = ri(r, 1, 6);
      const a2 = a * a, mid = 2 * a * b, b2 = b * b;
      return buildItem(r,
        `انشر وبسّط العبارة: (${a}x − ${b})²`,
        `${a2}x² − ${mid}x + ${b2}`,
        [
          [`${a2}x² − ${b2}`, 'نسيت الحدّ الأوسط (−2ab) من المتطابقة الشهيرة (a − b)² = a² − 2ab + b²!'],
          [`${a2}x² − ${mid}x − ${b2}`, 'مربّع الحدّ الثاني (−b)² يكون موجباً (+b²) وليس سالباً!'],
          [`${a}x² − ${mid}x + ${b2}`, `نسيت تربيع المعامل ${a} داخل (${a}x)²!`],
          [`${a2}x² − ${a * b}x + ${b2}`, 'نسيت الضرب في 2 في الحد الأوسط (2ab).'],
        ]);
    },
    '4AM-007': (r) => {
      const a = ri(r, 2, 6), k = ri(r, 1, 5);
      const b = a * k;
      return buildItem(r,
        `حلّ المتراجحة التالية: −${a}x ≤ ${b}`,
        `x ≥ −${k}`,
        [
          [`x ≤ −${k}`, `نسيت قلب اتجاه المتراجحة عند القسمة على العدد السالب (−${a})!`],
          [`x ≥ ${k}`, `قلبت الاتجاه لكن نسيت إشارة السالب عند قسمة ${b} على (−${a}).`],
          [`x ≤ ${k}`, 'لم تقلب الاتجاه وأسقطت إشارة السالب معاً.'],
          [`x ≥ −${b + a}`, `جمعت الطرفين بدل القسمة على (−${a}).`],
        ]);
    },
    '4AM-008': (r) => {
      const sets = [['A', 'B', 'C'], ['M', 'N', 'P'], ['E', 'F', 'G']];
      const [A, B, C] = pick(r, sets);
      return buildItem(r,
        `بسّط المجموع الشعاعي باستعمال علاقة شال: →${A}${B} + →${B}${C}`,
        `→${A}${C}`,
        [
          [`→${C}${A}`, `عكست اتجاه الشعاع المحصّل! البداية هي ${A} والنهاية هي ${C}.`],
          [`→${B}${B} (0)`, `المجموع يكون معدوماً فقط عند جمع شعاعين متعاكسين مثل →${A}${B} + →${B}${A}.`],
          [`→${A}${B}${C}`, `لا يُدمج الحرف المشترك في الكتابة؛ علاقة شال تختصر الحرف الأوسط ${B}.`],
          [`2→${A}${C}`, 'لا نضاعف الشعاع عند تطبيق علاقة شال.'],
        ]);
    },
    '4AM-009': (r) => {
      const xA = ri(r, -4, 4), yA = ri(r, -4, 4);
      const xB = xA + ri(r, 1, 6), yB = yA + ri(r, -5, 5);
      const dx = xB - xA, dy = yB - yA;
      return buildItem(r,
        `لتكن A(${xA} ; ${yA}) و B(${xB} ; ${yB}). ما هما مركبتا الشعاع →AB ؟`,
        `(${dx} ; ${dy})`,
        [
          [`(${-dx} ; ${-dy})`, 'حسبت (x_A − x_B) بدل (x_B − x_A)! نبدأ دائماً بإحداثيات النهاية B.'],
          [`(${xA + xB} ; ${yA + yB})`, 'جمعت الإحداثيات بدل طرحها!'],
          [`(${(xA + xB) / 2} ; ${(yA + yB) / 2})`, 'هذه إحداثيات منتصف القطعة [AB] وليست مركبتي الشعاع →AB!'],
          [`(${dy} ; ${dx})`, 'عكست الترتيب بين الفاصلة والترتيبة.'],
        ]);
    },
    '4AM-010': (r) => {
      const x = ri(r, 2, 7), y = ri(r, 1, 6);
      if (x === y) return GEN['4AM-010'](r);
      const s = x + y, d = x - y;
      return buildItem(r,
        `حلّ الجملة: { x + y = ${s}  و  x − y = ${d} }`,
        `(${x} ; ${y})`,
        [
          [`(${y} ; ${x})`, `عكست قيمتي x و y! تحقّق بالتعويض في المعادلة الثانية (x − y = ${d}).`],
          [`(${x + y} ; ${d})`, 'كتبت الطرفين الأيمنين كحلّ دون حل الجملة.'],
          [`(${x * 2} ; ${y})`, `نسيت القسمة على 2 بعد جمع المعادلتين (2x = ${2 * x}).`],
          [`(${x} ; ${-y})`, 'خطأ في إشارة y عند التعويض.'],
        ]);
    },
    '4AM-011': (r) => {
      const a = ri(r, 2, 6), x = ri(r, 2, 7), y = a * x;
      return buildItem(r,
        `لتكن الدالة الخطية f(x) = ${a}x. ما هو العدد الذي صورته ${y} بالدالة f؟`,
        `${x}`,
        [
          [`${a * y}`, `حسبت الصورة f(${y}) بدل إيجاد السابقة (حل المعادلة ${a}x = ${y})!`],
          [`${y - a}`, `طرحت المعامل ${a} بدل القسمة عليه!`],
          [`${y + a}`, 'جمعت المعامل بدل القسمة عليه.'],
          [`${a}`, 'أعطيت معامل التوجيه a بدل السابقة x.'],
        ]);
    },
    '4AM-012': (r) => {
      const a = ri(r, 2, 5), b = ri(r, 1, 7), x = ri(r, 2, 6);
      const y = a * x + b;
      return buildItem(r,
        `لتكن g(x) = ${a}x + ${b}. ما هو العدد الذي صورته ${y} بالدالة g؟`,
        `${x}`,
        [
          [`${a * y + b}`, `حسبت الصورة g(${y}) بدل حل المعادلة ${a}x + ${b} = ${y}!`],
          [`${Math.round((y + b) / a)}`, `جمعت ${b} إلى ${y} بدل طرحها عند النقل للطرف الثاني!`],
          [`${y - b}`, `نسيت القسمة على ${a} بعد طرح ${b}.`],
          [`${x + 1}`, 'خطأ حسابي في حل المعادلة الخطية.'],
        ]);
    },
    '4AM-013': (r) => {
      const ins = pick(r, [25, 30, 35, 40, 45, 50, 55]);
      const cen = ins * 2;
      return buildItem(r,
        `زاوية محيطية تحصر قوساً في دائرة وقيسها ${ins}°. ما قيس الزاوية المركزية التي تحصر نفس القوس؟`,
        `${cen}°`,
        [
          [`${ins}°`, 'الزاوية المركزية لا تساوي المحيطية، بل تساوي ضعفها (×2)!'],
          [`${ins / 2}°`, 'قسمت على 2 بدل الضرب في 2! المركزية هي الأكبر.'],
          [`${180 - ins}°`, 'استعملت الزاوية المكملة بدل علاقة الضعف.'],
          [`${90 - ins}°`, 'استعملت الزاوية المتممة بدل علاقة الزاوية المركزية والمحيطية.'],
        ]);
    },
    '4AM-014': (r) => {
      const k = pick(r, [2, 3]);
      const V = ri(r, 2, 6) * 10;
      const V2 = V * k * k * k;
      return buildItem(r,
        `حجم مجسّم هو ${V} cm³. إذا كبّرنا أبعاده بنسبة k = ${k}، فما حجمه الجديد؟`,
        `${V2} cm³`,
        [
          [`${V * k} cm³`, 'ضربت في k فقط! عند التكبير بنسبة k، يُضرب الحجم في k³ وليس k.'],
          [`${V * k * k} cm³`, 'ضربت في k² (وهذا للمساحات)، أما الحجوم فتُضرب في k³!'],
          [`${V + k * k * k} cm³`, 'جمعت k³ بدل الضرب في k³.'],
          [`${V * 3} cm³`, 'ضربت في 3 بدل k³.'],
        ]);
    },
    '4AM-015': (r) => {
      const f1 = ri(r, 3, 8), f2 = ri(r, 4, 9), f3 = ri(r, 2, 7);
      return buildItem(r,
        `سلسلة إحصائية تكراراتها المرتّبة هي: ${f1} ، ${f2} ، ${f3}. ما هو التكرار المجمع الصاعد للقيمة الثالثة؟`,
        `${f1 + f2 + f3}`,
        [
          [`${f3}`, 'أخذت التكرار البسيط فقط دون جمع التكرارات السابقة!'],
          [`${f2 + f3}`, `نسيت إضافة التكرار الأول (${f1}) في المجموع التراكمي.`],
          [`${f1 + f2}`, 'هذا التكرار المجمع الصاعد للقيمة الثانية وليس الثالثة.'],
          [`${Math.max(f1, f2, f3)}`, 'أخذت أكبر تكرار بدل المجموع التراكمي.'],
        ]);
    },
    '4AM-016': (r) => {
      const a = ri(r, 6, 9), b = a + ri(r, 1, 3), c = b + ri(r, 1, 3), d = c + ri(r, 2, 4), e = d + ri(r, 2, 5);
      // Shuffled unsorted display!
      const raw = [d, a, e, b, c];
      const avg = ((a + b + c + d + e) / 5).toFixed(1).replace('.0', '');
      return buildItem(r,
        `ما هو وسيط السلسلة الإحصائية التالية: ${raw.join(' ؛ ')} ؟`,
        `${c}`,
        [
          [`${e}`, `أخذت القيمة الوسطى (${e}) دون ترتيب السلسلة تصاعدياً أولاً!`],
          [`${avg}`, 'حسبت المتوسط الحسابي بدل الوسيط!'],
          [`${e - a}`, 'حسبت المدى (أكبر قيمة − أصغر قيمة) بدل الوسيط!'],
          [`${b}`, 'أخطأت في تحديد الرتبة الوسطى بعد الترتيب.'],
        ]);
    },
    '4AM-017': (r) => {
      const p1 = pick(r, [200, 300, 400]);
      const p2 = p1 - 100;
      const fix = pick(r, [500, 600, 800]);
      const x = fix / (p1 - p2);
      return buildItem(r,
        `صيغة أ: ${p1} دج للحصة. صيغة ب: اشتراك ${fix} دج + ${p2} دج للحصة. عند كم حصة تتساوى الصيغتان؟`,
        `${x} حصص`,
        [
          [`${Math.round(fix / p1)} حصص`, 'قسمت الاشتراك على سعر الصيغة أ فقط دون طرح سعر الصيغة ب!'],
          [`${Math.round(fix / p2)} حصص`, `قسمت الاشتراك على سعر الصيغة ب بدل الفرق (${p1} − ${p2}).`],
          [`${fix} حصص`, 'أخذت قيمة الاشتراك الثابت كعدد للحصص.'],
          [`${x + 2} حصص`, `خطأ في حل معادلة التقاطع ${p1}x = ${p2}x + ${fix}.`],
        ]);
    },
  };

  // In-memory session store only (production learner persistence belongs in the learner data service, not localStorage)
  const SESSION_STORE = {};
  function loadStore() {
    return SESSION_STORE;
  }
  function saveStore(s) {
    Object.assign(SESSION_STORE, s);
  }

  function generateSession(skillId, baseSeed) {
    const gen = GEN[skillId];
    if (!gen) return null;
    const items = [];
    const seenQ = new Set();
    for (let k = 0; k < 12 && items.length < 3; k++) {
      const it = gen(rngOf(baseSeed + k * 9973));
      if (!seenQ.has(it.q)) {
        seenQ.add(it.q);
        items.push(it);
      }
    }
    return items;
  }

  function mountDiagQuiz(node, hostEl, onUpdate) {
    if (!hostEl || !node) return;
    const hasGen = !!GEN[node.id];
    const store = loadStore();
    const rec = store[node.id] || null;

    if (!hasGen) {
      hostEl.innerHTML = `<div style="margin:8px 0;padding:8px 10px;border:1px solid var(--bd);border-radius:8px;font-size:12px;color:var(--mut)">
        <b>التشخيص التكيفي (BKT):</b> مولّد الأسئلة البارامتري مفعّل حالياً لجميع مهارات <b>4AM (17/17)</b>. اختر أي مهارة من 4AM لتجربة التشخيص المباشر وتحديث الخريطة.
      </div>`;
      return;
    }

    let state = {
      open: false,
      seed: Date.now() & 0xfffff,
      items: null,
      idx: 0,
      conf: 'sure',
      picked: null,
      pL: rec ? rec.pL : 0.5,
      asked: rec ? rec.asked : 0,
      correct: rec ? rec.correct : 0,
      done: false,
    };

    function render() {
      const verdict = state.asked === 0
        ? 'غير مُقاس بعد'
        : state.pL >= 0.85 ? `متقَنة (${Math.round(state.pL * 100)}%)`
        : state.pL <= 0.35 ? `فجوة مُقاسة (${Math.round(state.pL * 100)}%)`
        : `قيد القياس (${Math.round(state.pL * 100)}%)`;

      const vCol = state.asked === 0 ? 'var(--mut)' : state.pL >= 0.85 ? 'var(--qed-ok)' : state.pL <= 0.35 ? '#E5484D' : '#6C22A6';

      if (!state.open) {
        hostEl.innerHTML = `<div style="margin:8px 0;padding:10px;border:1px solid var(--bd);border-radius:10px;background:var(--subtle)">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
            <div>
              <div style="font-size:11px;color:var(--mut)">التشخيص التكيفي (BKT · أسئلة بارامترية)</div>
              <b style="font-size:13px;color:${vCol}">${verdict}</b>
              ${state.asked ? `<small style="color:var(--mut)"> · ${state.correct}/${state.asked}</small>` : ''}
            </div>
            <button type="button" class="chip mvb" id="dq-start" aria-pressed="true" style="font-size:12px">
              ${state.asked ? 'إعادة القياس (أسئلة جديدة)' : 'ابدأ اختبار المهارة (3 أسئلة)'}
            </button>
          </div>
        </div>`;
        hostEl.querySelector('#dq-start').onclick = () => {
          state.open = true;
          state.seed = (Date.now() ^ (Math.random() * 1e6)) >>> 0;
          state.items = generateSession(node.id, state.seed);
          state.idx = 0;
          state.picked = null;
          state.done = false;
          render();
        };
        return;
      }

      if (state.done) {
        hostEl.innerHTML = `<div style="margin:8px 0;padding:10px;border:1.5px solid ${vCol};border-radius:10px;background:var(--panel)">
          <div style="font-size:12px;color:var(--mut)">نتيجة القياس البايزي (BKT) — ${node.id}</div>
          <div style="font-size:15px;font-weight:800;color:${vCol};margin:4px 0">${verdict} · (${state.correct}/${state.asked})</div>
          <div style="font-size:12px;color:var(--mut);margin-bottom:8px">تم تحديث لون العقدة وحساب مسار التعلم على الخريطة مباشرة.</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button type="button" class="chip" id="dq-retry">إعادة القياس بأسئلة جديدة</button>
            <button type="button" class="chip mvb" id="dq-lp" aria-pressed="true">⇢ عرض مسار التعلم لهذه المهارة</button>
          </div>
        </div>`;
        hostEl.querySelector('#dq-retry').onclick = () => {
          state.seed = (Date.now() ^ (Math.random() * 1e6)) >>> 0;
          state.items = generateSession(node.id, state.seed);
          state.idx = 0;
          state.picked = null;
          state.done = false;
          render();
        };
        hostEl.querySelector('#dq-lp').onclick = () => {
          const lpBtn = document.getElementById('lp');
          if (lpBtn && lpBtn.getAttribute('aria-pressed') !== 'true') lpBtn.click();
        };
        return;
      }

      const it = state.items[state.idx];
      const mf = s => (window.QED_MATH ? window.QED_MATH.fmt(s) : s);
      hostEl.innerHTML = `<div style="margin:8px 0;padding:10px;border:1.5px solid var(--bd-strong);border-radius:10px;background:var(--panel)">
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;color:var(--mut);margin-bottom:6px">
          <span>سؤال ${state.idx + 1} / ${state.items.length} · ${node.id}</span>
          <span style="color:${vCol};font-weight:700">BKT: ${Math.round(state.pL * 100)}%</span>
        </div>
        <div dir="auto" style="font-size:14px;font-weight:700;line-height:1.65;margin-bottom:8px;color:var(--ink)">${mf(it.q)}</div>
        <div style="display:flex;gap:4px;align-items:center;margin-bottom:8px;font-size:11px;color:var(--mut)">
          <span>ثقتك:</span>
          ${[['sure','واثق'],['unsure','ربما'],['guess','خمّنت']].map(([k, lb]) =>
            `<button type="button" class="chip dq-c" data-c="${k}" aria-pressed="${state.conf === k}" style="padding:2px 8px;font-size:11px">${lb}</button>`
          ).join('')}
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
          ${it.opts.map((o, i) => {
            let st = 'border:1.5px solid var(--bd);background:var(--subtle);color:var(--ink)';
            if (state.picked !== null) {
              if (o.ok) st = 'border:1.5px solid var(--qed-ok);background:rgba(14,116,75,.12);color:var(--ink);font-weight:700';
              else if (i === state.picked) st = 'border:1.5px solid #E5484D;background:rgba(229,72,77,.12);color:#E5484D';
            }
            return `<button type="button" class="dq-opt" data-i="${i}" ${state.picked !== null ? 'disabled' : ''} dir="auto" style="${st};border-radius:8px;padding:7px 8px;font-size:12.5px;cursor:pointer;text-align:center">${mf(o.v)}</button>`;
          }).join('')}
        </div>
        ${state.picked !== null ? `
          <div style="margin-top:8px;padding:7px 9px;border-radius:8px;font-size:12px;line-height:1.6;border:1px solid ${it.opts[state.picked].ok ? 'var(--qed-ok)' : '#E5484D'};color:${it.opts[state.picked].ok ? 'var(--qed-ok)' : '#E5484D'}">
            <b>${it.opts[state.picked].ok ? '✓ صحيح — ' : '✗ تشخيص الخطأ: '}</b>${mf(it.opts[state.picked].why)}
          </div>
          <div style="margin-top:8px;text-align:left">
            <button type="button" class="chip mvb" id="dq-next" aria-pressed="true" style="font-size:12px">
              ${state.idx + 1 < state.items.length ? 'السؤال التالي ←' : 'إنهاء وحفظ النتيجة'}
            </button>
          </div>
        ` : ''}
      </div>`;

      hostEl.querySelectorAll('.dq-c').forEach(b => b.onclick = () => { state.conf = b.dataset.c; render(); });
      hostEl.querySelectorAll('.dq-opt').forEach(b => b.onclick = () => {
        const i = +b.dataset.i;
        state.picked = i;
        const ok = it.opts[i].ok;
        state.pL = bktUpdate(state.pL, ok, state.conf);
        state.asked += 1;
        if (ok) state.correct += 1;
        const all = loadStore();
        all[node.id] = { pL: state.pL, asked: state.asked, correct: state.correct, at: Date.now() };
        saveStore(all);
        if (typeof onUpdate === 'function') onUpdate(node.id, state.pL, all);
        // On wrong answer, switch explorer visual to Act 2 misconception SVG automatically
        if (!ok) {
          const misBtn = document.querySelector('#exvex [data-p="misconception"]');
          if (misBtn) misBtn.click();
        }
        render();
      });
      const nxt = hostEl.querySelector('#dq-next');
      if (nxt) nxt.onclick = () => {
        if (state.idx + 1 < state.items.length) {
          state.idx += 1;
          state.picked = null;
        } else {
          state.done = true;
        }
        render();
      };
    }

    render();
  }

  window.QED_DIAG = {
    GEN,
    bktUpdate,
    generateSession,
    mountDiagQuiz,
    loadStore,
  };
})();

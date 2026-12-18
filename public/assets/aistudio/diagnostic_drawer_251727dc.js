// ═══════════════════════════════════════════════════════════════════
// QED Diagnostic & Remediation Drawer — Clean Modular Architecture
// Two distinct surfaces: Docked 370px Drawer + Full-Screen Blueprint
// ═══════════════════════════════════════════════════════════════════
(() => {
  const EXAMS = {
    '4am-int': {
      id: '4am-int',
      title: 'الوضعية الإدماجية 4AM (فيثاغورس · طالس · PGCD)',
      subtitle: 'دمج فيثاغورس والنسب المثلثية وطالس المباشرة والعكسية وPGCD مع عزل تراكم الخطأ',
      grade: '4AM',
      hasTimeline: false,
      items: [
        { code: 'س1', week: 6, label: 'حساب الوتر BC (فيثاغورس)', skills: ['3AM-009'], probe: 'في مثلث قائم في A حيث AB=3 و AC=4، هل BC = 5 أم 7؟', propagation: 'إذا أخطأ في BC ثم ضرب قيمته الخاطئة في 1/4 في س3، فطالس سليمة والخلل في فيثاغورس فقط.', plan: ['تفكيك العائق: التحقق أن الوتر أطول ضلع (BC² = AB² + AC²)', 'تدريب موجّه: مثلث قائم (6, 8, 10)', 'تحويل مستقل: AB=60, AC=144 ← BC=156 (0 تلميحات)', 'احتفاظ مؤجّل (5–7 أيام): مثلث (5, 12, 13)'] },
        { code: 'س2', week: 8, label: 'حساب tan(ABC) وقيس الزاوية', skills: ['4AM-005'], probe: 'في المثلث ABC القائم في A، ما الضلع المقابل وما الضلع المجاور للزاوية B؟', propagation: 'الخلط بين المقابل والمجاور يعكس نسبة tan (0.533 بدل 1.875).', plan: ['تفكيك العائق: تسمية الوتر والمقابل والمجاور حول الزاوية B قبل القانون', 'تدريب موجّه: مثلث (3, 4, 5) وحساب tan و cos', 'تحويل مستقل: tan(B)=144/60=2.4 ← 67° (0 تلميحات)', 'احتفاظ مؤجّل: حساب زاوية في (5, 12, 13)'] },
        { code: 'س3', week: 9, label: 'حساب AN و MN (طالس المباشرة)', skills: ['4AM-004'], probe: 'بفرض BC=204m جاهزة وAM=24m وAB=96m، احسب MN فقط (لعزل تراكم خطأ س1).', propagation: 'النجاح في المسبار يعفي التلميذ تماماً من معالجة طالس المباشرة.', plan: ['تفكيك العائق: عزل المثلث الصغير AMN فوق الكبير ABC من الرأس A', 'تدريب موجّه: AB=8, BC=12, AM=2 ← MN=3', 'تحويل مستقل: AB=60, BC=156, AM=20 ← MN=52', 'احتفاظ مؤجّل: نسبة 1/5 بأطوال جديدة'] },
        { code: 'س4', week: 10, label: 'إثبات توازي (MP)//(AC) (عكس طالس)', skills: ['4AM-004'], probe: 'للبرهان على (MP)//(AC)، من أي رأس نبدأ النسب: A أم B؟ وما طول BP؟', propagation: 'عدم طرح CP من BC يعطي 51/204 بدل 153/204.', plan: ['تفكيك العائق: توحيد الرأس المشترك B وحساب BM و BP في سطر مستقل', 'تدريب موجّه: مقارنة BM/BA و BP/BC مع شرط الترتيب', 'تحويل مستقل: BM=40/60 = BP=104/156 = 2/3', 'احتفاظ مؤجّل: عكس طالس بنسبة 4/5'] },
        { code: 'س5–س6', week: 4, label: 'المسافة القصوى PGCD وعدد الأشجار', skills: ['4AM-001', '4AM-017'], probe: 'على مثلث أضلاعه 3, 4, 5 ومسافة 1m، كم شجرة على المحيط: 12 أم 15؟', propagation: 'إضافة +1 لكل ضلع في مضلع مغلق تعطي 43 شجرة بتكرار عدّ الرؤوس الثلاثة.', plan: ['تفكيك العائق: مثال مضاد على مثلث (3, 4, 5) لإثبات قاعدة المحيط ÷ PGCD', 'تدريب موجّه: PGCD(210; 150) وتوزيع على محيط', 'تحويل مستقل: PGCD(60; 144; 156)=12 ← 30 شجرة', 'احتفاظ مؤجّل: PGCD(315; 225) ومسألة تقسيم'] }
      ],
      presets: [
        { name: 'مثال: تراكم خطأ فيثاغورس', states: { 'س1': 'gap_suspected', 'س2': 'verified', 'س3': 'uncertain', 'س4': 'verified', 'س5–س6': 'verified' }, probes: { 'س1:3AM-009': 'gap' } },
        { name: 'مثال: فجوات عكس طالس وPGCD', states: { 'س1': 'verified', 'س2': 'verified', 'س3': 'verified', 'س4': 'gap_suspected', 'س5–س6': 'gap_suspected' }, probes: { 'س4:4AM-004': 'gap', 'س5–س6:4AM-001': 'gap' } }
      ]
    },
    '4am-full': {
      id: '4am-full',
      title: 'التقويم الشامل 4AM (المقاطع 1–7)',
      subtitle: 'ربط مقاطع السنة الرابعة متوسط السبعة حسب التدرّج الزمني (الأسابيع 1–32)',
      grade: '4AM',
      hasTimeline: true,
      items: [
        { code: 'م1', week: 5, label: 'PGCD، الكسور، الجذور و x²=a', skills: ['4AM-001', '4AM-002', '4AM-003'], probe: 'هل √(9+16) = √9 + √16؟ وما كل حلول x²=16؟', propagation: 'الطرح قبل الضرب يعود لمكتسب قبلي (2AM-001 / 3AM-003).', plan: ['مثال مضاد √25=5≠7 والتحقق (-3)²=9', 'تدريب موجّه: √48-2√12+√27+√16', 'تحويل مستقل: PGCD(252;180) و 5x²-11=69', 'احتفاظ مؤجّل: 2x²-1=49'] },
        { code: 'م2', week: 11, label: 'طالس المباشرة والعكسية والنسب المثلثية', skills: ['4AM-004', '4AM-005'], probe: 'من الرأس B على [BC]=15 حيث CP=5: نأخذ 5/15 أم 10/15؟', propagation: 'خلل الوتر يعود لفيثاغورس (3AM-009).', plan: ['تلوين الرأس المشترك وتسمية أضلاع القائم', 'تدريب موجّه: مثلث (3,4,5) وطالس', 'تحويل مستقل: مثلث (9,12,15) وعكس طالس', 'احتفاظ مؤجّل: مثلث (5,12,13)'] },
        { code: 'م3', week: 16, label: 'الحساب الحرفي: المتطابقات، النشر والتحليل', skills: ['4AM-006'], probe: 'هل (x+3)² = x²+9؟ قارن الطرفين عند x=2.', propagation: 'نسيان توزيع (-) يعود لـ 3AM-011.', plan: ['مثال مضاد بالمساحة (2+3)²=25≠13', 'تدريب موجّه: (3x-1)²-(3x-1)(x+2)', 'تحويل مستقل: تحليل (2x+5)²-9', 'احتفاظ مؤجّل: (x-4)²-(x-4)(2x+1)'] },
        { code: 'م4', week: 20, label: 'معادلة الجداء المعدوم والمتراجحات', skills: ['4AM-007'], probe: 'في -2x ≤ 6: هل الحل x ≤ -3 أم x ≥ -3؟ اختبر x=0.', propagation: 'خطأ النقل يعود لمعادلات 3AM-012.', plan: ['مثال مضاد 2<5 مقابل -2>-5', 'تدريب موجّه: 2x+1 > 5x-8', 'تحويل مستقل: x-7 ≥ 6x+8 وتمثيلها', 'احتفاظ مؤجّل: 4-3x ≤ 13'] },
        { code: 'م5', week: 24, label: 'الأشعة والانسحاب والمعالم في المستوي', skills: ['4AM-008', '4AM-009'], probe: 'لـ A(1;2) و B(5;5)، هل فاصلة الشعاع AB هي 1-5 أم 5-1؟', propagation: 'خطأ طرح الأعداد السالبة يعود لـ 2AM-009.', plan: ['تتبع الانتقال على المعلم (النهاية − البداية)', 'تدريب موجّه: A(-2;1), B(4;9)', 'تحويل مستقل: A(0;-3), B(5;9)', 'احتفاظ مؤجّل: A(-3;-1), B(1;2)'] },
        { code: 'م6', week: 28, label: 'جملة معادلتين والدالة الخطية والتآلفية', skills: ['4AM-010', '4AM-011', '4AM-012'], probe: 'لإيجاد a من f(1)=5 و f(4)=11: نكتب (11-5)/(4-1) أم العكس؟', propagation: 'خلط الصورة والسابقة يعيق حل مسألة مقارنة التسعيرتين.', plan: ['الربط بميل المستقيم Δy/Δx', 'تدريب موجّه: g(2)=7, g(5)=16 وجملة', 'تحويل مستقل: h(1)=1, h(3)=9 وجملة', 'احتفاظ مؤجّل: حل جملة بالجمع'] },
        { code: 'م7', week: 32, label: 'الدوران، الكرة والجلّة، والإحصاء (الوسيط)', skills: ['4AM-013', '4AM-014', '4AM-015', '4AM-016'], probe: 'في 16, 8, 12, 19, 10: هل نأخذ الوسيط قبل الترتيب التصاعدي؟', propagation: 'الخلط بين الرتبة في التكرار المجمع وبين القيمة الأصلية.', plan: ['التمييز بين R² و R³ وفرض الترتيب قبل الوسيط', 'تدريب موجّه: كرة R=6 وسلسلة فردية', 'تحويل مستقل: وسيط سلسلة زوجية (6 قيم)', 'احتفاظ مؤجّل: زاوية محيطية 35° ومدى'] }
      ],
      presets: [
        { name: 'مثال: نهاية ف1 (جذور وطالس)', week: 11, states: { 'م1': 'gap_suspected', 'م2': 'uncertain' }, probes: { 'م1:4AM-003': 'gap' } },
        { name: 'مثال: جاهزية BEM (متراجحات ودوال)', week: 32, states: { 'م1': 'verified', 'م2': 'verified', 'م3': 'verified', 'م4': 'gap_suspected', 'م5': 'verified', 'م6': 'gap_suspected', 'م7': 'uncertain' }, probes: { 'م4:4AM-007': 'gap', 'م6:4AM-012': 'gap' } }
      ]
    },
    '3am-full': {
      id: '3am-full',
      title: 'التقويم الشامل 3AM (المقاطع 1–7)',
      subtitle: 'ربط مقاطع السنة الثالثة متوسط السبعة حسب التدرّج الزمني (الأسابيع 1–32)',
      grade: '3AM',
      hasTimeline: true,
      items: [
        { code: 'م1', week: 5, label: 'الأعداد النسبية والكسور والناطقة', skills: ['3AM-001', '3AM-002', '3AM-003'], probe: 'احسب (-4)+(-6) و (-4)×(-6) وقارن الإشارتين.', propagation: 'تطبيق قاعدة جداء الإشارات على الجمع (-4)+(-6)=+10.', plan: ['مثال مضاد بالربح والخسارة', 'تدريب موجّه: سلاسل ناطقة مع المقلوب', 'تحويل مستقل: (-4)(-3)-(-20)/4', 'احتفاظ مؤجّل: (-5)+(-7)(-2)'] },
        { code: 'م2', week: 11, label: 'تقايس المثلثات ومستقيم المنتصفين', skills: ['3AM-004', '3AM-005'], probe: 'هل تساوي الزوايا الثلاث يكفي لإثبات تقايس مثلثين؟', propagation: 'عدم التمييز بين التشابه والتقايس أو نسيان نصف الضلع.', plan: ['مثال مضاد بمثلثين متقايسي الأضلاع (3 و 6)', 'تدريب موجّه: FG=12 ← MN=6', 'تحويل مستقل: خاصية مستقيم المنتصفين العكسية', 'احتفاظ مؤجّل: BC=9 ← IJ=4.5'] },
        { code: 'م3', week: 16, label: 'القوى ذات أسس نسبية والكتابة العلمية', skills: ['3AM-006', '3AM-007'], probe: 'هل 2⁻³ عدد سالب؟ وما قيمته الكسرية؟', propagation: 'الخلط بين إشارة الأس وإشارة العدد، وأولوية القوى 3×2².', plan: ['جدول تنازلي لقوى 2 حتى 2⁻¹=1/2', 'تدريب موجّه: تبسيط قوى 10', 'تحويل مستقل: 0.00072 = 7.2×10⁻⁴', 'احتفاظ مؤجّل: 450×10⁻⁵'] },
        { code: 'م4', week: 20, label: 'المثلث القائم والدائرة وفيثاغورس و cos', skills: ['3AM-008', '3AM-009', '3AM-010'], probe: 'وتره 10 وضلع 6: هل الضلع الثالث √(10²+6²) أم √(10²-6²)؟', propagation: 'تطبيق الجمع آلياً في فيثاغورس يعطي ضلعاً أطول من الوتر.', plan: ['تلوين الوتر المقابل للقائمة أولاً', 'تدريب موجّه: مثلث (3,4,5) والمتوسط', 'تحويل مستقل: (5,12,13) وحساب cos', 'احتفاظ مؤجّل: (9,12,15)'] },
        { code: 'م5', week: 24, label: 'الحساب الحرفي والنشر والمعادلات', skills: ['3AM-011', '3AM-012'], probe: 'احذف الأقواس وبسّط: 10 - (x - 4).', propagation: 'نسيان توزيع (-) على الحد الثاني يعطي 6-x بدل 14-x.', plan: ['التحقق بالتعويض العددي x=2', 'تدريب موجّه: (x+2)(x-3)-(2x-1)', 'تحويل مستقل: 7x-5=3x+11', 'احتفاظ مؤجّل: 6x-9=2x+7'] },
        { code: 'م6', week: 28, label: 'الانسحاب والهرم المنتظم ومخروط الدوران', skills: ['3AM-013', '3AM-014'], probe: 'موشور حجمه 90 cm³، ما حجم هرم له نفس القاعدة والارتفاع؟', propagation: 'نسيان معامل الثلث (÷3) في المجسمات المدبّبة.', plan: ['مقارنة بصرية: 3 أهرامات تملأ موشوراً', 'تدريب موجّه: هرم 4×6 و h=9', 'تحويل مستقل: مخروط R=6, h=5', 'احتفاظ مؤجّل: هرم مربع 9×9 و h=4'] },
        { code: 'م7', week: 32, label: 'التناسبية (d=v×t) والمتوسط المتوازن', skills: ['3AM-015', '3AM-016'], probe: 'كم تساوي 1h 30min بالساعات العشرية: 1.3h أم 1.5h؟', propagation: 'الخلط بين النظام الستيني والعشري (30÷60 = 0.5).', plan: ['جدول تحويل الدقائق (15, 30, 45 د)', 'تدريب موجّه: 180km في 2h15min', 'تحويل مستقل: 210km في 2h30min', 'احتفاظ مؤجّل: 2h45min = 2.75h'] }
      ],
      presets: [
        { name: 'مثال: نهاية ف1 3AM', week: 11, states: { 'م1': 'gap_suspected', 'م2': 'uncertain' }, probes: { 'م1:3AM-001': 'gap' } },
        { name: 'مثال: نهاية ف2 3AM', week: 24, states: { 'م1': 'verified', 'م2': 'verified', 'م3': 'gap_suspected', 'م4': 'gap_suspected', 'م5': 'uncertain' }, probes: { 'م3:3AM-007': 'gap', 'م4:3AM-009': 'gap' } }
      ]
    }
  };

  const ST_COLOR = { unmeasured: '#64748B', verified: '#15803D', uncertain: '#B45309', gap_suspected: '#D92D20' };
  const ST_LABEL = { unmeasured: 'غير مُقاس', verified: 'متقَن', uncertain: 'مسبار', gap_suspected: 'فجوة مؤكدة' };
  const SEG_BTNS = [['verified', 'متقَن'], ['uncertain', 'مسبار'], ['gap_suspected', 'أخفق']];

  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  let curExamId = '4am-int';
  let curWeek = 11;
  let drawerOpen = false;
  let fullOpen = false;
  const itemStates = Object.create(null);
  const skillProbe = Object.create(null);

  const getState = code => itemStates[curExamId + ':' + code] || 'unmeasured';
  const setState = (code, st) => { itemStates[curExamId + ':' + code] = st; };
  const getProbe = (it, sid) => skillProbe[curExamId + ':' + it.code + ':' + sid] || null;
  const activeItems = () => {
    const ex = EXAMS[curExamId];
    return ex.hasTimeline ? ex.items.filter(it => it.week <= curWeek) : ex.items;
  };
  const effState = it => {
    const st = getState(it.code);
    if (st !== 'gap_suspected') return st;
    return it.skills.some(s => getProbe(it, s) === 'gap') ? 'gap_suspected' : 'uncertain';
  };
  const skillStatusFromItem = (it, sid) => {
    const st = getState(it.code);
    if (st === 'verified' || st === 'uncertain') return st;
    const pr = getProbe(it, sid);
    if (pr === 'gap') return 'gap_suspected';
    if (pr === 'ok') return 'verified';
    return 'uncertain';
  };

  // Reverse index: skillId -> exam items touching it
  const SK2ITEMS = {};
  Object.values(EXAMS).forEach(ex => ex.items.forEach(it => it.skills.forEach(sk => (SK2ITEMS[sk] = SK2ITEMS[sk] || []).push({ ex, it }))));

  // Bi-directional bridge to QED Decortiqueur corpus (/api/decortiqueur/corpus?summary=1)
  let DEC_BY_SKILL = {};
  fetch('/api/decortiqueur/corpus?summary=1')
    .then(r => r.ok ? r.json() : null)
    .then(d => { if (d && d.by_skill) DEC_BY_SKILL = d.by_skill; })
    .catch(() => {});

  window.QED_EXAMCARD = function examCardHtml(sid) {
    const rows = (SK2ITEMS[sid] || []).map(({ ex, it }) => {
      const st = itemStates[ex.id + ':' + it.code] || 'unmeasured';
      const pr = skillProbe[ex.id + ':' + it.code + ':' + sid];
      const eff = st === 'gap_suspected' ? (it.skills.some(s => skillProbe[ex.id + ':' + it.code + ':' + s] === 'gap') ? 'gap_suspected' : 'uncertain') : st;
      return `<div style="margin:4px 0"><span class="dx-xs" style="color:${ST_COLOR[eff]}">${esc(it.code)} · ${esc(ST_LABEL[eff])}</span> — ${esc(it.label)}<br><small style="color:var(--mut)">${esc(ex.grade)} · المسبار: ${esc(it.probe)}${pr ? ' · ' + (pr === 'gap' ? 'فجوة' : 'سليمة') : ''}</small></div>`;
    }).join('');
    const decList = DEC_BY_SKILL[sid] || [];
    let evAll = {};
    try { evAll = JSON.parse(localStorage.getItem('qed_step_evidence_v1') || '{}') || {}; } catch (_) {}
    const ST_DOT = { mastered: '#1E6B45', assisted: '#B57614', failed: '#B83B28' };
    const decHtml = decList.length
      ? `<div class="dx-xcard" style="margin-top:8px;border-right:3px solid #1D4E89">
           <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:5px">
             <b>خطوات مفكّكة من dzexams (${decList.length} تمارين)</b>
             <a href="/decortiqueur?skill=${encodeURIComponent(sid)}" target="_blank" style="font-size:11px;font-weight:800;color:#1D4E89;text-decoration:underline">فتح الكل ↗</a>
           </div>
           ${decList.slice(0, 3).map(e => {
             const stMap = (evAll[e.id] && evAll[e.id].st) || {};
             const matchingSteps = (e.steps || []).filter(s => s.skill_id === sid).slice(0, 3);
             const stepRows = matchingSteps.map(s => {
               const sv = stMap[s.id] || '';
               const dot = ST_DOT[sv] ? `<span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:${ST_DOT[sv]};margin-inline-end:4px"></span>` : '';
               return `<div style="margin:2px 0 2px 6px;font-size:11.5px;color:var(--mut)">${dot}<a href="/decortiqueur?ex=${encodeURIComponent(e.id)}&step=${encodeURIComponent(s.id)}" target="_blank" style="color:inherit;text-decoration:none"><b style="color:#1D4E89">${esc(s.num || s.id)}</b> ${esc(s.title)}</a></div>`;
             }).join('');
             return `<div style="margin:5px 0;padding-top:4px;border-top:1px dashed var(--bd)">
               <div style="display:flex;justify-content:space-between;align-items:center;gap:4px;font-size:12px">
                 <a href="/decortiqueur?ex=${encodeURIComponent(e.id)}" target="_blank" style="color:inherit;text-decoration:none;font-weight:700"><span style="font-family:monospace;color:#B83B28">${esc(e.id)}</span> — ${esc(e.title)}</a>
                 <button type="button" onclick="window.QED_TRACE_EXERCISE&&window.QED_TRACE_EXERCISE('${esc(e.id)}',true)" style="font-size:10.5px;font-weight:800;color:#1D4E89;background:#EEF3FA;border:1px solid #1D4E89;border-radius:3px;padding:1px 6px;cursor:pointer;white-space:nowrap">تتبّع على الخريطة</button>
               </div>
               ${stepRows}
             </div>`;
           }).join('')}
         </div>`
      : '';
    return (rows ? `<div class="dx-xcard" id="dxExCard"><b>مرتبط بالامتحان</b>${rows}</div>` : '') + decHtml;
  };

  function mountDom() {
    const drawer = document.createElement('aside');
    drawer.id = 'dxDrawer';
    drawer.setAttribute('aria-label', 'التشخيص والعلاج');
    drawer.innerHTML = `
      <div class="dxd-head">
        <h3 class="dxd-title">التشخيص والعلاج</h3>
        <div class="dxd-actions">
          <button type="button" class="dxd-icon-btn" id="dxdExpand" title="عرض المخطط الكامل">⤢ المخطط</button>
          <button type="button" class="dxd-icon-btn" id="dxdClose" aria-label="إغلاق">✕</button>
        </div>
      </div>
      <div class="dxd-ctrl">
        <div class="dxd-sel-row">
          <select class="dxd-select" id="dxdExamSel" aria-label="اختر الامتحان">
            ${Object.values(EXAMS).map(ex => `<option value="${ex.id}">${esc(ex.title)}</option>`).join('')}
          </select>
          <div class="dxd-menu-wrap">
            <button type="button" class="dxd-icon-btn" id="dxdMenuBtn" title="خيارات وأمثلة">⋯</button>
            <div class="dxd-menu" id="dxdMenu"></div>
          </div>
        </div>
        <div class="dxd-week" id="dxdWeekRow" style="display:none">
          <span>التدرّج:</span>
          <input type="range" id="dxdWeek" min="5" max="32" value="11">
          <b id="dxdWeekVal">أسبوع 11</b>
        </div>
      </div>
      <div class="dxd-list" id="dxdList"></div>
      <div class="dxd-foot" id="dxdFoot">
        <div class="dxd-stats">
          <span class="dxd-stats-nums" id="dxdStats"></span>
          <button type="button" class="dxd-icon-btn" id="dxdClear" style="padding:0 4px">مسح</button>
        </div>
        <button type="button" class="dxd-cta" id="dxdTreat" style="display:none">▶ مسار العلاج على الخريطة</button>
      </div>
    `;

    const full = document.createElement('section');
    full.id = 'dxFullModal';
    full.setAttribute('aria-label', 'المخطط الكامل للتشخيص والعلاج');
    full.innerHTML = `
      <div class="dxf-bar">
        <b id="dxfTitle" style="font-size:14.5px"></b>
        <div style="display:flex;align-items:center;gap:8px">
          <button type="button" class="chip" id="dxfExport">تصدير SVG</button>
          <button type="button" class="chip" id="dxfClose">✕ إغلاق</button>
        </div>
      </div>
      <div class="dxf-body">
        <div class="dxf-svg-box" id="dxfSvgHost"></div>
        <div class="dxf-plan-list" id="dxfPlanHost"></div>
      </div>
    `;

    document.body.append(drawer, full);
    return { drawer, full };
  }

  function syncHeaderOffset() {
    const hdr = document.querySelector('header');
    if (hdr) document.documentElement.style.setProperty('--hdrH', hdr.offsetHeight + 'px');
  }

  function buildEvidenceMap() {
    const ev = {};
    const prio = { gap_suspected: 3, uncertain: 2, verified: 1, unmeasured: 0 };
    const touched = {};
    activeItems().forEach(it => {
      if (getState(it.code) === 'unmeasured') return;
      it.skills.forEach(sid => {
        const t = touched[sid] || (touched[sid] = { n: 0, ok: 0 });
        t.n++;
        const st = skillStatusFromItem(it, sid);
        if (st === 'verified') t.ok++;
        const prev = ev[sid];
        if (!prev || prio[st] > prio[prev.status]) ev[sid] = { status: st, estimate: null, source: 'teacher-exam' };
      });
    });
    Object.keys(ev).forEach(sid => { ev[sid].asked = touched[sid].n; ev[sid].correct = touched[sid].ok; });
    return ev;
  }

  function syncToMap() {
    const ex = EXAMS[curExamId];
    const ev = buildEvidenceMap();
    const ib = {};
    activeItems().forEach(it => {
      const st = effState(it);
      it.skills.forEach(sid => (ib[sid] = ib[sid] || []).push({ code: it.code, st }));
    });
    if (typeof window.setItemBadges === 'function') window.setItemBadges(ib);
    if (Object.keys(ev).length) {
      if (typeof window.applyMastery === 'function') window.applyMastery({ student: ex.title, evidence: ev, source: 'exam-diagnostic-bridge' });
    } else {
      if (typeof window.clearMastery === 'function') window.clearMastery('exam-diagnostic-bridge');
    }
    const mvBtn = document.getElementById('mv');
    if (Object.keys(ev).length && mvBtn && mvBtn.getAttribute('aria-pressed') !== 'true') mvBtn.click();
    else if (typeof window.paint === 'function') window.paint();

    const card = document.getElementById('dxExCard');
    if (card && window.pin) {
      const tmp = document.createElement('div');
      tmp.innerHTML = window.QED_EXAMCARD(window.pin);
      if (tmp.firstElementChild) card.replaceWith(tmp.firstElementChild);
    }
  }

  function jumpToSkill(sid, skills) {
    if (fullOpen) setFullOpen(false);
    syncToMap();
    if (typeof window.QED_JUMP_SKILL === 'function') window.QED_JUMP_SKILL(sid, skills);
  }

  function renderBlueprintSvg(items) {
    const N = window.QED_NODES || {};
    const P = window.QED_PREREQS || {};
    const rowH = 74, topPad = 48, W = 940;
    const H = Math.max(220, topPad + items.length * rowH + 20);
    const cols = [
      { x: 740, w: 180, title: '1. بنود الامتحان' },
      { x: 515, w: 190, title: '2. المهارات في الخريطة' },
      { x: 270, w: 210, title: '3. المسبار الفارق / القبلي' },
      { x: 20, w: 215, title: '4. الخطة العلاجية' }
    ];
    let out = `<svg id="dxBlueprintSvg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" dir="rtl" font-family="Tajawal, sans-serif">`;
    out += `<rect x="0" y="0" width="${W}" height="${H}" fill="var(--panel)"/>`;
    cols.forEach(c => {
      out += `<line x1="${c.x}" y1="34" x2="${c.x + c.w}" y2="34" stroke="var(--ink)" stroke-width="1.5"/>`;
      out += `<text x="${c.x + c.w / 2}" y="24" text-anchor="middle" font-size="12.5" font-weight="800" fill="var(--ink)">${c.title}</text>`;
    });
    items.forEach((it, idx) => {
      const y = topPad + idx * rowH, cy = y + 28, st = effState(it), strokeCol = ST_COLOR[st];
      out += `<path d="M 740 ${cy} C 722 ${cy}, 722 ${cy}, 705 ${cy}" fill="none" stroke="${strokeCol}" stroke-width="1.6"/>`;
      out += `<path d="M 515 ${cy} C 498 ${cy}, 498 ${cy}, 480 ${cy}" fill="none" stroke="${strokeCol}" stroke-width="${st === 'verified' ? 1 : 1.6}" ${st === 'verified' ? 'stroke-dasharray="3 3"' : ''}/>`;
      out += `<path d="M 270 ${cy} C 252 ${cy}, 252 ${cy}, 235 ${cy}" fill="none" stroke="${strokeCol}" stroke-width="${st === 'gap_suspected' ? 2 : 1}" ${st !== 'gap_suspected' ? 'stroke-dasharray="3 3"' : ''}/>`;
      out += `<rect x="740" y="${y}" width="180" height="56" rx="2" fill="var(--subtle)" stroke="${strokeCol}" stroke-width="${st === 'unmeasured' ? 1 : 1.8}"/>`;
      out += `<text x="912" y="${y + 20}" text-anchor="start" font-size="12" font-weight="800" fill="var(--ink)">${esc(it.code)} · ${esc(it.label.slice(0, 22))}</text>`;
      out += `<text x="912" y="${y + 40}" text-anchor="start" font-size="10.5" font-weight="700" fill="${strokeCol}">${esc(ST_LABEL[st])}</text>`;
      const skStr = it.skills.join(' · ');
      const firstN = N[it.skills[0]];
      const skName = firstN ? firstN.name.slice(0, 26) : skStr;
      out += `<g style="cursor:pointer" data-jump="${it.skills[0]}"><rect x="515" y="${y}" width="190" height="56" rx="2" fill="var(--panel)" stroke="${strokeCol}" stroke-width="1.3"/>`;
      out += `<text x="698" y="${y + 20}" text-anchor="start" font-size="11.5" font-weight="800" font-family="JetBrains Mono, monospace" fill="var(--ink)">${esc(skStr)}</text>`;
      out += `<text x="698" y="${y + 40}" text-anchor="start" font-size="10.5" fill="var(--mut)">${esc(skName)}</text></g>`;
      const prereqs = [...new Set(it.skills.flatMap(s => (P[s] || []).filter(e => e.w === 'n').map(e => e.s)))].slice(0, 3);
      out += `<rect x="270" y="${y}" width="210" height="56" rx="2" fill="var(--panel)" stroke="${st === 'uncertain' ? '#B45309' : 'var(--bd-strong)'}" stroke-width="${st === 'uncertain' ? 1.8 : 1}"/>`;
      out += `<text x="472" y="${y + 20}" text-anchor="start" font-size="11" font-weight="700" fill="var(--ink)">${esc(it.probe.slice(0, 30))}…</text>`;
      out += `<text x="472" y="${y + 40}" text-anchor="start" font-size="10.5" fill="var(--mut)">قبلي: ${esc(prereqs.length ? prereqs.join('، ') : 'تأسيسية')}</text>`;
      const remTitle = st === 'verified' ? 'لا حاجة لمعالجة' : st === 'uncertain' ? 'تطبيق المسبار الفارق' : st === 'gap_suspected' ? 'خطة علاج (4 مراحل)' : 'غير مُقاس';
      const remSub = st === 'gap_suspected' ? it.plan[0].slice(0, 28) + '…' : st === 'uncertain' ? 'يفصل بين التراكم والفجوة' : '—';
      out += `<rect x="20" y="${y}" width="215" height="56" rx="2" fill="${st === 'gap_suspected' ? 'rgba(217,45,32,0.06)' : 'var(--panel)'}" stroke="${st === 'gap_suspected' ? '#D92D20' : 'var(--bd-strong)'}" stroke-width="${st === 'gap_suspected' ? 1.8 : 1}"/>`;
      out += `<text x="227" y="${y + 20}" text-anchor="start" font-size="11.5" font-weight="800" fill="${strokeCol}">${esc(remTitle)}</text>`;
      out += `<text x="227" y="${y + 40}" text-anchor="start" font-size="10.5" fill="var(--mut)">${esc(remSub)}</text>`;
    });
    out += `</svg>`;
    return out;
  }

  let ui = null;
  let setFullOpen = () => {};

  function render() {
    const ex = EXAMS[curExamId];
    const N = window.QED_NODES || {};
    const P = window.QED_PREREQS || {};
    const items = activeItems();

    // Timeline slider visibility
    const weekRow = document.getElementById('dxdWeekRow');
    weekRow.style.display = ex.hasTimeline ? 'flex' : 'none';
    document.getElementById('dxdWeek').value = curWeek;
    document.getElementById('dxdWeekVal').textContent = 'أسبوع ' + curWeek;

    // Context menu (presets + clear)
    const menu = document.getElementById('dxdMenu');
    menu.innerHTML = (ex.presets || []).map((pr, i) => `<button type="button" data-pr="${i}">${esc(pr.name)}</button>`).join('') +
      `<div class="dxd-mdiv"></div><button type="button" data-act="clear">مسح كل الحالات</button>`;
    menu.querySelectorAll('[data-pr]').forEach(b => {
      b.onclick = () => {
        const pr = ex.presets[Number(b.dataset.pr)];
        if (pr.week) curWeek = pr.week;
        ex.items.forEach(it => {
          setState(it.code, pr.states[it.code] || 'unmeasured');
          it.skills.forEach(s => {
            const pk = curExamId + ':' + it.code + ':' + s;
            if (pr.probes && pr.probes[it.code + ':' + s]) skillProbe[pk] = pr.probes[it.code + ':' + s];
            else delete skillProbe[pk];
          });
        });
        menu.classList.remove('open');
        render();
        syncToMap();
      };
    });
    const clrBtn = menu.querySelector('[data-act="clear"]');
    if (clrBtn) clrBtn.onclick = () => {
      ex.items.forEach(it => {
        setState(it.code, 'unmeasured');
        it.skills.forEach(s => delete skillProbe[curExamId + ':' + it.code + ':' + s]);
      });
      menu.classList.remove('open');
      if (typeof window.treatAllGaps === 'function') window.treatAllGaps(false);
      render();
      syncToMap();
    };

    // Exam items list
    const listEl = document.getElementById('dxdList');
    listEl.innerHTML = items.map(it => {
      const st = getState(it.code);
      const skLinks = it.skills.map(sid => `<button type="button" class="dxd-sk" data-jump="${sid}" title="${esc(N[sid] ? N[sid].name : sid)}">${sid} ↗</button>`).join('');
      const probeHtml = st === 'gap_suspected'
        ? `<div class="dxd-probe">
            <div class="dxd-probe-hint">المسبار: ${esc(it.probe)}</div>
            <div class="dxd-probe-items">${it.skills.map(sid => `
              <span class="dxd-pr">
                <bdi dir="ltr">${sid}</bdi>
                <button type="button" class="dxd-pb ${getProbe(it, sid) === 'gap' ? 'on-gap' : ''}" data-pcode="${it.code}" data-psk="${sid}" data-pv="gap">فجوة</button>
                <button type="button" class="dxd-pb ${getProbe(it, sid) === 'ok' ? 'on-ok' : ''}" data-pcode="${it.code}" data-psk="${sid}" data-pv="ok">سليمة</button>
              </span>`).join('')}
            </div>
          </div>`
        : '';
      return `
        <div class="dxd-row">
          <div class="dxd-row-top">
            <button type="button" class="dxd-row-title" data-row-jump="${it.code}"><span class="dxd-code">${esc(it.code)}</span>${esc(it.label)}</button>
            <span class="dxd-skills">${skLinks}</span>
          </div>
          <div class="dxd-seg">
            ${SEG_BTNS.map(([k, lbl]) => `<button type="button" class="${st === k ? 'on' : ''}" data-code="${it.code}" data-st="${k}">${lbl}</button>`).join('')}
          </div>
          ${probeHtml}
        </div>`;
    }).join('');

    listEl.querySelectorAll('.dxd-seg button').forEach(b => {
      b.onclick = () => {
        const cur = getState(b.dataset.code);
        setState(b.dataset.code, cur === b.dataset.st ? 'unmeasured' : b.dataset.st);
        render();
        syncToMap();
      };
    });
    listEl.querySelectorAll('.dxd-pb').forEach(b => {
      b.onclick = () => {
        const key = curExamId + ':' + b.dataset.pcode + ':' + b.dataset.psk;
        if (skillProbe[key] === b.dataset.pv) delete skillProbe[key];
        else skillProbe[key] = b.dataset.pv;
        render();
        syncToMap();
      };
    });
    listEl.querySelectorAll('[data-jump]').forEach(b => {
      b.onclick = () => jumpToSkill(b.dataset.jump);
    });
    listEl.querySelectorAll('[data-row-jump]').forEach(b => {
      b.onclick = () => {
        const it = items.find(x => x.code === b.dataset.rowJump);
        if (it) jumpToSkill(it.skills[0], it.skills);
      };
    });

    // Contextual footer (only shows when at least 1 item is measured)
    const cnt = { verified: 0, uncertain: 0, gap_suspected: 0, unmeasured: 0 };
    items.forEach(it => cnt[effState(it)]++);
    const measured = cnt.verified + cnt.uncertain + cnt.gap_suspected;
    const foot = document.getElementById('dxdFoot');
    foot.classList.toggle('on', measured > 0);
    if (measured > 0) {
      const parts = [];
      if (cnt.verified) parts.push(`<span style="color:#15803D">${cnt.verified} متقَنة</span>`);
      if (cnt.uncertain) parts.push(`<span style="color:#B45309">${cnt.uncertain} مسبار</span>`);
      if (cnt.gap_suspected) parts.push(`<span style="color:#D92D20">${cnt.gap_suspected} فجوة</span>`);
      document.getElementById('dxdStats').innerHTML = parts.join(' · ');
      const treatBtn = document.getElementById('dxdTreat');
      treatBtn.style.display = cnt.gap_suspected > 0 ? 'block' : 'none';
      const active = !!window.lpMulti;
      treatBtn.classList.toggle('active', active);
      treatBtn.textContent = active ? '■ إيقاف مسار العلاج' : `▶ مسار العلاج على الخريطة (${cnt.gap_suspected})`;
    }

    // Update full-screen blueprint if open
    if (fullOpen) {
      document.getElementById('dxfTitle').textContent = ex.title;
      const svgHost = document.getElementById('dxfSvgHost');
      svgHost.innerHTML = renderBlueprintSvg(items);
      svgHost.querySelectorAll('[data-jump]').forEach(el => { el.onclick = () => jumpToSkill(el.getAttribute('data-jump')); });
      const needs = items.filter(it => ['gap_suspected', 'uncertain'].includes(effState(it)));
      document.getElementById('dxfPlanHost').innerHTML = needs.length
        ? needs.map(it => {
            const st = effState(it);
            const prereqs = [...new Set(it.skills.flatMap(s => (P[s] || []).filter(e => e.w === 'n').map(e => e.s)))];
            return `<div class="dxf-plan-row">
              <h4 style="color:${ST_COLOR[st]}">${esc(it.code)} · ${esc(it.label)} (${ST_LABEL[st]})</h4>
              <p><b>المهارات:</b> ${it.skills.join('، ')}${prereqs.length ? ' · <b>المتطلبات القبلية:</b> ' + prereqs.join('، ') : ''}</p>
              <p><b>المسبار:</b> ${esc(it.probe)}</p>
              <p><b>عزل التراكم:</b> ${esc(it.propagation)}</p>
              ${st === 'gap_suspected' ? `<ol>${it.plan.map(s => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}
            </div>`;
          }).join('')
        : `<p style="color:var(--mut);font-size:13px">سجّل حالة «مسبار» أو «أخفق» على أي بند لعرض خطة العلاج المفصّلة.</p>`;
    }
  }

  function init() {
    const dxBtn = document.getElementById('dxBtn');
    if (!dxBtn) return;
    ui = mountDom();
    syncHeaderOffset();
    window.addEventListener('resize', syncHeaderOffset);

    function setDrawerOpen(open) {
      drawerOpen = !!open;
      syncHeaderOffset();
      ui.drawer.classList.toggle('open', drawerOpen);
      document.body.classList.toggle('dx-dock', drawerOpen);
      dxBtn.setAttribute('aria-pressed', String(drawerOpen));
      if (drawerOpen) render();
    }
    setFullOpen = open => {
      fullOpen = !!open;
      ui.full.classList.toggle('open', fullOpen);
      if (fullOpen) render();
    };

    dxBtn.onclick = () => setDrawerOpen(!drawerOpen);
    document.getElementById('dxdClose').onclick = () => setDrawerOpen(false);
    document.getElementById('dxdExpand').onclick = () => setFullOpen(true);
    document.getElementById('dxfClose').onclick = () => setFullOpen(false);
    document.getElementById('dxdExamSel').onchange = e => { curExamId = e.target.value; render(); syncToMap(); };
    document.getElementById('dxdWeek').oninput = e => { curWeek = Number(e.target.value); render(); syncToMap(); };
    document.getElementById('dxdMenuBtn').onclick = e => { e.stopPropagation(); document.getElementById('dxdMenu').classList.toggle('open'); };
    document.addEventListener('click', () => { const m = document.getElementById('dxdMenu'); if (m) m.classList.remove('open'); });
    document.getElementById('dxdClear').onclick = () => {
      const ex = EXAMS[curExamId];
      ex.items.forEach(it => {
        setState(it.code, 'unmeasured');
        it.skills.forEach(s => delete skillProbe[curExamId + ':' + it.code + ':' + s]);
      });
      if (typeof window.treatAllGaps === 'function') window.treatAllGaps(false);
      render();
      syncToMap();
    };
    document.getElementById('dxdTreat').onclick = () => {
      if (typeof window.treatAllGaps === 'function') window.treatAllGaps(!window.lpMulti);
      render();
    };
    document.getElementById('dxfExport').onclick = () => {
      const svgEl = document.getElementById('dxBlueprintSvg');
      if (!svgEl) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([svgEl.outerHTML], { type: 'image/svg+xml;charset=utf-8' }));
      a.download = `qed-diagnostic-${curExamId}.svg`;
      a.click();
    };
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        if (fullOpen) setFullOpen(false);
        else if (drawerOpen) setDrawerOpen(false);
      }
    });

    window.QED_DX = { open: () => setDrawerOpen(true), close: () => setDrawerOpen(false), render };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

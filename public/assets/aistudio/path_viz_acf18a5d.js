// ============================================================================
// QED Personalized Learning-Path Trajectory Visualizer (path_viz.js)
// Dedicated interactive stratified grade-lane DAG visualization for a single
// target skill, personalized to the student's live mastery map M[id] & BKT.
// ============================================================================
(function () {
  if (typeof document !== 'undefined' && !document.getElementById('qed-path-viz-css')) {
    const st = document.createElement('style');
    st.id = 'qed-path-viz-css';
    st.textContent = `
      #lpv-overlay {
        position: fixed;
        inset: 0;
        z-index: 60;
        background: var(--bg, #F8F7F4);
        color: var(--ink, #14121E);
        display: none;
        flex-direction: column;
        direction: rtl;
        font-family: 'IBM Plex Sans Arabic', system-ui, sans-serif;
      }
      #lpv-overlay.open { display: flex; }

      .lpv-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        flex-wrap: wrap;
        padding: 10px 18px;
        border-bottom: 1px solid var(--bd, rgba(20,18,30,.12));
        background: var(--panel, #FFFFFF);
        flex-shrink: 0;
      }
      .lpv-title-wrap {
        display: flex;
        align-items: center;
        gap: 10px;
        min-width: 0;
      }
      .lpv-badge {
        font-family: 'JetBrains Mono', monospace;
        font-size: 11px;
        font-weight: 700;
        padding: 3px 8px;
        border-radius: 4px;
        background: #6C22A6;
        color: #FFF;
        direction: ltr;
      }
      .lpv-h {
        margin: 0;
        font-size: 15px;
        font-weight: 700;
        line-height: 1.35;
      }
      .lpv-stats {
        display: flex;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
        font-size: 12px;
        color: var(--mut, #5A566B);
      }
      .lpv-stat-pill {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 3px 9px;
        border: 1px solid var(--bd, rgba(20,18,30,.12));
        border-radius: 4px;
        background: var(--subtle, #F3F1EC);
        color: var(--ink, #14121E);
        font-weight: 600;
      }
      .lpv-controls {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
      }
      .lpv-btn {
        border: 1px solid var(--bd, rgba(20,18,30,.16));
        background: var(--panel, #FFF);
        color: var(--ink, #14121E);
        border-radius: 5px;
        padding: 5px 10px;
        font-size: 12px;
        font-weight: 600;
        font-family: inherit;
        cursor: pointer;
        transition: border-color .15s, background .15s;
      }
      .lpv-btn:hover { border-color: #6C22A6; }
      .lpv-btn[aria-pressed="true"], .lpv-btn.primary {
        background: #6C22A6;
        border-color: #6C22A6;
        color: #FFF;
      }
      .lpv-btn.close {
        border-color: rgba(229,72,77,.4);
        color: #E5484D;
      }
      .lpv-btn.close:hover {
        background: #E5484D;
        color: #FFF;
      }

      /* Thin progress track */
      .lpv-prog-track {
        height: 3px;
        background: var(--bd, rgba(20,18,30,.1));
        width: 100%;
        flex-shrink: 0;
      }
      .lpv-prog-fill {
        height: 100%;
        background: var(--qed-ok, #0E744B);
        transition: width .28s ease;
      }

      /* Main scrollable horizontal/vertical stratified trajectory canvas */
      .lpv-stage {
        flex: 1;
        min-height: 0;
        overflow: auto;
        padding: 18px 22px;
        position: relative;
        background:
          radial-gradient(circle at 1px 1px, rgba(108,34,166,.07) 1px, transparent 0);
        background-size: 22px 22px;
      }
      .lpv-canvas-wrap {
        position: relative;
        min-width: max-content;
        padding: 10px 6px 24px;
      }
      .lpv-edges {
        position: absolute;
        inset: 0;
        pointer-events: none;
        overflow: visible;
      }
      .lpv-lanes {
        display: flex;
        flex-direction: row;
        align-items: flex-start;
        gap: 44px;
        position: relative;
        z-index: 2;
      }
      .lpv-lane {
        display: flex;
        flex-direction: column;
        gap: 14px;
        min-width: 215px;
        max-width: 235px;
      }
      .lpv-lane-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 5px 9px;
        border-bottom: 2px solid var(--lane-c, #6C22A6);
        font-size: 12px;
        font-weight: 700;
        color: var(--ink, #14121E);
      }
      .lpv-lane-code {
        font-family: 'JetBrains Mono', monospace;
        font-size: 11px;
        color: var(--lane-c, #6C22A6);
        direction: ltr;
      }

      /* Station card on the trajectory */
      .lpv-node {
        position: relative;
        background: var(--panel, #FFF);
        border: 1.5px solid var(--bd, rgba(20,18,30,.15));
        border-radius: 6px;
        padding: 10px 11px;
        cursor: pointer;
        transition: border-color .16s, transform .14s;
      }
      .lpv-node:hover {
        border-color: #6C22A6;
        transform: translateY(-1px);
      }
      .lpv-node.selected {
        border-color: #6C22A6;
        box-shadow: 0 0 0 2px rgba(108,34,166,.18);
      }
      .lpv-node.mastered {
        border-color: var(--qed-ok, #0E744B);
        background: color-mix(in srgb, var(--qed-ok, #0E744B) 5%, var(--panel, #FFF));
      }
      .lpv-node.next-up {
        border-color: #6C22A6;
        border-width: 2px;
        background: color-mix(in srgb, #6C22A6 6%, var(--panel, #FFF));
      }
      .lpv-node.gap {
        border-color: #E5484D;
        background: color-mix(in srgb, #E5484D 5%, var(--panel, #FFF));
      }
      .lpv-node.target {
        border-color: #6C22A6;
        border-width: 2px;
      }

      .lpv-node-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        margin-bottom: 6px;
      }
      .lpv-node-id {
        font-family: 'JetBrains Mono', monospace;
        font-size: 10.5px;
        font-weight: 700;
        color: var(--mut, #5A566B);
        direction: ltr;
      }
      .lpv-tag {
        font-size: 10px;
        font-weight: 700;
        padding: 1px 6px;
        border-radius: 3px;
        white-space: nowrap;
      }
      .lpv-tag.ok { background: rgba(14,116,75,.14); color: var(--qed-ok, #0E744B); }
      .lpv-tag.next { background: #6C22A6; color: #FFF; }
      .lpv-tag.gap { background: rgba(229,72,77,.14); color: #E5484D; }
      .lpv-tag.tgt { background: rgba(108,34,166,.14); color: #6C22A6; }
      .lpv-tag.wait { background: var(--subtle, #EFECE6); color: var(--mut, #5A566B); }

      .lpv-node-name {
        font-size: 12.5px;
        font-weight: 700;
        line-height: 1.5;
        color: var(--ink, #14121E);
        margin-bottom: 8px;
      }
      .lpv-node-foot {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        font-size: 11px;
        color: var(--mut, #5A566B);
        border-top: 1px solid var(--bd, rgba(20,18,30,.09));
        padding-top: 6px;
      }
      .lpv-ring-wrap {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        font-family: 'JetBrains Mono', monospace;
        font-size: 11px;
        font-weight: 700;
      }
      .lpv-chk {
        border: 1px solid var(--bd, rgba(20,18,30,.2));
        background: transparent;
        color: var(--ink, #14121E);
        border-radius: 4px;
        padding: 2px 7px;
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
        font-family: inherit;
      }
      .lpv-chk.on {
        background: var(--qed-ok, #0E744B);
        border-color: var(--qed-ok, #0E744B);
        color: #FFF;
      }

      /* Bottom inspector drawer */
      .lpv-foot {
        border-top: 1px solid var(--bd, rgba(20,18,30,.14));
        background: var(--panel, #FFF);
        padding: 12px 18px;
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 16px;
        flex-wrap: wrap;
        flex-shrink: 0;
        max-height: 36vh;
        overflow-y: auto;
      }
      .lpv-insp-info { flex: 1; min-width: 260px; }
      .lpv-insp-actions {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }
      .lpv-slider-wrap {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        font-size: 12px;
        font-weight: 600;
        padding: 4px 10px;
        border: 1px solid var(--bd, rgba(20,18,30,.14));
        border-radius: 5px;
        background: var(--subtle, #F3F1EC);
      }
      #lpv-diag-slot { width: 100%; margin-top: 6px; }

      /* Sidebar compact summary card */
      .lpv-side-box {
        margin: 10px 0;
        padding: 10px;
        border: 1px solid var(--bd, rgba(20,18,30,.14));
        border-radius: 6px;
        background: var(--subtle, #F5F3EE);
      }
      .lpv-side-prog {
        height: 5px;
        border-radius: 3px;
        background: var(--bd, rgba(20,18,30,.14));
        overflow: hidden;
        margin: 6px 0 8px;
      }
      .lpv-side-prog > i {
        display: block;
        height: 100%;
        background: var(--qed-ok, #0E744B);
      }
      .lpv-side-next {
        padding: 7px 9px;
        border-right: 3px solid #6C22A6;
        background: var(--panel, #FFF);
        border-radius: 4px;
        margin-bottom: 8px;
        font-size: 12px;
      }
    `;
    document.head.appendChild(st);
  }

  let overlay = null;
  let ctx = null;
  let state = {
    targetId: null,
    selectedId: null,
    hideMastered: false,
    showDiag: false,
  };

  function mf(s) {
    return window.QED_MATH ? window.QED_MATH.fmt(s) : String(s ?? '');
  }

  function ringSvg(val) {
    const pct = Math.round(Math.max(0, Math.min(1, val || 0)) * 100);
    const r = 8.5;
    const c = 2 * Math.PI * r;
    const off = c * (1 - pct / 100);
    const col = pct >= 70 ? 'var(--qed-ok, #0E744B)' : pct < 35 ? '#E5484D' : '#D97706';
    return `<svg width="22" height="22" viewBox="0 0 22 22" style="flex:none">
      <circle cx="11" cy="11" r="${r}" fill="none" stroke="rgba(128,128,140,.22)" stroke-width="2.4"/>
      <circle cx="11" cy="11" r="${r}" fill="none" stroke="${col}" stroke-width="2.4"
        stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}"
        transform="rotate(-90 11 11)" stroke-linecap="round"/>
    </svg><span style="color:${col}">${pct}%</span>`;
  }

  function computeDag(targetId) {
    const { N, P, M, GI, mins } = ctx;
    const all = new Set();
    const stk = [targetId];
    while (stk.length) {
      const id = stk.pop();
      if (all.has(id) || !N[id]) continue;
      all.add(id);
      (P[id] || []).forEach(e => {
        if (e.w === 'n' && N[e.s]) stk.push(e.s);
      });
    }
    const ids = [...all].sort((a, b) =>
      GI[N[a].g] - GI[N[b].g] || N[a].u - N[b].u || N[a].n - N[b].n
    );

    // Identify the exact #1 recommended next station:
    // earliest unmastered skill whose necessary prerequisites are all >= 0.70
    let nextId = null;
    for (const id of ids) {
      if ((M[id] || 0) >= 0.7) continue;
      const reqs = (P[id] || []).filter(e => e.w === 'n' && all.has(e.s));
      if (reqs.every(e => (M[e.s] || 0) >= 0.7)) {
        nextId = id;
        break;
      }
    }
    if (!nextId) nextId = ids.find(id => (M[id] || 0) < 0.7) || targetId;

    const masteredCount = ids.filter(id => (M[id] || 0) >= 0.7).length;
    const remMins = ids
      .filter(id => (M[id] || 0) < 0.7 || id === targetId)
      .reduce((acc, id) => acc + mins(N[id]), 0);
    const totalMins = ids.reduce((acc, id) => acc + mins(N[id]), 0);

    // Edges within the DAG
    const edges = [];
    ids.forEach(t => {
      (P[t] || []).forEach(e => {
        if (all.has(e.s) && e.w === 'n') edges.push({ s: e.s, t });
      });
    });

    return { ids, all, edges, nextId, masteredCount, remMins, totalMins };
  }

  function ensureOverlay() {
    if (overlay) return overlay;
    overlay = document.createElement('div');
    overlay.id = 'lpv-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-label', 'خريطة مسار التعلّم الشخصي');
    document.body.appendChild(overlay);
    addEventListener('keydown', e => {
      if (e.key === 'Escape' && overlay.classList.contains('open')) close();
    });
    return overlay;
  }

  function drawEdges(dag) {
    const svg = overlay.querySelector('.lpv-edges');
    const wrap = overlay.querySelector('.lpv-canvas-wrap');
    if (!svg || !wrap) return;
    const wr = wrap.getBoundingClientRect();
    const { M } = ctx;
    const paths = [];

    dag.edges.forEach(({ s, t }) => {
      const elS = wrap.querySelector(`.lpv-node[data-id="${CSS.escape(s)}"]`);
      const elT = wrap.querySelector(`.lpv-node[data-id="${CSS.escape(t)}"]`);
      if (!elS || !elT) return;
      const rs = elS.getBoundingClientRect();
      const rt = elT.getBoundingClientRect();

      // RTL flow: earlier grade lane is on the right -> later grade lane is on the left
      const sameCol = Math.abs(rs.left - rt.left) < 40;
      let d;
      if (sameCol) {
        const x1 = rs.left - wr.left + rs.width / 2;
        const y1 = rs.bottom - wr.top;
        const x2 = rt.left - wr.left + rt.width / 2;
        const y2 = rt.top - wr.top;
        d = `M ${x1} ${y1} L ${x2} ${y2}`;
      } else {
        const x1 = rs.left - wr.left;
        const y1 = rs.top - wr.top + rs.height / 2;
        const x2 = rt.right - wr.left;
        const y2 = rt.top - wr.top + rt.height / 2;
        const mx = (x1 + x2) / 2;
        d = `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`;
      }

      const bothOk = (M[s] || 0) >= 0.7 && (M[t] || 0) >= 0.7;
      const isFrontier = (M[s] || 0) >= 0.7 && t === dag.nextId;
      const isGap = (M[s] || 0) < 0.35;
      const stroke = bothOk
        ? 'var(--qed-ok, #0E744B)'
        : isFrontier
          ? '#6C22A6'
          : isGap
            ? '#E5484D'
            : 'rgba(108,34,166,.35)';
      const w = isFrontier ? 2.6 : bothOk ? 2 : 1.5;
      const dash = bothOk || isFrontier ? '' : 'stroke-dasharray="5 4"';
      paths.push(`<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" ${dash} opacity="${bothOk || isFrontier ? 0.92 : 0.72}"/>`);
    });

    svg.setAttribute('width', wrap.scrollWidth);
    svg.setAttribute('height', wrap.scrollHeight);
    svg.innerHTML = paths.join('');
  }

  function render() {
    if (!ctx || !state.targetId) return;
    ensureOverlay();
    const { N, M, GR, col, mins, getStudentName, onMasteryChange, onOpenInSidebar } = ctx;
    const target = N[state.targetId];
    if (!target) return;

    const dag = computeDag(state.targetId);
    if (!state.selectedId || !dag.all.has(state.selectedId)) {
      state.selectedId = dag.nextId;
    }

    const visibleIds = state.hideMastered
      ? dag.ids.filter(id => id === state.targetId || (M[id] || 0) < 0.7)
      : dag.ids;

    // Group visible stations by Algerian grade level (ordered earliest -> target)
    const gradeMeta = Object.fromEntries(GR.map(g => [g[0], g[1]]));
    const laneMap = new Map();
    visibleIds.forEach(id => {
      const g = N[id].g;
      if (!laneMap.has(g)) laneMap.set(g, []);
      laneMap.get(g).push(id);
    });

    const pctDone = dag.ids.length ? Math.round((dag.masteredCount / dag.ids.length) * 100) : 0;
    const sel = N[state.selectedId];
    const selVal = Math.round((M[sel.id] || 0) * 100);

    overlay.innerHTML = `
      <div class="lpv-bar">
        <div class="lpv-title-wrap">
          <span class="lpv-badge">${target.id}</span>
          <div>
            <h2 class="lpv-h">مسار التعلّم الشخصي: ${mf(target.name)}</h2>
            <div class="lpv-stats">
              <span class="lpv-stat-pill">التلميذ: ${getStudentName()}</span>
              <span class="lpv-stat-pill">التقدّم: ${dag.masteredCount} / ${dag.ids.length} (${pctDone}%)</span>
              <span class="lpv-stat-pill">الوقت المتبقي: ≈ ${dag.remMins} د</span>
              <span class="lpv-stat-pill">المستويات: ${laneMap.size}</span>
            </div>
          </div>
        </div>
        <div class="lpv-controls">
          <select id="lpv-target-sel" class="lpv-btn" aria-label="اختر المهارة الهدف" style="max-width:220px">
            ${Object.values(N).map(x => `<option value="${x.id}" ${x.id === state.targetId ? 'selected' : ''}>${x.id} — ${x.name}</option>`).join('')}
          </select>
          <button type="button" class="lpv-btn" id="lpv-toggle-hide" aria-pressed="${state.hideMastered}">
            ${state.hideMastered ? 'إظهار المتقَنة' : 'إخفاء المتقَنة (المسار المختصر)'}
          </button>
          <button type="button" class="lpv-btn" data-preset="zero" title="تصفير المسار لتلميذ مبتدئ">تلميذ مبتدئ (0%)</button>
          <button type="button" class="lpv-btn" data-preset="mid" title="محاكاة تلميذ متقدم جزئياً">متقدّم (65%)</button>
          <button type="button" class="lpv-btn close" id="lpv-close">✕ العودة للمجرة</button>
        </div>
      </div>

      <div class="lpv-prog-track"><div class="lpv-prog-fill" style="width:${pctDone}%"></div></div>

      <div class="lpv-stage">
        <div class="lpv-canvas-wrap">
          <svg class="lpv-edges"></svg>
          <div class="lpv-lanes">
            ${[...laneMap.entries()].map(([g, list]) => `
              <section class="lpv-lane" style="--lane-c:${col(N[list[0]])}">
                <header class="lpv-lane-head">
                  <span>${gradeMeta[g] || g}</span>
                  <span class="lpv-lane-code">${g} · ${list.length}</span>
                </header>
                ${list.map(id => {
                  const n = N[id];
                  const v = M[id] || 0;
                  const isOk = v >= 0.7;
                  const isNext = id === dag.nextId && !isOk;
                  const isGap = v < 0.35 && !isNext;
                  const isTgt = id === state.targetId;
                  const cls = [
                    'lpv-node',
                    state.selectedId === id ? 'selected' : '',
                    isOk ? 'mastered' : isNext ? 'next-up' : isGap ? 'gap' : '',
                    isTgt ? 'target' : '',
                  ].filter(Boolean).join(' ');

                  const tag = isTgt
                    ? '<span class="lpv-tag tgt">★ المهارة الهدف</span>'
                    : isOk
                      ? '<span class="lpv-tag ok">✓ متقَنة</span>'
                      : isNext
                        ? '<span class="lpv-tag next">▶ ابدأ من هنا</span>'
                        : isGap
                          ? '<span class="lpv-tag gap">⚠ فجوة جذرية</span>'
                          : '<span class="lpv-tag wait">محطة قادمة</span>';

                  return `
                    <article class="${cls}" data-id="${id}">
                      <div class="lpv-node-top">
                        <span class="lpv-node-id">${id}</span>
                        ${tag}
                      </div>
                      <div class="lpv-node-name">${mf(n.name)}</div>
                      <div class="lpv-node-foot">
                        <span class="lpv-ring-wrap">${ringSvg(v)}</span>
                        <span>≈ ${mins(n)} د</span>
                        <button type="button" class="lpv-chk ${isOk ? 'on' : ''}" data-chk="${id}" title="تبديل حالة الإتقان">
                          ${isOk ? '✓ متقَنة' : 'تحديد كمتقَنة'}
                        </button>
                      </div>
                    </article>
                  `;
                }).join('')}
              </section>
            `).join('')}
          </div>
        </div>
      </div>

      <footer class="lpv-foot">
        <div class="lpv-insp-info">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">
            <span class="lpv-badge" style="background:${col(sel)}">${sel.id}</span>
            <strong style="font-size:14px">${mf(sel.name)}</strong>
          </div>
          <div style="font-size:12.5px;color:var(--mut);line-height:1.6">${mf(sel.desc)}</div>
          <div id="lpv-diag-slot"></div>
        </div>
        <div class="lpv-insp-actions">
          <label class="lpv-slider-wrap">
            <span>مستوى الإتقان:</span>
            <input type="range" id="lpv-slider" min="0" max="100" step="5" value="${selVal}" style="width:110px;accent-color:#6C22A6">
            <strong id="lpv-slider-val" style="font-family:JetBrains Mono,monospace;min-width:34px" dir="ltr">${selVal}%</strong>
          </label>
          <button type="button" class="lpv-btn primary" id="lpv-run-diag">اختبر هذه المحطة (BKT)</button>
          <button type="button" class="lpv-btn" id="lpv-open-side">افتح تفاصيل المهارة</button>
        </div>
      </footer>
    `;

    // Wire events
    overlay.querySelector('#lpv-close').onclick = close;
    overlay.querySelector('#lpv-target-sel').onchange = e => {
      state.targetId = e.target.value;
      state.selectedId = null;
      state.showDiag = false;
      render();
    };
    overlay.querySelector('#lpv-toggle-hide').onclick = () => {
      state.hideMastered = !state.hideMastered;
      render();
    };
    overlay.querySelectorAll('[data-preset]').forEach(btn => {
      btn.onclick = () => {
        const mode = btn.dataset.preset;
        dag.ids.forEach((id, idx) => {
          if (mode === 'zero') M[id] = 0.15;
          else if (mode === 'mid') M[id] = idx < Math.floor(dag.ids.length * 0.65) ? 0.85 : 0.35;
        });
        onMasteryChange();
        render();
      };
    });
    overlay.querySelectorAll('.lpv-node').forEach(el => {
      el.onclick = e => {
        if (e.target.closest('[data-chk]')) return;
        state.selectedId = el.dataset.id;
        state.showDiag = false;
        render();
      };
    });
    overlay.querySelectorAll('[data-chk]').forEach(btn => {
      btn.onclick = e => {
        e.stopPropagation();
        const id = btn.dataset.chk;
        M[id] = (M[id] || 0) >= 0.7 ? 0.25 : 0.9;
        onMasteryChange();
        render();
      };
    });

    const slider = overlay.querySelector('#lpv-slider');
    const sliderVal = overlay.querySelector('#lpv-slider-val');
    slider.oninput = () => {
      sliderVal.textContent = slider.value + '%';
    };
    slider.onchange = () => {
      M[sel.id] = Number(slider.value) / 100;
      onMasteryChange();
      render();
    };

    overlay.querySelector('#lpv-open-side').onclick = () => {
      close();
      onOpenInSidebar(sel.id);
    };

    overlay.querySelector('#lpv-run-diag').onclick = () => {
      const slot = overlay.querySelector('#lpv-diag-slot');
      if (window.QED_DIAG && slot) {
        window.QED_DIAG.render(sel, slot, res => {
          M[sel.id] = res.pL;
          onMasteryChange();
          render();
        });
      }
    };

    requestAnimationFrame(() => drawEdges(dag));
  }

  function open(targetId, hostCtx) {
    ctx = hostCtx;
    state.targetId = targetId;
    state.selectedId = null;
    state.showDiag = false;
    ensureOverlay();
    overlay.classList.add('open');
    render();
  }

  function close() {
    if (overlay) overlay.classList.remove('open');
  }

  function renderSidebarSummary(targetId, hostCtx) {
    ctx = hostCtx;
    const { N } = ctx;
    const dag = computeDag(targetId);
    const pct = dag.ids.length ? Math.round((dag.masteredCount / dag.ids.length) * 100) : 0;
    const nextNode = N[dag.nextId];
    return `
      <div class="lpv-side-box">
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;font-weight:700">
          <span>المسار الشخصي · ${dag.ids.length} محطة</span>
          <span style="color:var(--qed-ok);font-family:JetBrains Mono,monospace" dir="ltr">${dag.masteredCount}/${dag.ids.length} (${pct}%)</span>
        </div>
        <div class="lpv-side-prog"><i style="width:${pct}%"></i></div>
        ${nextNode ? `
          <div class="lpv-side-next">
            <div style="font-size:10.5px;color:#6C22A6;font-weight:700;margin-bottom:2px">▶ المحطة التالية الموصى بها (${nextNode.id})</div>
            <div style="font-weight:700">${mf(nextNode.name)}</div>
          </div>
        ` : ''}
        <div style="display:flex;gap:6px;align-items:center;justify-content:space-between;font-size:11.5px;color:var(--mut);margin-bottom:8px">
          <span>الوقت المتبقي: ≈ ${dag.remMins} د</span>
          <span>الإجمالي: ${dag.totalMins} د</span>
        </div>
        <button type="button" class="lpv-btn primary" data-open-lpv="${targetId}" style="width:100%">
          فتح خريطة المسار الشخصي التفاعلية ↗
        </button>
      </div>
    `;
  }

  window.QED_PATH_VIZ = { open, close, renderSidebarSummary };
})();

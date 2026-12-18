// ============================================================================
// QED Interactive Teaching Plan Diagram (plan_viz.js)
// Renders `خطة التدريس والتلميحات` as a visual pedagogical lesson blueprint:
// 1. Proportional time-allocation strip across lesson phases
// 2. Connected vertical step-flow diagram with live phase completion ticks
// 3. Interactive 4-rung Scaffolding Hint Ladder (progressive reveal)
// 4. Optional full-screen horizontal classroom flowchart modal
// ============================================================================
(function () {
  if (typeof document !== 'undefined' && !document.getElementById('qed-plan-viz-css')) {
    const st = document.createElement('style');
    st.id = 'qed-plan-viz-css';
    st.textContent = `
      .tpv-wrap {
        margin: 10px 0;
        border: 1px solid var(--bd, rgba(20,18,30,.14));
        border-radius: 6px;
        background: var(--panel, #FFF);
        overflow: hidden;
      }
      .tpv-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 9px 11px;
        background: var(--subtle, #F5F3EE);
        border-bottom: 1px solid var(--bd, rgba(20,18,30,.1));
        cursor: pointer;
        user-select: none;
      }
      .tpv-head-title {
        display: flex;
        align-items: center;
        gap: 7px;
        font-size: 13px;
        font-weight: 700;
        color: var(--ink, #14121E);
      }
      .tpv-meta-chips {
        display: flex;
        align-items: center;
        gap: 5px;
        font-size: 11px;
        font-weight: 600;
        color: var(--mut, #5A566B);
      }
      .tpv-chip {
        padding: 1px 6px;
        border-radius: 3px;
        border: 1px solid var(--bd, rgba(20,18,30,.14));
        background: var(--panel, #FFF);
        font-family: 'JetBrains Mono', monospace;
        font-size: 10.5px;
      }
      .tpv-body {
        padding: 11px;
      }

      /* Proportional Lesson Time Strip */
      .tpv-bar-wrap {
        margin-bottom: 12px;
      }
      .tpv-bar-lbl {
        display: flex;
        justify-content: space-between;
        font-size: 10.5px;
        font-weight: 600;
        color: var(--mut, #5A566B);
        margin-bottom: 4px;
      }
      .tpv-bar {
        display: flex;
        height: 8px;
        border-radius: 4px;
        overflow: hidden;
        gap: 2px;
        background: var(--subtle, #EFECE6);
      }
      .tpv-bar-seg {
        height: 100%;
        min-width: 10px;
        cursor: pointer;
        transition: opacity .15s, transform .15s;
      }
      .tpv-bar-seg:hover { opacity: 0.82; }

      /* Connected Vertical Pedagogical Step-Flow Diagram */
      .tpv-flow {
        position: relative;
        display: flex;
        flex-direction: column;
        gap: 0;
        margin-bottom: 12px;
      }
      .tpv-step {
        display: grid;
        grid-template-columns: 28px 1fr;
        gap: 10px;
        position: relative;
        padding-bottom: 10px;
      }
      .tpv-step:last-child { padding-bottom: 0; }
      .tpv-rail {
        display: flex;
        flex-direction: column;
        align-items: center;
      }
      .tpv-dot {
        width: 24px;
        height: 24px;
        border-radius: 50%;
        border: 2px solid var(--sc, #6C22A6);
        background: var(--panel, #FFF);
        color: var(--sc, #6C22A6);
        font-family: 'JetBrains Mono', monospace;
        font-size: 10.5px;
        font-weight: 800;
        display: grid;
        place-items: center;
        cursor: pointer;
        flex-shrink: 0;
        transition: background .15s, color .15s;
      }
      .tpv-step.done .tpv-dot {
        background: var(--qed-ok, #0E744B);
        border-color: var(--qed-ok, #0E744B);
        color: #FFF;
      }
      .tpv-line {
        width: 2px;
        flex: 1;
        min-height: 14px;
        background: var(--bd, rgba(20,18,30,.15));
        margin-top: 2px;
      }
      .tpv-step.done .tpv-line {
        background: var(--qed-ok, #0E744B);
      }
      .tpv-step:last-child .tpv-line { display: none; }

      .tpv-card {
        border: 1px solid var(--bd, rgba(20,18,30,.13));
        border-right: 3px solid var(--sc, #6C22A6);
        border-radius: 5px;
        padding: 7px 9px;
        background: var(--subtle, #FAF9F6);
        transition: border-color .15s;
      }
      .tpv-step.done .tpv-card {
        border-right-color: var(--qed-ok, #0E744B);
        opacity: 0.78;
      }
      .tpv-card-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        margin-bottom: 3px;
      }
      .tpv-phase {
        font-size: 12px;
        font-weight: 700;
        color: var(--ink, #14121E);
      }
      .tpv-mins {
        font-family: 'JetBrains Mono', monospace;
        font-size: 10.5px;
        font-weight: 700;
        color: var(--sc, #6C22A6);
        padding: 1px 5px;
        border-radius: 3px;
        background: color-mix(in srgb, var(--sc, #6C22A6) 11%, transparent);
        white-space: nowrap;
      }
      .tpv-desc {
        font-size: 12px;
        line-height: 1.65;
        color: var(--mut, #4A465C);
      }

      /* Interactive 4-Rung Hint Ladder */
      .tpv-act-box {
        border: 1px solid var(--bd, rgba(20,18,30,.14));
        border-radius: 6px;
        padding: 9px 10px;
        background: var(--subtle, #FAF9F6);
        margin-top: 8px;
      }
      .tpv-act-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        margin-bottom: 5px;
      }
      .tpv-act-tag {
        font-size: 10.5px;
        font-weight: 700;
        padding: 2px 7px;
        border-radius: 3px;
        background: rgba(108,34,166,.12);
        color: #6C22A6;
      }
      .tpv-act-q {
        font-size: 12.5px;
        font-weight: 700;
        line-height: 1.65;
        color: var(--ink, #14121E);
        margin-bottom: 8px;
      }
      .tpv-ladder-rungs {
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        gap: 4px;
        margin-bottom: 7px;
      }
      .tpv-rung {
        border: 1px solid var(--bd, rgba(20,18,30,.16));
        background: var(--panel, #FFF);
        color: var(--mut, #5A566B);
        border-radius: 4px;
        padding: 4px 3px;
        font-size: 10.5px;
        font-weight: 700;
        font-family: inherit;
        cursor: pointer;
        text-align: center;
        transition: all .14s;
      }
      .tpv-rung:hover { border-color: #6C22A6; color: #6C22A6; }
      .tpv-rung.active {
        background: #6C22A6;
        border-color: #6C22A6;
        color: #FFF;
      }
      .tpv-rung.sol.active {
        background: var(--qed-ok, #0E744B);
        border-color: var(--qed-ok, #0E744B);
        color: #FFF;
      }
      .tpv-hint-panel {
        padding: 8px 10px;
        border-radius: 5px;
        border: 1px solid rgba(108,34,166,.22);
        background: var(--panel, #FFF);
        font-size: 12px;
        line-height: 1.65;
        color: var(--ink, #14121E);
      }
      .tpv-hint-panel.sol {
        border-color: var(--qed-ok, #0E744B);
        background: color-mix(in srgb, var(--qed-ok, #0E744B) 5%, var(--panel, #FFF));
      }

      /* Full-screen Horizontal Blueprint Modal */
      #tpv-modal {
        position: fixed;
        inset: 0;
        z-index: 65;
        background: var(--bg, #F8F7F4);
        color: var(--ink, #14121E);
        display: none;
        flex-direction: column;
        direction: rtl;
        font-family: 'IBM Plex Sans Arabic', system-ui, sans-serif;
      }
      #tpv-modal.open { display: flex; }
      .tpv-mbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 11px 20px;
        background: var(--panel, #FFF);
        border-bottom: 1px solid var(--bd, rgba(20,18,30,.12));
      }
      .tpv-mstage {
        flex: 1;
        overflow: auto;
        padding: 22px 24px;
      }
      .tpv-hflow {
        display: flex;
        align-items: stretch;
        gap: 10px;
        overflow-x: auto;
        padding: 6px 2px 16px;
      }
      .tpv-hcard {
        min-width: 220px;
        max-width: 260px;
        flex: 1;
        background: var(--panel, #FFF);
        border: 1.5px solid var(--bd, rgba(20,18,30,.15));
        border-top: 4px solid var(--sc, #6C22A6);
        border-radius: 6px;
        padding: 12px;
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .tpv-harrow {
        display: flex;
        align-items: center;
        font-size: 18px;
        font-weight: 800;
        color: var(--mut, #888);
        flex-shrink: 0;
      }
    `;
    document.head.appendChild(st);
  }

  const PHASE_COLORS = ['#6C22A6', '#0E744B', '#2563EB', '#D97706', '#0891B2', '#BE185D'];
  const doneSteps = new Set(); // key: `${skillId}:${idx}`
  let modal = null;

  function mf(s) {
    return window.QED_MATH ? window.QED_MATH.fmt(s) : String(s ?? '');
  }
  function esc(s) {
    return String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }
  function phaseColor(i) {
    return PHASE_COLORS[i % PHASE_COLORS.length];
  }

  function renderTimeline(steps) {
    if (!steps.length) return '';
    const total = steps.reduce((a, x) => a + (Number(x[1]) || 5), 0);
    return `
      <div class="tpv-bar-wrap">
        <div class="tpv-bar-lbl">
          <span>توزيع زمن الحصة (${steps.length} مراحل)</span>
          <span style="font-family:JetBrains Mono,monospace" dir="ltr">${total} min</span>
        </div>
        <div class="tpv-bar">
          ${steps.map((x, i) => {
            const w = ((Number(x[1]) || 5) / total) * 100;
            return `<div class="tpv-bar-seg" style="width:${w.toFixed(1)}%;background:${phaseColor(i)}" title="${esc(x[2])} · ${x[1]} د"></div>`;
          }).join('')}
        </div>
      </div>
    `;
  }

  function renderActivity(a, idx) {
    const hints = String(a[2] || '').split('|').filter(Boolean);
    return `
      <div class="tpv-act-box" data-act="${idx}">
        <div class="tpv-act-head">
          <span class="tpv-act-tag">${esc(a[0] || 'نشاط تطبيقي')}</span>
          <span style="font-size:10.5px;color:var(--mut)">سُلّم التلميحات (${hints.length} مستويات)</span>
        </div>
        <div class="tpv-act-q" dir="auto">${mf(a[1])}</div>
        <div class="tpv-ladder-rungs">
          ${hints.map((_, i) => `
            <button type="button" class="tpv-rung ${i === hints.length - 1 ? 'sol' : ''}" data-rung="${i}">
              ${i === hints.length - 1 ? '✓ الحل' : 'تلميح ' + (i + 1)}
            </button>
          `).join('')}
        </div>
        <div class="tpv-hint-slot"></div>
      </div>
    `;
  }

  function wireActivities(container, acts) {
    container.querySelectorAll('.tpv-act-box').forEach(box => {
      const aIdx = Number(box.dataset.act);
      const hints = String(acts[aIdx]?.[2] || '').split('|').filter(Boolean);
      const slot = box.querySelector('.tpv-hint-slot');
      const rungs = box.querySelectorAll('.tpv-rung');
      let openIdx = -1;

      rungs.forEach(btn => {
        btn.onclick = () => {
          const i = Number(btn.dataset.rung);
          if (openIdx === i) {
            openIdx = -1;
            rungs.forEach(r => r.classList.remove('active'));
            slot.innerHTML = '';
            return;
          }
          openIdx = i;
          rungs.forEach((r, ri) => r.classList.toggle('active', ri === i));
          const isSol = i === hints.length - 1;
          slot.innerHTML = `
            <div class="tpv-hint-panel ${isSol ? 'sol' : ''}" dir="auto">
              <div style="font-size:10.5px;font-weight:700;color:${isSol ? 'var(--qed-ok)' : '#6C22A6'};margin-bottom:3px">
                ${isSol ? '✓ الحل الكامل المنهجي' : `تلميح ${i + 1} من ${hints.length - 1}`}
              </div>
              <div>${mf(hints[i])}</div>
            </div>
          `;
        };
      });
    });
  }

  function wireSteps(container, skillId) {
    container.querySelectorAll('.tpv-step').forEach(row => {
      const idx = row.dataset.step;
      const key = `${skillId}:${idx}`;
      const dot = row.querySelector('.tpv-dot');
      if (!dot) return;
      dot.onclick = () => {
        if (doneSteps.has(key)) doneSteps.delete(key);
        else doneSteps.add(key);
        const isDone = doneSteps.has(key);
        row.classList.toggle('done', isDone);
        dot.textContent = isDone ? '✓' : String(Number(idx) + 1).padStart(2, '0');
      };
    });
  }

  function openFullBlueprint(node, steps, acts, totalMins) {
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'tpv-modal';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-label', 'مخطط خطة التدريس الكامل');
      document.body.appendChild(modal);
      addEventListener('keydown', e => {
        if (e.key === 'Escape' && modal.classList.contains('open')) modal.classList.remove('open');
      });
    }

    modal.innerHTML = `
      <div class="tpv-mbar">
        <div style="display:flex;align-items:center;gap:10px">
          <span style="background:#6C22A6;color:#FFF;font-family:JetBrains Mono,monospace;font-size:11px;font-weight:700;padding:3px 8px;border-radius:4px" dir="ltr">${node.id}</span>
          <div>
            <div style="font-size:15px;font-weight:700">مخطط خطة التدريس: ${mf(node.name)}</div>
            <div style="font-size:11.5px;color:var(--mut)">${steps.length} مراحل بيداغوجية · ≈ ${totalMins} دقيقة · ${acts.length} أنشطة مع سُلّم تلميحات</div>
          </div>
        </div>
        <button type="button" class="lpv-btn close" id="tpv-mclose">✕ إغلاق المخطط</button>
      </div>
      <div class="tpv-mstage">
        <div style="max-width:1180px;margin:0 auto">
          ${renderTimeline(steps)}
          <h3 style="margin:14px 0 8px;font-size:13px;color:var(--mut)">المسار البيداغوجي للحصة (من الاستكشاف إلى التقويم)</h3>
          <div class="tpv-hflow">
            ${steps.map((x, i) => `
              ${i > 0 ? '<div class="tpv-harrow">←</div>' : ''}
              <article class="tpv-hcard" style="--sc:${phaseColor(i)}">
                <div style="display:flex;justify-content:space-between;align-items:center">
                  <span style="font-family:JetBrains Mono,monospace;font-size:11px;font-weight:800;color:${phaseColor(i)}">المرحلة ${String(i + 1).padStart(2, '0')}</span>
                  <span class="tpv-mins" style="--sc:${phaseColor(i)}">${x[1]} د</span>
                </div>
                <div style="font-size:13.5px;font-weight:700">${esc(x[2])}</div>
                <div style="font-size:12.5px;line-height:1.7;color:var(--mut)" dir="auto">${mf(x[4])}</div>
              </article>
            `).join('')}
          </div>
          ${acts.length ? `
            <h3 style="margin:18px 0 8px;font-size:13px;color:var(--mut)">الأنشطة التطبيقية وسُلّم التلميحات التدريجي</h3>
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:12px">
              ${acts.map((a, i) => renderActivity(a, i)).join('')}
            </div>
          ` : ''}
        </div>
      </div>
    `;

    modal.classList.add('open');
    modal.querySelector('#tpv-mclose').onclick = () => modal.classList.remove('open');
    wireActivities(modal, acts);
  }

  function renderHtml(node, steps, acts, totalMins) {
    if (!steps.length && !acts.length) {
      return `<div class="st" style="margin:8px 0">لا توجد خطة تدريس تفصيلية مسجّلة لهذه المهارة بعد.</div>`;
    }
    return `
      <div class="tpv-wrap" data-tpv-skill="${node.id}">
        <div class="tpv-head" data-tpv-toggle>
          <span class="tpv-head-title">
            <span style="color:#6C22A6">◈</span>
            <span>مخطط خطة التدريس والتلميحات</span>
          </span>
          <span class="tpv-meta-chips">
            ${steps.length ? `<span class="tpv-chip">≈ ${totalMins} د</span>` : ''}
            ${acts.length ? `<span class="tpv-chip">${acts.length} أنشطة</span>` : ''}
          </span>
        </div>
        <div class="tpv-body">
          ${renderTimeline(steps)}
          ${steps.length ? `
            <div class="tpv-flow">
              ${steps.map((x, i) => {
                const isDone = doneSteps.has(`${node.id}:${i}`);
                return `
                  <div class="tpv-step ${isDone ? 'done' : ''}" data-step="${i}" style="--sc:${phaseColor(i)}">
                    <div class="tpv-rail">
                      <button type="button" class="tpv-dot" title="تأشير المرحلة كمنجزة">${isDone ? '✓' : String(i + 1).padStart(2, '0')}</button>
                      <div class="tpv-line"></div>
                    </div>
                    <div class="tpv-card">
                      <div class="tpv-card-top">
                        <span class="tpv-phase">${esc(x[2])}</span>
                        <span class="tpv-mins">${x[1]} د</span>
                      </div>
                      <div class="tpv-desc" dir="auto">${mf(x[4])}</div>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          ` : ''}
          ${acts.map((a, i) => renderActivity(a, i)).join('')}
          <button type="button" class="lpv-btn" data-tpv-expand style="width:100%;margin-top:9px">
            عرض مخطط الحصة الكامل (وضع السبورة) ↗
          </button>
        </div>
      </div>
    `;
  }

  function hydrate(container, node, steps, acts, totalMins) {
    const wrap = container.querySelector(`.tpv-wrap[data-tpv-skill="${CSS.escape(node.id)}"]`);
    if (!wrap) return;
    const head = wrap.querySelector('[data-tpv-toggle]');
    const body = wrap.querySelector('.tpv-body');
    if (head && body) {
      head.onclick = () => {
        body.style.display = body.style.display === 'none' ? '' : 'none';
      };
    }
    wireSteps(wrap, node.id);
    wireActivities(wrap, acts);
    const expBtn = wrap.querySelector('[data-tpv-expand]');
    if (expBtn) {
      expBtn.onclick = () => openFullBlueprint(node, steps, acts, totalMins);
    }
  }

  window.QED_PLAN_VIZ = { renderHtml, hydrate, openFullBlueprint };
})();

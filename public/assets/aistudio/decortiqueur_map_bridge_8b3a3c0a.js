// ═══════════════════════════════════════════════════════════════════════════
// QED Decortiqueur <-> Skill Universe Live Map Bridge
// 1. Live mastery & coverage halos on radial map nodes (from qed_step_evidence_v1)
// 2. Real-time cross-tab sync via BroadcastChannel('qed-sync') + storage events
// 3. Exercise-Trace Mode (/?traceEx=M03-E02): highlights exercise skills,
//    prerequisite chains, step-number badges, and walks Halmos to the root skill
// 4. Node focus deep-link (/?focus=4AM-003)
// ═══════════════════════════════════════════════════════════════════════════
(() => {
  if (typeof root === 'undefined' || typeof D === 'undefined') return;
  const NS = 'http://www.w3.org/2000/svg';
  const STORAGE_KEY = 'qed_step_evidence_v1';
  const NODE_BY_ID = Object.fromEntries((D.nodes || []).map(n => [n.id, n]));

  let CORPUS_BY_SKILL = {};
  let CORPUS_BY_EX = {};
  let ACTIVE_TRACE_EX = null;

  // Inject compact Cahier styles for the trace bar, spotlight dimming, & SVG rings
  const style = document.createElement('style');
  style.textContent = `
    .qdb-halo{fill:none;pointer-events:none}
    .qdb-trace-halo{fill:none;stroke:var(--bg,#F7F2E4);stroke-width:9;stroke-linecap:round;stroke-opacity:.92;pointer-events:none}
    .qdb-trace-arc{fill:none;stroke-linecap:round;pointer-events:none}
    .qdb-badge-bg{stroke:#231F1B;stroke-width:1.6}
    .qdb-badge-txt{font-family:'JetBrains Mono','IBM Plex Mono',monospace;font-size:11px;font-weight:800;fill:#FCF9F0;text-anchor:middle;dominant-baseline:central;pointer-events:none}
    .qdb-callout-bg{fill:#FCF9F0;stroke:#231F1B;stroke-width:1.4;rx:3}
    .qdb-callout-txt{font-family:'Tajawal','Cairo',sans-serif;font-size:11px;font-weight:800;fill:#231F1B;text-anchor:middle;dominant-baseline:central;pointer-events:none}
    body.qdb-tracing .qdb-root path.e,
    body.qdb-tracing .qdb-root g.n:not(.qdb-lit),
    body.qdb-tracing .qdb-root g.lb:not(.qdb-lit),
    body.qdb-tracing #qdb-halos circle{
      opacity:0.08 !important;
      filter:blur(0.7px);
      transition:opacity .25s ease,filter .25s ease;
    }
    body.qdb-tracing .qdb-root g.n.qdb-lit,
    body.qdb-tracing .qdb-root g.lb.qdb-lit{
      opacity:1 !important;
      filter:none !important;
      transition:opacity .25s ease;
    }
    .qdb-bar{position:fixed;bottom:14px;left:50%;transform:translateX(-50%);z-index:70;max-width:min(92vw,760px);background:#FCF9F0;border:2px solid #231F1B;border-right:4px solid #B83B28;border-radius:4px;padding:8px 14px;display:none;align-items:center;gap:10px;flex-wrap:wrap;direction:rtl;font:13px/1.4 'Tajawal','Cairo',sans-serif;color:#231F1B}
    .qdb-bar.on{display:flex}
    .qdb-bar-title{font-weight:800}
    .qdb-bar-steps{display:flex;flex-wrap:wrap;gap:5px}
    .qdb-pill{display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border:1px solid #CFC3AC;border-radius:3px;background:#F7F2E4;color:#231F1B;text-decoration:none;font-size:12px;font-weight:700}
    .qdb-pill:hover{border-color:#1D4E89;color:#1D4E89}
    .qdb-pill.st-failed{background:#B83B28;border-color:#B83B28;color:#FCF9F0}
    .qdb-pill.st-mastered{background:#1E6B45;border-color:#1E6B45;color:#FCF9F0}
    .qdb-pill.st-assisted{background:#FBF4E4;border:1px dashed #B57614;color:#7E4F08}
    .qdb-btn{padding:3px 9px;border:1px solid #231F1B;border-radius:3px;background:#EAE1CE;color:#231F1B;font:700 12px inherit;cursor:pointer;text-decoration:none}
    .qdb-btn:hover{background:#231F1B;color:#FCF9F0}
  `;
  document.head.appendChild(style);

  // Tag root group and create dedicated SVG overlay layer + arrowheads
  root.classed('qdb-root', true);
  const layer = root.append('g').attr('id', 'qed-dec-layer').style('pointer-events', 'none').node();
  const defs = document.createElementNS(NS, 'defs');
  defs.innerHTML = `
    <marker id="qdbArrR" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M 0 1 L 10 5 L 0 9 z" fill="#B83B28"/></marker>
    <marker id="qdbArrO" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M 0 1 L 10 5 L 0 9 z" fill="#B57614"/></marker>
    <marker id="qdbArrB" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M 0 1 L 10 5 L 0 9 z" fill="#1D4E89"/></marker>
  `;
  layer.appendChild(defs);
  const haloG = document.createElementNS(NS, 'g');
  haloG.setAttribute('id', 'qdb-halos');
  const traceG = document.createElementNS(NS, 'g');
  traceG.setAttribute('id', 'qdb-trace');
  layer.appendChild(haloG);
  layer.appendChild(traceG);

  // Floating trace banner
  const bar = document.createElement('div');
  bar.className = 'qdb-bar';
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', 'تتبّع مسار التمرين على الخريطة');
  document.body.appendChild(bar);

  function readEvidence() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {};
    } catch (_) {
      return {};
    }
  }

  // Aggregate step-level judgments from all exercises into per-skill measured status
  function computeSkillEvidence() {
    const ev = readEvidence();
    const bySkill = {};
    const touch = sid => (bySkill[sid] = bySkill[sid] || { mastered: 0, assisted: 0, failed: 0, gap: 0 });

    Object.entries(ev).forEach(([exId, rec]) => {
      const ex = CORPUS_BY_EX[exId];
      if (!ex || !rec || !rec.st) return;
      const stMap = rec.st || {};
      const vdMap = rec.verdict || {};
      (ex.steps || []).forEach(s => {
        const val = stMap[s.id];
        if (!val || val === 'neutral') return;
        if (s.skill_id) {
          const b = touch(s.skill_id);
          if (val === 'mastered') b.mastered++;
          else if (val === 'assisted') b.assisted++;
          else if (val === 'failed') b.failed++;
        }
        if (val === 'failed' && vdMap[s.id] === 'gap' && s.prereq_skill_id) {
          touch(s.prereq_skill_id).gap++;
        }
      });
    });
    return bySkill;
  }

  function renderHalos() {
    haloG.innerHTML = '';
    const evBySkill = computeSkillEvidence();
    const allIds = new Set([...Object.keys(CORPUS_BY_SKILL), ...Object.keys(evBySkill)]);

    allIds.forEach(sid => {
      const n = NODE_BY_ID[sid];
      if (!n) return;
      const e = evBySkill[sid];
      let stroke = '#1D4E89', r = 14, sw = 1.6, dash = '', opacity = '0.55';
      if (e && (e.gap > 0 || e.failed > 0)) {
        stroke = '#B83B28'; r = 17; sw = 2.8; opacity = '0.95';
      } else if (e && e.assisted > 0 && e.mastered === 0) {
        stroke = '#B57614'; r = 16; sw = 2.4; dash = '4 3'; opacity = '0.92';
      } else if (e && e.mastered > 0) {
        stroke = '#1E6B45'; r = 16; sw = 2.6; opacity = '0.92';
      }
      const c = document.createElementNS(NS, 'circle');
      c.setAttribute('cx', n.x);
      c.setAttribute('cy', n.y);
      c.setAttribute('r', r);
      c.setAttribute('class', 'qdb-halo');
      c.setAttribute('stroke', stroke);
      c.setAttribute('stroke-width', sw);
      c.setAttribute('stroke-opacity', opacity);
      c.setAttribute('vector-effect', 'non-scaling-stroke');
      if (dash) c.setAttribute('stroke-dasharray', dash);
      haloG.appendChild(c);
    });
  }

  function applySpotlight(litIds) {
    const rNode = root.node();
    if (!rNode) return;
    rNode.querySelectorAll('.qdb-lit').forEach(el => el.classList.remove('qdb-lit'));
    if (!litIds || !litIds.size) {
      document.body.classList.remove('qdb-tracing');
      return;
    }
    document.body.classList.add('qdb-tracing');
    rNode.querySelectorAll('g.n, g.lb').forEach(el => {
      const d = el.__data__;
      if (d && litIds.has(d.id)) el.classList.add('qdb-lit');
    });
  }

  function clearTrace() {
    ACTIVE_TRACE_EX = null;
    traceG.innerHTML = '';
    applySpotlight(null);
    bar.classList.remove('on');
    bar.innerHTML = '';
    const u = new URL(location.href);
    if (u.searchParams.has('traceEx')) {
      u.searchParams.delete('traceEx');
      history.replaceState(null, '', u);
    }
  }

  function drawTraceArc(a, b, color, dashed) {
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    const dx = b.x - a.x, dy = b.y - a.y;
    const dist = Math.hypot(dx, dy) || 1;
    const bend = Math.min(90, dist * 0.22);
    const cx = mx - (dy / dist) * bend;
    const cy = my + (dx / dist) * bend;
    const dStr = `M ${a.x} ${a.y} Q ${cx.toFixed(1)} ${cy.toFixed(1)}, ${b.x} ${b.y}`;

    const halo = document.createElementNS(NS, 'path');
    halo.setAttribute('d', dStr);
    halo.setAttribute('class', 'qdb-trace-halo');
    halo.setAttribute('vector-effect', 'non-scaling-stroke');
    traceG.appendChild(halo);

    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', dStr);
    p.setAttribute('class', 'qdb-trace-arc');
    p.setAttribute('stroke', color);
    p.setAttribute('stroke-width', '4.2');
    p.setAttribute('vector-effect', 'non-scaling-stroke');
    const mk = color === '#B83B28' ? 'url(#qdbArrR)' : color === '#B57614' ? 'url(#qdbArrO)' : 'url(#qdbArrB)';
    p.setAttribute('marker-end', mk);
    if (dashed) p.setAttribute('stroke-dasharray', '8 5');
    traceG.appendChild(p);
  }

  function traceExercise(exId, moveCamera = true) {
    const ex = CORPUS_BY_EX[exId];
    if (!ex) return;
    ACTIVE_TRACE_EX = exId;
    traceG.innerHTML = '';

    const ev = readEvidence()[exId] || { st: {}, verdict: {} };
    const stMap = ev.st || {};
    const stepById = Object.fromEntries((ex.steps || []).map(s => [s.id, s]));
    const touchedNodes = [];
    const seenCoords = new Set();

    // 1. Draw prerequisite -> skill arcs and step -> dependent step arcs
    (ex.steps || []).forEach(s => {
      const nMain = NODE_BY_ID[s.skill_id];
      const nPre = NODE_BY_ID[s.prereq_skill_id];
      if (nPre && nMain && nPre.id !== nMain.id) {
        const isGap = stMap[s.id] === 'failed';
        drawTraceArc(nPre, nMain, isGap ? '#B83B28' : '#B57614', true);
      }
      (s.deps || []).forEach(dId => {
        const prev = stepById[dId];
        if (!prev) return;
        const nA = NODE_BY_ID[prev.skill_id], nB = NODE_BY_ID[s.skill_id];
        if (nA && nB && nA.id !== nB.id) {
          drawTraceArc(nA, nB, stMap[dId] === 'failed' ? '#B83B28' : '#1D4E89', false);
        }
      });
    });

    // 2. Highlight each touched node and attach step-number badges
    const badgeOffset = {};
    (ex.steps || []).forEach(s => {
      const n = NODE_BY_ID[s.skill_id];
      if (!n) return;
      if (!seenCoords.has(n.id)) {
        seenCoords.add(n.id);
        touchedNodes.push(n);
        const ring = document.createElementNS(NS, 'circle');
        ring.setAttribute('cx', n.x);
        ring.setAttribute('cy', n.y);
        ring.setAttribute('r', 22);
        ring.setAttribute('fill', 'none');
        ring.setAttribute('stroke', stMap[s.id] === 'failed' ? '#B83B28' : stMap[s.id] === 'mastered' ? '#1E6B45' : '#1D4E89');
        ring.setAttribute('stroke-width', '3');
        ring.setAttribute('vector-effect', 'non-scaling-stroke');
        traceG.appendChild(ring);
      }
      const slot = (badgeOffset[n.id] = (badgeOffset[n.id] || 0) + 1) - 1;
      const bx = n.x + 18 + slot * 19;
      const by = n.y - 16;
      const bg = document.createElementNS(NS, 'rect');
      bg.setAttribute('x', bx - 9);
      bg.setAttribute('y', by - 9);
      bg.setAttribute('width', 18);
      bg.setAttribute('height', 18);
      bg.setAttribute('rx', 3);
      bg.setAttribute('class', 'qdb-badge-bg');
      bg.setAttribute('fill', stMap[s.id] === 'failed' ? '#B83B28' : stMap[s.id] === 'mastered' ? '#1E6B45' : '#1D4E89');
      const tx = document.createElementNS(NS, 'text');
      tx.setAttribute('x', bx);
      tx.setAttribute('y', by);
      tx.setAttribute('class', 'qdb-badge-txt');
      tx.textContent = s.num || s.id;
      traceG.appendChild(bg);
      traceG.appendChild(tx);

      const nPre = NODE_BY_ID[s.prereq_skill_id];
      if (nPre && !seenCoords.has(nPre.id)) {
        seenCoords.add(nPre.id);
        touchedNodes.push(nPre);
        const pr = document.createElementNS(NS, 'circle');
        pr.setAttribute('cx', nPre.x);
        pr.setAttribute('cy', nPre.y);
        pr.setAttribute('r', 18);
        pr.setAttribute('fill', 'none');
        pr.setAttribute('stroke', '#B57614');
        pr.setAttribute('stroke-width', '2.4');
        pr.setAttribute('stroke-dasharray', '4 3');
        pr.setAttribute('vector-effect', 'non-scaling-stroke');
        traceG.appendChild(pr);
      }
    });

    // 2.5 Apply spotlight dimming to every unrelated node, edge, and label
    applySpotlight(seenCoords);

    // 3. Render floating trace banner with step deep links
    const stepPills = (ex.steps || []).map(s => {
      const sv = stMap[s.id] || '';
      const cls = sv && sv !== 'neutral' ? ' st-' + sv : '';
      return `<a class="qdb-pill${cls}" href="/decortiqueur?ex=${encodeURIComponent(ex.id)}&step=${encodeURIComponent(s.id)}" target="_blank">${s.num || s.id} · ${s.skill_id || ''}</a>`;
    }).join('');
    bar.innerHTML = `
      <span class="qdb-bar-title">تتبّع التمرين ${ex.id}: ${ex.title || ''}</span>
      <div class="qdb-bar-steps">${stepPills}</div>
      <a class="qdb-btn" href="/decortiqueur?ex=${encodeURIComponent(ex.id)}" target="_blank">فتح في React Flow ↗</a>
      <button type="button" class="qdb-btn" id="qdbCloseTrace">إلغاء ✕</button>
    `;
    bar.classList.add('on');
    const closeBtn = document.getElementById('qdbCloseTrace');
    if (closeBtn) closeBtn.onclick = clearTrace;

    // 4. Focus camera & walk Halmos to the failed/primary skill
    if (moveCamera && touchedNodes.length && typeof svg !== 'undefined' && typeof zoom !== 'undefined' && typeof d3 !== 'undefined') {
      const cx = touchedNodes.reduce((a, n) => a + n.x, 0) / touchedNodes.length;
      const cy = touchedNodes.reduce((a, n) => a + n.y, 0) / touchedNodes.length;
      const k = 1.65;
      svg.transition().duration(750).ease(d3.easeCubicInOut)
        .call(zoom.transform, d3.zoomIdentity.translate(-k * cx, -k * cy).scale(k));
      const failedStep = (ex.steps || []).find(s => stMap[s.id] === 'failed');
      const targetId = (failedStep && (failedStep.prereq_skill_id || failedStep.skill_id)) || touchedNodes[0].id;
      if (window.HALMOS && typeof window.HALMOS.go === 'function') {
        setTimeout(() => window.HALMOS.go(targetId), 450);
      }
    }
  }

  function focusSkill(skillId) {
    const n = NODE_BY_ID[skillId];
    if (!n) return;
    if (typeof svg !== 'undefined' && typeof zoom !== 'undefined' && typeof d3 !== 'undefined') {
      const k = 2.0;
      svg.transition().duration(750).ease(d3.easeCubicInOut)
        .call(zoom.transform, d3.zoomIdentity.translate(-k * n.x, -k * n.y).scale(k));
    }
    if (window.HALMOS && typeof window.HALMOS.go === 'function') {
      setTimeout(() => window.HALMOS.go(skillId), 400);
    }
  }

  window.QED_TRACE_EXERCISE = traceExercise;
  window.QED_CLEAR_TRACE = clearTrace;

  // Cross-tab live sync (React Flow tab <-> Skill Universe tab)
  function onEvidenceChanged() {
    renderHalos();
    if (ACTIVE_TRACE_EX) traceExercise(ACTIVE_TRACE_EX, false);
  }
  window.addEventListener('storage', e => { if (e.key === STORAGE_KEY) onEvidenceChanged(); });
  if (typeof BroadcastChannel !== 'undefined') {
    const bc = new BroadcastChannel('qed-sync');
    bc.onmessage = e => { if (e.data && e.data.type === 'step-evidence') onEvidenceChanged(); };
  }

  // Boot: load summary corpus & honor ?traceEx= or ?focus=
  fetch('/api/decortiqueur/corpus?summary=1')
    .then(r => r.ok ? r.json() : null)
    .then(d => {
      if (!d) return;
      CORPUS_BY_SKILL = d.by_skill || {};
      CORPUS_BY_EX = d.by_ex || {};
      renderHalos();
      const qs = new URLSearchParams(location.search);
      const qTrace = qs.get('traceEx');
      const qFocus = qs.get('focus');
      if (qTrace && CORPUS_BY_EX[qTrace]) {
        setTimeout(() => traceExercise(qTrace, true), 500);
      } else if (qFocus && NODE_BY_ID[qFocus]) {
        setTimeout(() => focusSkill(qFocus), 500);
      }
    })
    .catch(() => {});
})();

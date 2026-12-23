/* ==========================================================================
   QED 4AM Textbook Runtime — Instant Chapter-on-Demand Loader, Local KaTeX,
   Lazy Full-Book Search Index & QED Platform Bridge
   ========================================================================== */

(function () {
  const CHAPTERS = [
    {
      num: 0,
      title: 'الغلاف والفهرس',
      startPage: 0,
      endPage: 6,
      files: ['chapters/front-matter.html'],
    },
    { num: 1, title: 'الباب 1: الأعداد الطبيعية والأعداد الناطقة', startPage: 7, endPage: 18, files: ['chapters/chapter-01-a.html', 'chapters/chapter-01-b.html'] },
    { num: 2, title: 'الباب 2: الحساب على الجذور', startPage: 19, endPage: 30, files: ['chapters/chapter-02-a.html', 'chapters/chapter-02-b.html'] },
    { num: 3, title: 'الباب 3: الحساب الحرفي', startPage: 31, endPage: 42, files: ['chapters/chapter-03-a.html', 'chapters/chapter-03-b.html'] },
    { num: 4, title: 'الباب 4: المعادلات والمتراجحات', startPage: 43, endPage: 54, files: ['chapters/chapter-04-a.html', 'chapters/chapter-04-b.html'] },
    { num: 5, title: 'الباب 5: جمل معادلتين', startPage: 55, endPage: 64, files: ['chapters/chapter-05-a.html', 'chapters/chapter-05-b.html'] },
    { num: 6, title: 'الباب 6: الدالة الخطية والتناسبية', startPage: 65, endPage: 76, files: ['chapters/chapter-06-a.html', 'chapters/chapter-06-b.html'] },
    { num: 7, title: 'الباب 7: الدالة التآلفية', startPage: 77, endPage: 90, files: ['chapters/chapter-07-a.html', 'chapters/chapter-07-b.html'] },
    { num: 8, title: 'الباب 8: الإحصاء', startPage: 91, endPage: 102, files: ['chapters/chapter-08-a.html', 'chapters/chapter-08-b.html'] },
    { num: 9, title: 'الباب 9: خاصية طالس', startPage: 103, endPage: 114, files: ['chapters/chapter-09-a.html', 'chapters/chapter-09-b.html'] },
    { num: 10, title: 'الباب 10: حساب المثلثات', startPage: 115, endPage: 126, files: ['chapters/chapter-10-a.html', 'chapters/chapter-10-b.html'] },
    { num: 11, title: 'الباب 11: الأشعة والانسحاب', startPage: 127, endPage: 138, files: ['chapters/chapter-11-a.html', 'chapters/chapter-11-b.html'] },
    { num: 12, title: 'الباب 12: الأشعة في معلم', startPage: 139, endPage: 150, files: ['chapters/chapter-12-a.html', 'chapters/chapter-12-b.html'] },
    { num: 13, title: 'الباب 13: الدوران والزوايا والمضلعات', startPage: 151, endPage: 162, files: ['chapters/chapter-13-a.html', 'chapters/chapter-13-b.html'] },
    { num: 14, title: 'الباب 14: الهندسة في الفضاء', startPage: 163, endPage: 174, files: ['chapters/chapter-14-a.html', 'chapters/chapter-14-b.html'] },
  ];

  const params = new URLSearchParams(window.location.search);
  const isEmbedded = params.get('embed') === '1' || window.parent !== window;
  const initialQed = params.get('qed') !== '0';
  const initialCompare = params.get('compare') === '1';

  if (params.get('embed') === '1') {
    document.body.classList.add('qed-embedded');
  }
  if (initialQed) {
    document.body.classList.add('show-qed-layer');
  }
  if (initialCompare) {
    document.body.classList.add('qa-compare');
  }

  const stage = document.getElementById('book-stage');
  const pageSelect = document.getElementById('page-select');
  const btnCompare = document.getElementById('btn-compare');
  const btnQed = document.getElementById('btn-qed');
  const btnPrint = document.getElementById('btn-print');
  const statusEl = document.getElementById('load-status');

  if (btnQed) btnQed.setAttribute('aria-pressed', String(initialQed));
  if (btnCompare) btnCompare.setAttribute('aria-pressed', String(initialCompare));

  const fileHtmlCache = new Map();
  let activeChapterNum = -1;
  let scrollObserver = null;
  let searchIndex = null;
  let searchIndexPromise = null;
  let readyPosted = false;

  function postToParent(payload) {
    if (isEmbedded && window.parent && window.parent !== window) {
      window.parent.postMessage(payload, window.location.origin);
    }
  }

  function normalizeCanonicalPageId(raw) {
    if (!raw) return 'page-cover';
    const clean = String(raw).replace(/^#/, '').trim();
    if (!clean) return 'page-cover';
    if (clean === 'page-cover' || clean === 'page-sommaire') return clean;
    if (/^page-p\d+$/i.test(clean)) {
      const n = Number(clean.replace(/^page-p/i, ''));
      return 'page-p' + (n < 10 ? '0' + n : String(n));
    }
    if (/^p\d+$/i.test(clean)) {
      const n = Number(clean.replace(/^p/i, ''));
      return 'page-p' + (n < 10 ? '0' + n : String(n));
    }
    if (/^\d+$/.test(clean)) {
      const n = Number(clean);
      return 'page-p' + (n < 10 ? '0' + n : String(n));
    }
    return clean;
  }

  function resolveChapterNum(rawPageId) {
    const id = normalizeCanonicalPageId(rawPageId);
    if (id === 'page-cover' || id === 'page-sommaire') return 0;
    const m = id.match(/^page-p0*(\d+)$/i);
    if (!m) return 0;
    const p = Number(m[1]);
    const found = CHAPTERS.find((c) => c.num > 0 && p >= c.startPage && p <= c.endPage);
    return found ? found.num : 1;
  }

  async function fetchFileHtml(url) {
    if (fileHtmlCache.has(url)) return fileHtmlCache.get(url);
    const res = await fetch(url, { cache: 'default' });
    if (!res.ok) throw new Error('HTTP ' + res.status + ' loading ' + url);
    const html = await res.text();
    fileHtmlCache.set(url, html);
    return html;
  }

  function renderMathInStage() {
    if (typeof window.renderMathInElement === 'function' && stage) {
      window.renderMathInElement(stage, {
        delimiters: [
          { left: '$$', right: '$$', display: true },
          { left: '$', right: '$', display: false },
        ],
        throwOnError: false,
        strict: false,
      });
    }
  }

  function buildChapterNavHtml(chNum) {
    const prev = CHAPTERS.find((c) => c.num === chNum - 1);
    const next = CHAPTERS.find((c) => c.num === chNum + 1);
    const prevBtn = prev
      ? '<button type="button" class="chapter-nav-btn" data-nav-chapter="' + prev.num + '">→ ' + prev.title + '</button>'
      : '<span></span>';
    const nextBtn = next
      ? '<button type="button" class="chapter-nav-btn" data-nav-chapter="' + next.num + '">' + next.title + ' ←</button>'
      : '<span></span>';
    return '<nav class="chapter-nav-strip no-print" aria-label="التنقل بين الأبواب">' + prevBtn + nextBtn + '</nav>';
  }

  function populateStandaloneSelect() {
    if (!pageSelect || pageSelect.options.length > 0) return;
    CHAPTERS.forEach((ch) => {
      const opt = document.createElement('option');
      opt.value = ch.num === 0 ? 'page-cover' : 'page-p' + (ch.startPage < 10 ? '0' + ch.startPage : ch.startPage);
      opt.textContent = ch.num === 0 ? ch.title : ch.title + ' (ص ' + ch.startPage + '–' + ch.endPage + ')';
      pageSelect.appendChild(opt);
    });
  }

  function setupScrollObserver() {
    if (scrollObserver) {
      scrollObserver.disconnect();
      scrollObserver = null;
    }
    if (!stage || typeof IntersectionObserver === 'undefined') return;
    const spreads = stage.querySelectorAll('.page-spread');
    if (!spreads.length) return;

    let lastPostedId = '';
    scrollObserver = new IntersectionObserver(
      (entries) => {
        let best = null;
        for (const entry of entries) {
          if (entry.isIntersecting) {
            if (!best || entry.intersectionRatio > best.intersectionRatio) {
              best = entry;
            }
          }
        }
        if (best && best.target && best.target.id && best.target.id !== lastPostedId) {
          lastPostedId = best.target.id;
          postToParent({
            type: 'qed:page-changed',
            pageId: lastPostedId,
            label: best.target.getAttribute('data-page-label') || lastPostedId,
            chapterNum: activeChapterNum,
          });
        }
      },
      { root: null, threshold: [0.25, 0.55] }
    );

    spreads.forEach((sp) => scrollObserver.observe(sp));
  }

  function scrollToElement(id, smooth, pulse) {
    const target = document.getElementById(id) || document.getElementById(id.replace(/^page-p0/, 'page-p'));
    if (!target) {
      window.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' });
      return false;
    }

    target.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
    try {
      history.replaceState(null, '', '#' + target.id);
    } catch {
      // ignore sandboxed history errors
    }
    if (pulse) {
      target.classList.remove('qed-highlight-pulse');
      void target.offsetWidth;
      target.classList.add('qed-highlight-pulse');
      setTimeout(() => target.classList.remove('qed-highlight-pulse'), 1800);
    }
    postToParent({
      type: 'qed:page-changed',
      pageId: target.id,
      label: target.getAttribute('data-page-label') || target.id,
      chapterNum: activeChapterNum,
    });
    return true;
  }

  async function renderChapter(chNum, targetPageId, smooth, pulse) {
    if (!stage) return;
    const ch = CHAPTERS.find((c) => c.num === chNum) || CHAPTERS[0];

    if (activeChapterNum === ch.num && stage.children.length > 0) {
      if (targetPageId) {
        scrollToElement(targetPageId, smooth, pulse);
      }
      return;
    }

    try {
      const parts = await Promise.all(ch.files.map(fetchFileHtml));
      activeChapterNum = ch.num;

      stage.innerHTML = parts.join('\n') + buildChapterNavHtml(ch.num);

      // Ensure all images load lazily so page paint is instant
      stage.querySelectorAll('img').forEach((img) => {
        img.loading = 'lazy';
        img.decoding = 'async';
      });

      renderMathInStage();
      setupScrollObserver();

      if (statusEl) {
        statusEl.textContent = ch.title;
      }

      if (!readyPosted) {
        readyPosted = true;
        postToParent({
          type: 'qed:textbook-ready',
          totalPages: 170,
          chapterNum: ch.num,
        });
      }

      if (targetPageId) {
        requestAnimationFrame(() => scrollToElement(targetPageId, smooth, pulse));
      } else {
        window.scrollTo({ top: 0, behavior: 'auto' });
        const firstSpread = stage.querySelector('.page-spread');
        if (firstSpread) {
          postToParent({
            type: 'qed:page-changed',
            pageId: firstSpread.id,
            label: firstSpread.getAttribute('data-page-label') || ch.title,
            chapterNum: ch.num,
          });
        }
      }
    } catch (err) {
      stage.innerHTML =
        '<div style="background:#fff;border:1px solid #C84336;padding:16px 20px;max-width:560px;color:#141413;">' +
        '<strong>تعذّر تحميل هذا الباب</strong><br>' +
        'يُرجى المحاولة مجدداً أو اختيار باب آخر.' +
        '</div>';
      console.error(err);
      if (!readyPosted) {
        readyPosted = true;
        postToParent({ type: 'qed:textbook-ready', totalPages: 170, chapterNum: ch.num });
      }
    }
  }

  async function gotoPage(rawId, smooth = true, pulse = false) {
    const id = normalizeCanonicalPageId(rawId);
    const chNum = resolveChapterNum(id);
    if (chNum === activeChapterNum) {
      scrollToElement(id, smooth, pulse);
    } else {
      await renderChapter(chNum, id, false, pulse);
    }
  }

  async function ensureSearchIndex() {
    if (searchIndex) return searchIndex;
    if (searchIndexPromise) return searchIndexPromise;

    searchIndexPromise = (async () => {
      const allFiles = CHAPTERS.flatMap((c) => c.files);
      const htmls = await Promise.all(allFiles.map(fetchFileHtml));
      const items = [];
      const parser = new DOMParser();

      for (const html of htmls) {
        const doc = parser.parseFromString('<div>' + html + '</div>', 'text/html');
        doc.querySelectorAll('.page-spread').forEach((sp) => {
          const text = (sp.textContent || '').replace(/\s+/g, ' ').trim();
          items.push({
            pageId: sp.id,
            label: sp.getAttribute('data-page-label') || sp.id,
            text,
            lower: text.toLowerCase(),
          });
        });
      }

      searchIndex = items;
      return items;
    })();

    return searchIndexPromise;
  }

  async function runSearch(query) {
    const q = String(query || '').trim().toLowerCase();
    if (q.length < 2) return [];
    const index = await ensureSearchIndex();
    const results = [];
    for (const item of index) {
      const idx = item.lower.indexOf(q);
      if (idx !== -1) {
        const start = Math.max(0, idx - 32);
        const end = Math.min(item.text.length, idx + q.length + 52);
        results.push({
          pageId: item.pageId,
          label: item.label,
          snippet:
            (start > 0 ? '…' : '') +
            item.text.slice(start, end) +
            (end < item.text.length ? '…' : ''),
        });
        if (results.length >= 20) break;
      }
    }
    return results;
  }

  // Click delegation: chapter prev/next buttons + internal page anchor links + QED action links
  document.addEventListener('click', (e) => {
    const navBtn = e.target && e.target.closest ? e.target.closest('button[data-nav-chapter]') : null;
    if (navBtn) {
      const nextCh = Number(navBtn.getAttribute('data-nav-chapter'));
      if (!Number.isNaN(nextCh)) {
        renderChapter(nextCh, null, false, false);
      }
      return;
    }

    const pageLink = e.target && e.target.closest ? e.target.closest('a[href^="#page-"]') : null;
    if (pageLink) {
      e.preventDefault();
      gotoPage(pageLink.getAttribute('href'), true, true);
      return;
    }

    const qedLink = e.target && e.target.closest ? e.target.closest('a[data-qed-action]') : null;
    if (!qedLink) return;
    const action = qedLink.getAttribute('data-qed-action') || 'diagnostic';
    const skillId = qedLink.getAttribute('data-skill-id') || '';
    const track = qedLink.getAttribute('data-track') || '4AM';
    const unit = qedLink.getAttribute('data-unit') || '';

    e.preventDefault();
    if (isEmbedded) {
      postToParent({
        type: 'qed:textbook-action',
        action,
        skillId,
        track,
        unit: unit ? Number(unit) : undefined,
      });
    } else {
      window.location.href = action === 'diagnostic' ? '/#diagnostic/4AM' : '/#studio';
    }
  });

  // Listen to commands from the React QED Textbook Reader shell
  window.addEventListener('message', (event) => {
    if (event.origin !== window.location.origin) return;
    const msg = event.data;
    if (!msg || typeof msg !== 'object') return;

    if (msg.type === 'qed:goto-page') {
      gotoPage(msg.pageId, msg.smooth !== false, Boolean(msg.pulse));
    } else if (msg.type === 'qed:goto-chapter') {
      const chNum = Number(msg.chapterNum);
      if (!Number.isNaN(chNum)) {
        renderChapter(chNum, msg.pageId || null, false, Boolean(msg.pulse));
      }
    } else if (msg.type === 'qed:set-qed-layer') {
      const enabled = Boolean(msg.enabled);
      document.body.classList.toggle('show-qed-layer', enabled);
      if (btnQed) btnQed.setAttribute('aria-pressed', String(enabled));
    } else if (msg.type === 'qed:set-compare') {
      const enabled = Boolean(msg.enabled);
      document.body.classList.toggle('qa-compare', enabled);
      if (btnCompare) btnCompare.setAttribute('aria-pressed', String(enabled));
    } else if (msg.type === 'qed:print') {
      window.print();
    } else if (msg.type === 'qed:search') {
      runSearch(msg.query).then((results) => {
        postToParent({ type: 'qed:search-results', query: msg.query, results });
      });
    }
  });

  if (pageSelect) {
    pageSelect.addEventListener('change', () => {
      gotoPage(pageSelect.value, false, false);
    });
  }

  if (btnCompare) {
    btnCompare.addEventListener('click', () => {
      const active = document.body.classList.toggle('qa-compare');
      btnCompare.setAttribute('aria-pressed', String(active));
    });
  }

  if (btnQed) {
    btnQed.addEventListener('click', () => {
      const active = document.body.classList.toggle('show-qed-layer');
      btnQed.setAttribute('aria-pressed', String(active));
    });
  }

  if (btnPrint) {
    btnPrint.addEventListener('click', () => window.print());
  }

  window.addEventListener('hashchange', () => {
    if (window.location.hash) {
      gotoPage(window.location.hash, true, true);
    }
  });

  function init() {
    populateStandaloneSelect();
    const initialTarget = params.get('page') || window.location.hash || 'page-cover';
    const canonical = normalizeCanonicalPageId(initialTarget);
    const chNum = resolveChapterNum(canonical);
    renderChapter(chNum, canonical, false, false);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

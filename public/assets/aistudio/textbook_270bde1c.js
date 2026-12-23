/* ==========================================================================
   QED 4AM Textbook Runtime — Fragment Loader, KaTeX Math, Navigation & QA Mode
   ========================================================================== */

(function () {
  const CHAPTER_FILES = [
    'chapters/front-matter.html',
    'chapters/chapter-01-a.html',
    'chapters/chapter-01-b.html',
    'chapters/chapter-02-a.html',
    'chapters/chapter-02-b.html',
    'chapters/chapter-03-a.html',
    'chapters/chapter-03-b.html',
    'chapters/chapter-04-a.html',
    'chapters/chapter-04-b.html',
    'chapters/chapter-05-a.html',
    'chapters/chapter-05-b.html',
    'chapters/chapter-06-a.html',
    'chapters/chapter-06-b.html',
    'chapters/chapter-07-a.html',
    'chapters/chapter-07-b.html',
    'chapters/chapter-08-a.html',
    'chapters/chapter-08-b.html',
    'chapters/chapter-09-a.html',
    'chapters/chapter-09-b.html',
    'chapters/chapter-10-a.html',
    'chapters/chapter-10-b.html',
    'chapters/chapter-11-a.html',
    'chapters/chapter-11-b.html',
    'chapters/chapter-12-a.html',
    'chapters/chapter-12-b.html',
    'chapters/chapter-13-a.html',
    'chapters/chapter-13-b.html',
    'chapters/chapter-14-a.html',
    'chapters/chapter-14-b.html',
  ];

  const stage = document.getElementById('book-stage');
  const pageSelect = document.getElementById('page-select');
  const btnCompare = document.getElementById('btn-compare');
  const btnQed = document.getElementById('btn-qed');
  const btnPrint = document.getElementById('btn-print');
  const statusEl = document.getElementById('load-status');

  async function loadChapters() {
    if (!stage) return;
    try {
      const parts = await Promise.all(
        CHAPTER_FILES.map(async (url) => {
          const res = await fetch(url, { cache: 'no-store' });
          if (!res.ok) throw new Error(`HTTP ${res.status} loading ${url}`);
          return res.text();
        })
      );
      stage.innerHTML = parts.join('\n');
      populatePageSelect();
      renderMath();
      if (statusEl) {
        const count = stage.querySelectorAll('.textbook-page').length;
        statusEl.textContent = `${count} صفحة A4 محمّلة`;
      }
      if (window.location.hash) {
        const target = document.querySelector(window.location.hash);
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    } catch (err) {
      stage.innerHTML =
        '<div style="background:#fff;border:1px solid #B5453A;padding:16px 20px;max-width:600px;color:#141413;">' +
        '<strong>تعذّر تحميل فصول الكتاب عبر file://</strong><br>' +
        'افتح الكتاب عبر الخادم المحلي: <code class="ltr">http://localhost:8765/textbook-4am/</code>' +
        '</div>';
      console.error(err);
    }
  }

  function populatePageSelect() {
    if (!pageSelect || !stage) return;
    pageSelect.innerHTML = '';
    const spreads = stage.querySelectorAll('.page-spread');
    spreads.forEach((sp) => {
      const opt = document.createElement('option');
      opt.value = sp.id;
      opt.textContent = sp.getAttribute('data-page-label') || sp.id;
      pageSelect.appendChild(opt);
    });
  }

  function renderMath() {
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

  if (pageSelect) {
    pageSelect.addEventListener('change', () => {
      const target = document.getElementById(pageSelect.value);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        history.replaceState(null, '', '#' + pageSelect.value);
      }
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

  window.addEventListener('DOMContentLoaded', loadChapters);
})();

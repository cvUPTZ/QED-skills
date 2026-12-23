import katex from 'katex';
import { normalizeTextbookPageId } from './textbook4amMap';

export interface TextbookChapterManifest {
  num: number;
  title: string;
  startPage: number;
  endPage: number;
  files: string[];
}

export interface TextbookSearchResult {
  pageId: string;
  label: string;
  snippet: string;
}

export const TEXTBOOK_4AM_MANIFEST: TextbookChapterManifest[] = [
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

const BASE_URL = '/textbook-4am/';
const CSS_FILES = [
  'vendor/katex/katex.min.css',
  'css/tokens.css',
  'css/typography.css',
  'css/layout.css',
  'css/components.css',
  'css/print.css',
];

const fileCache = new Map<string, string>();
let shadowCssPromise: Promise<string> | null = null;
let searchIndexPromise: Promise<Array<{ pageId: string; label: string; text: string; lower: string }>> | null = null;

export function resolveChapterNumForPage(rawPageId?: string | null): number {
  const id = normalizeTextbookPageId(rawPageId);
  if (id === 'page-cover' || id === 'page-sommaire') return 0;
  const m = id.match(/^page-p0*(\d+)$/i);
  if (!m) return 0;
  const pageNum = Number(m[1]);
  const found = TEXTBOOK_4AM_MANIFEST.find(
    (c) => c.num > 0 && pageNum >= c.startPage && pageNum <= c.endPage
  );
  return found ? found.num : 1;
}

async function fetchTextbookAsset(relPath: string): Promise<string> {
  const cached = fileCache.get(relPath);
  if (cached !== undefined) return cached;

  const res = await fetch(`${BASE_URL}${relPath}`, { credentials: 'same-origin' });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} loading ${relPath}`);
  }
  const text = await res.text();
  fileCache.set(relPath, text);
  return text;
}

export async function loadTextbookShadowCss(): Promise<string> {
  if (!shadowCssPromise) {
    shadowCssPromise = Promise.all(CSS_FILES.map(fetchTextbookAsset)).then((parts) => {
      const scoped = parts.map((css, idx) => {
        if (idx === 0) {
          // Rewrite relative KaTeX font paths to absolute /textbook-4am/vendor/katex/fonts/
          return css.replace(/url\((['"]?)fonts\//g, 'url($1/textbook-4am/vendor/katex/fonts/');
        }
        return css
          .replace(/:root\s*\{/g, ':host, .tb-root {')
          .replace(/\bhtml\s*\{/g, ':host {')
          .replace(/\bbody\s*\{/g, '.tb-root {')
          .replace(/\bbody\.(qa-compare|show-qed-layer|qed-embedded)\b/g, '.tb-root.$1');
      });

      const hostBase = `
        :host {
          display: block;
          width: 100%;
          min-height: 100%;
          direction: rtl;
          font-family: var(--font-ar, 'Cairo', 'Tajawal', 'IBM Plex Sans Arabic', sans-serif);
        }
        .tb-root {
          min-height: 100%;
          background: var(--desk-bg, #E5E3DC);
          color: var(--ink, #1B1B1A);
        }
        .page-spread {
          content-visibility: visible !important;
        }
        @media print {
          .tb-root {
            background: #FFFFFF !important;
          }
          .no-print {
            display: none !important;
          }
        }
      `;
      return `${scoped.join('\n')}\n${hostBase}`;
    });
  }
  return shadowCssPromise;
}

export async function loadChapterHtml(chapterNum: number): Promise<{
  chapter: TextbookChapterManifest;
  html: string;
}> {
  const chapter =
    TEXTBOOK_4AM_MANIFEST.find((c) => c.num === chapterNum) ?? TEXTBOOK_4AM_MANIFEST[0];
  const parts = await Promise.all(chapter.files.map(fetchTextbookAsset));
  return { chapter, html: parts.join('\n') };
}

/**
 * Safely parses bundled textbook HTML into a DocumentFragment with asset URLs rewritten,
 * scripts stripped, images set to lazy decoding, and inline/display KaTeX math rendered.
 */
export function buildChapterFragment(rawHtml: string, chapterNum: number): DocumentFragment {
  const doc = new DOMParser().parseFromString(`<div>${rawHtml}</div>`, 'text/html');
  const wrapper = doc.body.firstElementChild;
  const fragment = document.createDocumentFragment();

  if (wrapper) {
    // Strip any script tags or inline event handlers defensively
    wrapper.querySelectorAll('script, iframe, object, embed').forEach((el) => el.remove());
    wrapper.querySelectorAll('*').forEach((el) => {
      for (const attr of Array.from(el.attributes)) {
        if (attr.name.toLowerCase().startsWith('on')) {
          el.removeAttribute(attr.name);
        }
      }
    });

    // Rewrite relative textbook asset paths and mark images lazy
    wrapper.querySelectorAll('img').forEach((img) => {
      const src = img.getAttribute('src');
      if (src && !src.startsWith('/') && !src.startsWith('http') && !src.startsWith('data:')) {
        img.setAttribute('src', `${BASE_URL}${src.replace(/^\.\//, '')}`);
      }
      img.setAttribute('loading', 'lazy');
      img.setAttribute('decoding', 'async');
    });

    while (wrapper.firstChild) {
      fragment.appendChild(document.importNode(wrapper.firstChild, true));
    }
  }

  // Append clean prev/next chapter navigation strip
  const prev = TEXTBOOK_4AM_MANIFEST.find((c) => c.num === chapterNum - 1);
  const next = TEXTBOOK_4AM_MANIFEST.find((c) => c.num === chapterNum + 1);
  const nav = document.createElement('nav');
  nav.className = 'chapter-nav-strip no-print';
  nav.setAttribute('aria-label', 'التنقل بين الأبواب');

  if (prev) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chapter-nav-btn';
    btn.dataset.navChapter = String(prev.num);
    btn.textContent = `→ ${prev.title}`;
    nav.appendChild(btn);
  } else {
    nav.appendChild(document.createElement('span'));
  }

  if (next) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chapter-nav-btn';
    btn.dataset.navChapter = String(next.num);
    btn.textContent = `${next.title} ←`;
    nav.appendChild(btn);
  } else {
    nav.appendChild(document.createElement('span'));
  }

  fragment.appendChild(nav);
  renderMathInTree(fragment);
  return fragment;
}

const SKIP_MATH_TAGS = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'PRE', 'SVG']);

function renderMathInTree(root: Node): void {
  const textNodes: Text[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let current: Node | null = walker.nextNode();

  while (current) {
    const text = current.nodeValue;
    if (text && text.includes('$')) {
      let parent: Node | null = current.parentNode;
      let skip = false;
      while (parent && parent !== root) {
        if (
          parent.nodeType === Node.ELEMENT_NODE &&
          (SKIP_MATH_TAGS.has((parent as Element).tagName.toUpperCase()) ||
            (parent as Element).classList.contains('katex'))
        ) {
          skip = true;
          break;
        }
        parent = parent.parentNode;
      }
      if (!skip) {
        textNodes.push(current as Text);
      }
    }
    current = walker.nextNode();
  }

  const mathRegex = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g;

  for (const node of textNodes) {
    const raw = node.nodeValue || '';
    mathRegex.lastIndex = 0;
    if (!mathRegex.test(raw)) continue;

    mathRegex.lastIndex = 0;
    const frag = document.createDocumentFragment();
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = mathRegex.exec(raw)) !== null) {
      if (match.index > lastIndex) {
        frag.appendChild(document.createTextNode(raw.slice(lastIndex, match.index)));
      }
      const displayTex = match[1];
      const inlineTex = match[2];
      const tex = (displayTex ?? inlineTex ?? '').trim();
      const span = document.createElement('span');
      if (tex) {
        try {
          katex.render(tex, span, {
            displayMode: displayTex !== undefined,
            throwOnError: false,
            strict: false,
          });
        } catch {
          span.textContent = match[0];
        }
      } else {
        span.textContent = match[0];
      }
      frag.appendChild(span);
      lastIndex = mathRegex.lastIndex;
    }

    if (lastIndex < raw.length) {
      frag.appendChild(document.createTextNode(raw.slice(lastIndex)));
    }
    node.parentNode?.replaceChild(frag, node);
  }
}

export async function searchFullTextbook(query: string): Promise<TextbookSearchResult[]> {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];

  if (!searchIndexPromise) {
    searchIndexPromise = (async () => {
      const allFiles = TEXTBOOK_4AM_MANIFEST.flatMap((c) => c.files);
      const htmls = await Promise.all(allFiles.map(fetchTextbookAsset));
      const items: Array<{ pageId: string; label: string; text: string; lower: string }> = [];
      const parser = new DOMParser();

      for (const html of htmls) {
        const doc = parser.parseFromString(`<div>${html}</div>`, 'text/html');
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
      return items;
    })();
  }

  const index = await searchIndexPromise;
  const results: TextbookSearchResult[] = [];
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

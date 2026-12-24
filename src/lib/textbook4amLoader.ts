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

export interface LoadedChapterBundle {
  chapter: TextbookChapterManifest;
  html: string;
  shadowCss: string;
  preRenderedMath: boolean;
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
const FETCH_TIMEOUT_MS = 10000;
const CSS_FILES = [
  'vendor/katex/katex.min.css',
  'css/tokens.css',
  'css/typography.css',
  'css/layout.css',
  'css/components.css',
  'css/print.css',
];

let cachedShadowCss: string | null = null;
const cachedChapterMap = new Map<number, { chapter: TextbookChapterManifest; html: string; preRenderedMath: boolean }>();
const inFlightChapters = new Map<number, Promise<LoadedChapterBundle>>();
const fileCache = new Map<string, string>();
let fontsInjected = false;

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

function ensureKatexFontsInDocumentHead(fontCss?: string): void {
  if (fontsInjected || !fontCss || typeof document === 'undefined') return;
  if (document.getElementById('qed-katex-fonts-4am')) {
    fontsInjected = true;
    return;
  }
  const style = document.createElement('style');
  style.id = 'qed-katex-fonts-4am';
  style.textContent = fontCss;
  document.head.appendChild(style);
  fontsInjected = true;
}

async function fetchWithTimeout(url: string, timeoutMs = FETCH_TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { credentials: 'same-origin', signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

async function fetchStaticAssetFallback(relPath: string): Promise<string> {
  const cached = fileCache.get(relPath);
  if (cached !== undefined) return cached;

  const res = await fetchWithTimeout(`${BASE_URL}${relPath}`);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} loading ${relPath}`);
  }
  const text = await res.text();
  fileCache.set(relPath, text);
  return text;
}

async function loadShadowCssStaticFallback(): Promise<string> {
  if (cachedShadowCss) return cachedShadowCss;
  const parts = await Promise.all(CSS_FILES.map(fetchStaticAssetFallback));
  let fontCss = '';
  const scoped = parts.map((css, idx) => {
    if (idx === 0) {
      const rewritten = css.replace(
        /url\((['"]?)fonts\//g,
        'url($1/textbook-4am/vendor/katex/fonts/'
      );
      fontCss = (rewritten.match(/@font-face\{[^}]*\}/g) ?? []).join('\n');
      return rewritten;
    }
    return css
      .replace(/:root\s*\{/g, ':host, .tb-root {')
      .replace(/\bhtml\s*\{/g, ':host {')
      .replace(/\bbody\s*\{/g, '.tb-root {')
      .replace(/\bbody\.(qa-compare|show-qed-layer|qed-embedded)\b/g, '.tb-root.$1');
  });
  ensureKatexFontsInDocumentHead(fontCss);
  const hostBase = `
    :host { display: block; width: 100%; min-height: 100%; direction: rtl; font-family: var(--font-ar, 'Cairo', 'Tajawal', 'IBM Plex Sans Arabic', sans-serif); }
    .tb-root { min-height: 100%; background: var(--desk-bg, #E5E3DC); color: var(--ink, #1B1B1A); }
    .page-spread { content-visibility: auto; contain-intrinsic-size: 210mm 297mm; }
    @media print { .tb-root { background: #FFFFFF !important; } .page-spread { content-visibility: visible !important; } .no-print { display: none !important; } }
  `;
  cachedShadowCss = `${scoped.join('\n')}\n${hostBase}`;
  return cachedShadowCss;
}

/**
 * Loads a 4AM textbook chapter (with server-pre-rendered KaTeX + scoped Shadow DOM CSS)
 * in ONE single HTTP request, with in-memory caching, single-flight deduplication,
 * strict timeout protection, and static-file fallback.
 */
export class TextbookAccessDeniedError extends Error {
  reason?: string;
  constructor(message: string, reason?: string) {
    super(message);
    this.name = 'TextbookAccessDeniedError';
    this.reason = reason;
  }
}

export async function loadChapterBundle(rawChapterNum: number): Promise<LoadedChapterBundle> {
  const chapterMeta =
    TEXTBOOK_4AM_MANIFEST.find((c) => c.num === rawChapterNum) ?? TEXTBOOK_4AM_MANIFEST[0];
  const chNum = chapterMeta.num;

  const cachedCh = cachedChapterMap.get(chNum);
  if (cachedCh && cachedShadowCss) {
    return {
      chapter: cachedCh.chapter,
      html: cachedCh.html,
      shadowCss: cachedShadowCss,
      preRenderedMath: cachedCh.preRenderedMath,
    };
  }

  const existing = inFlightChapters.get(chNum);
  if (existing) return existing;

  const promise = (async (): Promise<LoadedChapterBundle> => {
    const needCss = !cachedShadowCss;
    try {
      const res = await fetchWithTimeout(
        `/api/textbook-4am/chapter/${chNum}?css=${needCss ? '1' : '0'}`
      );
      if (res.status === 401 || res.status === 403) {
        const errBody = (await res.json().catch(() => ({}))) as {
          error?: string;
          reason?: string;
        };
        throw new TextbookAccessDeniedError(
          errBody.error || 'الوصول إلى كتاب 4AM مخصّص للأساتذة المصرّح لهم فقط.',
          errBody.reason
        );
      }
      if (res.ok) {
        const data = (await res.json()) as {
          chapter?: TextbookChapterManifest;
          html?: string;
          preRenderedMath?: boolean;
          shadowCss?: string;
          fontCss?: string;
        };
        if (typeof data.html === 'string') {
          if (data.fontCss) {
            ensureKatexFontsInDocumentHead(data.fontCss);
          }
          if (data.shadowCss) {
            cachedShadowCss = data.shadowCss;
          }
          const finalCss = cachedShadowCss ?? (await loadShadowCssStaticFallback());
          const resolvedChapter = data.chapter ?? chapterMeta;
          const preRenderedMath = data.preRenderedMath === true;
          cachedChapterMap.set(chNum, {
            chapter: resolvedChapter,
            html: data.html,
            preRenderedMath,
          });
          return {
            chapter: resolvedChapter,
            html: data.html,
            shadowCss: finalCss,
            preRenderedMath,
          };
        }
      }
    } catch (err) {
      if (err instanceof TextbookAccessDeniedError) {
        throw err;
      }
      // Fall through cleanly to static asset fallback below for network errors only
    }

    // Fallback: direct static files from /textbook-4am/
    const [cssText, htmlParts] = await Promise.all([
      loadShadowCssStaticFallback(),
      Promise.all(chapterMeta.files.map(fetchStaticAssetFallback)),
    ]);
    const html = htmlParts.join('\n');
    cachedChapterMap.set(chNum, {
      chapter: chapterMeta,
      html,
      preRenderedMath: false,
    });
    return {
      chapter: chapterMeta,
      html,
      shadowCss: cssText,
      preRenderedMath: false,
    };
  })();

  inFlightChapters.set(chNum, promise);
  promise.finally(() => {
    inFlightChapters.delete(chNum);
  });
  return promise;
}

export function clearTextbookChapterCache(): void {
  cachedChapterMap.clear();
  inFlightChapters.clear();
}

export function prefetchTextbookChapter(chapterNum: number): void {
  if (chapterNum < 0 || chapterNum > 14) return;
  if (cachedChapterMap.has(chapterNum) || inFlightChapters.has(chapterNum)) return;
  void loadChapterBundle(chapterNum).catch(() => {
    // Silent best-effort prefetch
  });
}

/**
 * Safely parses chapter HTML into a DocumentFragment with asset URLs rewritten,
 * scripts stripped, lazy image decoding enforced, and KaTeX rendered ONLY if
 * not already pre-rendered on the server.
 */
export function buildChapterFragment(
  rawHtml: string,
  chapterNum: number,
  preRenderedMath = false
): DocumentFragment {
  const doc = new DOMParser().parseFromString(`<div>${rawHtml}</div>`, 'text/html');
  const wrapper = doc.body.firstElementChild;
  const fragment = document.createDocumentFragment();

  if (wrapper) {
    // Strip any script tags or inline event handlers defensively
    wrapper.querySelectorAll('script, iframe, object, embed').forEach((el) => el.remove());
    if (!preRenderedMath) {
      wrapper.querySelectorAll('*').forEach((el) => {
        for (const attr of Array.from(el.attributes)) {
          if (attr.name.toLowerCase().startsWith('on')) {
            el.removeAttribute(attr.name);
          }
        }
      });

      wrapper.querySelectorAll('img').forEach((img) => {
        const src = img.getAttribute('src');
        if (src && !src.startsWith('/') && !src.startsWith('http') && !src.startsWith('data:')) {
          img.setAttribute('src', `${BASE_URL}${src.replace(/^\.\//, '')}`);
        }
        img.setAttribute('loading', 'lazy');
        img.setAttribute('decoding', 'async');
      });
    }

    while (wrapper.firstChild) {
      fragment.appendChild(document.adoptNode(wrapper.firstChild));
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
  if (!preRenderedMath) {
    renderMathInTree(fragment);
  }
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
  const q = query.trim();
  if (q.length < 2) return [];

  try {
    const res = await fetchWithTimeout(`/api/textbook-4am/search?q=${encodeURIComponent(q)}`, 8000);
    if (res.ok) {
      const data = (await res.json()) as { results?: TextbookSearchResult[] };
      if (Array.isArray(data.results)) return data.results;
    }
  } catch {
    // Ignore transient search errors
  }
  return [];
}

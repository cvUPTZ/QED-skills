/**
 * Fast Single-Request Loader for the 1AS-ST Digital Textbook (Shadow DOM)
 */

export interface Textbook1ASChapterMeta {
  num: number;
  title: string;
  startPage: number;
  endPage: number;
  files: string[];
}

export interface Textbook1ASBundle {
  chapter: Textbook1ASChapterMeta;
  html: string;
  shadowCss: string;
  preRenderedMath: boolean;
}

export interface Textbook1ASSearchResult {
  pageId: string;
  label: string;
  snippet: string;
}

let cachedShadowCss: string | null = null;
const chapterCache = new Map<number, { chapter: Textbook1ASChapterMeta; html: string; preRenderedMath: boolean }>();
const inflightMap = new Map<number, Promise<Textbook1ASBundle>>();

function injectFontCssOnce(fontCss?: string) {
  if (!fontCss || typeof document === 'undefined') return;
  if (document.getElementById('qed-tb-katex-fonts')) return;
  const style = document.createElement('style');
  style.id = 'qed-tb-katex-fonts';
  style.textContent = fontCss;
  document.head.appendChild(style);
}

export async function load1ASChapterBundle(chapterNum: number): Promise<Textbook1ASBundle> {
  const cached = chapterCache.get(chapterNum);
  if (cached && cachedShadowCss) {
    return {
      chapter: cached.chapter,
      html: cached.html,
      shadowCss: cachedShadowCss,
      preRenderedMath: cached.preRenderedMath,
    };
  }

  const existing = inflightMap.get(chapterNum);
  if (existing) return existing;

  const needCss = !cachedShadowCss;
  const promise = (async (): Promise<Textbook1ASBundle> => {
    const res = await fetch(
      `/api/textbook-1as/chapter/${chapterNum}${needCss ? '?css=1' : ''}`,
      { credentials: 'same-origin' }
    );
    if (!res.ok) {
      throw new Error(`تعذّر تحميل الباب ${chapterNum} (HTTP ${res.status})`);
    }
    const data = (await res.json()) as {
      chapter: Textbook1ASChapterMeta;
      html: string;
      preRenderedMath?: boolean;
      shadowCss?: string;
      fontCss?: string;
    };
    if (data.shadowCss) cachedShadowCss = data.shadowCss;
    if (data.fontCss) injectFontCssOnce(data.fontCss);
    const entry = {
      chapter: data.chapter,
      html: data.html,
      preRenderedMath: Boolean(data.preRenderedMath),
    };
    chapterCache.set(chapterNum, entry);
    return {
      chapter: entry.chapter,
      html: entry.html,
      shadowCss: cachedShadowCss || '',
      preRenderedMath: entry.preRenderedMath,
    };
  })();

  inflightMap.set(chapterNum, promise);
  try {
    return await promise;
  } finally {
    inflightMap.delete(chapterNum);
  }
}

export function prefetch1ASChapter(chapterNum: number): void {
  if (chapterCache.has(chapterNum) || inflightMap.has(chapterNum)) return;
  void load1ASChapterBundle(chapterNum).catch(() => {});
}

export function build1ASChapterFragment(html: string): DocumentFragment {
  const parser = new DOMParser();
  const doc = parser.parseFromString(`<div id="tb1as-wrap">${html}</div>`, 'text/html');
  const wrapper = doc.getElementById('tb1as-wrap');
  const fragment = document.createDocumentFragment();
  if (!wrapper) return fragment;
  while (wrapper.firstChild) {
    fragment.appendChild(document.adoptNode(wrapper.firstChild));
  }
  return fragment;
}

export async function search1ASTextbook(query: string): Promise<Textbook1ASSearchResult[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  try {
    const res = await fetch(`/api/textbook-1as/search?q=${encodeURIComponent(q)}`, {
      credentials: 'same-origin',
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { results?: Textbook1ASSearchResult[] };
    return Array.isArray(data.results) ? data.results : [];
  } catch {
    return [];
  }
}

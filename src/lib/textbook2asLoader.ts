/**
 * Fast Single-Request Loader for the 2AS Digital Textbook (Shadow DOM)
 */

export interface Textbook2ASChapterMeta {
  num: number;
  title: string;
  startPage: number;
  endPage: number;
  files: string[];
}

export interface Textbook2ASBundle {
  chapter: Textbook2ASChapterMeta;
  html: string;
  shadowCss: string;
  preRenderedMath: boolean;
}

export interface Textbook2ASSearchResult {
  pageId: string;
  label: string;
  snippet: string;
}

let cachedShadowCss: string | null = null;
const chapterCache = new Map<
  number,
  { chapter: Textbook2ASChapterMeta; html: string; preRenderedMath: boolean }
>();
const inflightMap = new Map<number, Promise<Textbook2ASBundle>>();

function injectFontCssOnce(fontCss?: string) {
  if (!fontCss || typeof document === 'undefined') return;
  if (document.getElementById('qed-tb-katex-fonts')) return;
  const style = document.createElement('style');
  style.id = 'qed-tb-katex-fonts';
  style.textContent = fontCss;
  document.head.appendChild(style);
}

export async function load2ASChapterBundle(chapterNum: number): Promise<Textbook2ASBundle> {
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
  const promise = (async (): Promise<Textbook2ASBundle> => {
    const res = await fetch(
      `/api/textbook-2as/chapter/${chapterNum}${needCss ? '?css=1' : ''}`,
      { credentials: 'same-origin' }
    );
    if (!res.ok) {
      throw new Error(`تعذّر تحميل المحور ${chapterNum} (HTTP ${res.status})`);
    }
    const data = (await res.json()) as {
      chapter: Textbook2ASChapterMeta;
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

export function prefetch2ASChapter(chapterNum: number): void {
  if (chapterCache.has(chapterNum) || inflightMap.has(chapterNum)) return;
  void load2ASChapterBundle(chapterNum).catch(() => {});
}

export function build2ASChapterFragment(html: string): DocumentFragment {
  const parser = new DOMParser();
  const doc = parser.parseFromString(`<div id="tb2as-wrap">${html}</div>`, 'text/html');
  const wrapper = doc.getElementById('tb2as-wrap');
  const fragment = document.createDocumentFragment();
  if (!wrapper) return fragment;
  while (wrapper.firstChild) {
    fragment.appendChild(document.adoptNode(wrapper.firstChild));
  }
  return fragment;
}

export async function search2ASTextbook(query: string): Promise<Textbook2ASSearchResult[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  try {
    const res = await fetch(`/api/textbook-2as/search?q=${encodeURIComponent(q)}`, {
      credentials: 'same-origin',
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { results?: Textbook2ASSearchResult[] };
    return Array.isArray(data.results) ? data.results : [];
  } catch {
    return [];
  }
}

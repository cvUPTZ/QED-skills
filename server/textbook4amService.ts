import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import katex from 'katex';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface ServerTextbookChapterMeta {
  num: number;
  title: string;
  startPage: number;
  endPage: number;
  files: string[];
}

export interface ServerTextbookChapterPayload {
  chapter: ServerTextbookChapterMeta;
  html: string;
  preRenderedMath: true;
  shadowCss?: string;
  fontCss?: string;
}

export interface ServerTextbookSearchResult {
  pageId: string;
  label: string;
  snippet: string;
}

export const SERVER_TEXTBOOK_4AM_MANIFEST: ServerTextbookChapterMeta[] = [
  {
    num: 0,
    title: 'الغلاف والفهرس',
    startPage: 0,
    endPage: 6,
    files: ['chapters/front-matter.html'],
  },
  {
    num: 1,
    title: 'الباب 1: الأعداد الطبيعية والأعداد الناطقة',
    startPage: 7,
    endPage: 18,
    files: ['chapters/chapter-01-a.html', 'chapters/chapter-01-b.html'],
  },
  {
    num: 2,
    title: 'الباب 2: الحساب على الجذور',
    startPage: 19,
    endPage: 30,
    files: ['chapters/chapter-02-a.html', 'chapters/chapter-02-b.html'],
  },
  {
    num: 3,
    title: 'الباب 3: الحساب الحرفي',
    startPage: 31,
    endPage: 42,
    files: ['chapters/chapter-03-a.html', 'chapters/chapter-03-b.html'],
  },
  {
    num: 4,
    title: 'الباب 4: المعادلات والمتراجحات',
    startPage: 43,
    endPage: 54,
    files: ['chapters/chapter-04-a.html', 'chapters/chapter-04-b.html'],
  },
  {
    num: 5,
    title: 'الباب 5: جمل معادلتين',
    startPage: 55,
    endPage: 64,
    files: ['chapters/chapter-05-a.html', 'chapters/chapter-05-b.html'],
  },
  {
    num: 6,
    title: 'الباب 6: الدالة الخطية والتناسبية',
    startPage: 65,
    endPage: 76,
    files: ['chapters/chapter-06-a.html', 'chapters/chapter-06-b.html'],
  },
  {
    num: 7,
    title: 'الباب 7: الدالة التآلفية',
    startPage: 77,
    endPage: 90,
    files: ['chapters/chapter-07-a.html', 'chapters/chapter-07-b.html'],
  },
  {
    num: 8,
    title: 'الباب 8: الإحصاء',
    startPage: 91,
    endPage: 102,
    files: ['chapters/chapter-08-a.html', 'chapters/chapter-08-b.html'],
  },
  {
    num: 9,
    title: 'الباب 9: خاصية طالس',
    startPage: 103,
    endPage: 114,
    files: ['chapters/chapter-09-a.html', 'chapters/chapter-09-b.html'],
  },
  {
    num: 10,
    title: 'الباب 10: حساب المثلثات',
    startPage: 115,
    endPage: 126,
    files: ['chapters/chapter-10-a.html', 'chapters/chapter-10-b.html'],
  },
  {
    num: 11,
    title: 'الباب 11: الأشعة والانسحاب',
    startPage: 127,
    endPage: 138,
    files: ['chapters/chapter-11-a.html', 'chapters/chapter-11-b.html'],
  },
  {
    num: 12,
    title: 'الباب 12: الأشعة في معلم',
    startPage: 139,
    endPage: 150,
    files: ['chapters/chapter-12-a.html', 'chapters/chapter-12-b.html'],
  },
  {
    num: 13,
    title: 'الباب 13: الدوران والزوايا والمضلعات',
    startPage: 151,
    endPage: 162,
    files: ['chapters/chapter-13-a.html', 'chapters/chapter-13-b.html'],
  },
  {
    num: 14,
    title: 'الباب 14: الهندسة في الفضاء',
    startPage: 163,
    endPage: 174,
    files: ['chapters/chapter-14-a.html', 'chapters/chapter-14-b.html'],
  },
];

const CSS_FILES = [
  'vendor/katex/katex.min.css',
  'css/tokens.css',
  'css/typography.css',
  'css/layout.css',
  'css/components.css',
  'css/print.css',
];

let resolvedBaseDir: string | null = null;
let cachedCssBundle: { shadowCss: string; fontCss: string } | null = null;
const cachedChapterHtml = new Map<number, string>();
let cachedSearchIndex: Array<{ pageId: string; label: string; text: string; lower: string }> | null = null;

function resolveTextbookDir(): string {
  if (resolvedBaseDir) return resolvedBaseDir;
  const candidates = [
    path.resolve(__dirname, '../public/textbook-4am'),
    path.resolve(__dirname, '../dist/textbook-4am'),
    path.resolve(process.cwd(), 'public/textbook-4am'),
    path.resolve(process.cwd(), 'dist/textbook-4am'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'chapters/front-matter.html'))) {
      resolvedBaseDir = dir;
      return dir;
    }
  }
  throw new Error('ملفات كتاب الرياضيات 4AM غير موجودة على الخادم.');
}

function readTextbookFile(relPath: string): string {
  const baseDir = resolveTextbookDir();
  const fullPath = path.resolve(baseDir, relPath);
  if (!fullPath.startsWith(baseDir)) {
    throw new Error('Invalid textbook path');
  }
  return fs.readFileSync(fullPath, 'utf8');
}

export function getTextbook4amCssBundle(): { shadowCss: string; fontCss: string } {
  if (cachedCssBundle) return cachedCssBundle;

  let fontCss = '';
  const scopedParts = CSS_FILES.map((relPath, idx) => {
    const css = readTextbookFile(relPath);
    if (idx === 0) {
      const rewritten = css.replace(
        /url\((['"]?)fonts\//g,
        'url($1/textbook-4am/vendor/katex/fonts/'
      );
      // Extract @font-face declarations so the client can register them on document.head
      // (Chromium ignores @font-face declared exclusively inside Shadow DOM <style>).
      const faces = rewritten.match(/@font-face\{[^}]*\}/g) ?? [];
      fontCss = faces.join('\n');
      return rewritten;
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
    .book-stage {
      width: 100%;
      box-sizing: border-box;
    }
    .page-spread {
      content-visibility: auto;
      contain-intrinsic-size: 210mm 297mm;
      zoom: var(--tb-zoom, 1);
      margin-inline: auto;
    }
    @media print {
      .tb-root {
        background: #FFFFFF !important;
      }
      .page-spread {
        content-visibility: visible !important;
        zoom: 1 !important;
      }
      .no-print {
        display: none !important;
      }
    }
  `;

  cachedCssBundle = {
    shadowCss: `${scopedParts.join('\n')}\n${hostBase}`,
    fontCss,
  };
  return cachedCssBundle;
}

function decodeHtmlEntitiesForTex(input: string): string {
  return input
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

const SKIP_MATH_OPEN = /^<(script|style|svg|code|pre|textarea)\b/i;
const SKIP_MATH_CLOSE = /^<\/(script|style|svg|code|pre|textarea)\s*>/i;

/**
 * Tag-aware HTML text-segment KaTeX renderer.
 * Only renders $...$ and $$...$$ in HTML text nodes (never inside tag attributes,
 * <svg>, <script>, <style>, <code>, or <pre>).
 */
function prerenderKatexInHtml(rawHtml: string): string {
  // Strip any active content tags defensively
  let cleaned = rawHtml
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<iframe\b[\s\S]*?<\/iframe>/gi, '')
    .replace(/<object\b[\s\S]*?<\/object>/gi, '')
    .replace(/<embed\b[^>]*>/gi, '')
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');

  // Rewrite relative image paths to /textbook-4am/... and enforce lazy async decoding
  cleaned = cleaned.replace(/<img\b([^>]*)>/gi, (_full, attrs: string) => {
    let nextAttrs = attrs.replace(
      /\bsrc\s*=\s*(["'])(?!\/|https?:|data:)([^"']+)\1/i,
      (_m, q: string, p: string) => `src=${q}/textbook-4am/${p.replace(/^\.\//, '')}${q}`
    );
    if (!/\bloading\s*=/i.test(nextAttrs)) {
      nextAttrs += ' loading="lazy"';
    }
    if (!/\bdecoding\s*=/i.test(nextAttrs)) {
      nextAttrs += ' decoding="async"';
    }
    return `<img${nextAttrs}>`;
  });

  // Fast tag-aware scan: split into HTML comments, HTML tags, and text chunks
  const tokens = cleaned.match(/<!--[\s\S]*?-->|<[^>]+>|[^<]+/g);
  if (!tokens) return cleaned;

  const mathRegex = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g;
  let skipDepth = 0;
  const out: string[] = new Array(tokens.length);

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.startsWith('<!--')) {
      out[i] = '';
      continue;
    }
    if (tok.startsWith('<')) {
      if (SKIP_MATH_OPEN.test(tok) && !tok.endsWith('/>')) {
        skipDepth++;
      } else if (SKIP_MATH_CLOSE.test(tok) && skipDepth > 0) {
        skipDepth--;
      }
      out[i] = tok;
      continue;
    }

    if (skipDepth > 0 || !tok.includes('$')) {
      out[i] = tok;
      continue;
    }

    mathRegex.lastIndex = 0;
    out[i] = tok.replace(mathRegex, (full, displayTex?: string, inlineTex?: string) => {
      const rawTex = (displayTex ?? inlineTex ?? '').trim();
      if (!rawTex) return full;
      try {
        const decoded = decodeHtmlEntitiesForTex(rawTex);
        return katex.renderToString(decoded, {
          displayMode: displayTex !== undefined,
          throwOnError: false,
          strict: false,
        });
      } catch {
        return full;
      }
    });
  }

  return out.join('');
}

export function getTextbook4amChapterPayload(
  rawChapterNum: number,
  includeCss: boolean
): ServerTextbookChapterPayload {
  const chapter =
    SERVER_TEXTBOOK_4AM_MANIFEST.find((c) => c.num === rawChapterNum) ??
    SERVER_TEXTBOOK_4AM_MANIFEST[0];

  let html = cachedChapterHtml.get(chapter.num);
  if (html === undefined) {
    const raw = chapter.files.map(readTextbookFile).join('\n');
    html = prerenderKatexInHtml(raw);
    cachedChapterHtml.set(chapter.num, html);
  }

  if (includeCss) {
    const { shadowCss, fontCss } = getTextbook4amCssBundle();
    return {
      chapter,
      html,
      preRenderedMath: true,
      shadowCss,
      fontCss,
    };
  }

  return {
    chapter,
    html,
    preRenderedMath: true,
  };
}

function stripTagsToText(html: string): string {
  return html
    .replace(/<svg\b[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function searchTextbook4amServer(query: string): ServerTextbookSearchResult[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];

  if (!cachedSearchIndex) {
    const index: Array<{ pageId: string; label: string; text: string; lower: string }> = [];
    const spreadRe = /<div\b[^>]*class="[^"]*page-spread[^"]*"[^>]*>/gi;

    for (const ch of SERVER_TEXTBOOK_4AM_MANIFEST) {
      for (const rel of ch.files) {
        const html = readTextbookFile(rel);
        const matches: Array<{ idx: number; tag: string }> = [];
        let m: RegExpExecArray | null;
        spreadRe.lastIndex = 0;
        while ((m = spreadRe.exec(html)) !== null) {
          matches.push({ idx: m.index, tag: m[0] });
        }
        for (let i = 0; i < matches.length; i++) {
          const start = matches[i].idx;
          const end = i + 1 < matches.length ? matches[i + 1].idx : html.length;
          const chunk = html.slice(start, end);
          const idMatch = matches[i].tag.match(/\bid="([^"]+)"/i);
          const labelMatch = matches[i].tag.match(/\bdata-page-label="([^"]+)"/i);
          const pageId = idMatch?.[1] || '';
          if (!pageId) continue;
          const text = stripTagsToText(chunk);
          index.push({
            pageId,
            label: labelMatch?.[1] || pageId,
            text,
            lower: text.toLowerCase(),
          });
        }
      }
    }
    cachedSearchIndex = index;
  }

  const results: ServerTextbookSearchResult[] = [];
  for (const item of cachedSearchIndex) {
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

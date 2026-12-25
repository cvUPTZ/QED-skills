import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import katex from 'katex';
import {
  getTextbook4amCssBundle,
  ServerTextbookChapterMeta,
  ServerTextbookChapterPayload,
  ServerTextbookSearchResult,
} from './textbook4amService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const SERVER_TEXTBOOK_1AS_MANIFEST: ServerTextbookChapterMeta[] = [
  {
    num: 0,
    title: 'الغلاف والفهرس',
    startPage: 0,
    endPage: 0,
    files: ['chapters/front-matter.html'],
  },
  {
    num: 1,
    title: 'الباب 1: الأعداد والحساب',
    startPage: 1,
    endPage: 24,
    files: ['chapters/chapter-01-a.html', 'chapters/chapter-01-b.html'],
  },
  {
    num: 2,
    title: 'الباب 2: الترتيب - المجالات - القيمة المطلقة',
    startPage: 26,
    endPage: 48,
    files: ['chapters/chapter-02-a.html', 'chapters/chapter-02-b.html'],
  },
  {
    num: 3,
    title: 'الباب 3: عموميات على الدوال',
    startPage: 49,
    endPage: 83,
    files: ['chapters/chapter-03-a.html', 'chapters/chapter-03-b.html'],
  },
  {
    num: 4,
    title: 'الباب 4: الدّوال المرجعية',
    startPage: 84,
    endPage: 113,
    files: ['chapters/chapter-04-a.html', 'chapters/chapter-04-b.html'],
  },
  {
    num: 5,
    title: 'الباب 5: المعادلات والمتراجحات',
    startPage: 114,
    endPage: 139,
    files: ['chapters/chapter-05-a.html', 'chapters/chapter-05-b.html'],
  },
  {
    num: 6,
    title: 'الباب 6: الإحصاء',
    startPage: 141,
    endPage: 183,
    files: ['chapters/chapter-06-a.html', 'chapters/chapter-06-b.html'],
  },
  {
    num: 7,
    title: 'الباب 7: الهندسة الفضائية',
    startPage: 185,
    endPage: 215,
    files: ['chapters/chapter-07-a.html', 'chapters/chapter-07-b.html'],
  },
  {
    num: 8,
    title: 'الباب 8: الهندسة المستوية',
    startPage: 216,
    endPage: 251,
    files: ['chapters/chapter-08-a.html', 'chapters/chapter-08-b.html'],
  },
  {
    num: 9,
    title: 'الباب 9: الحساب الشعاعي والهندسة التحليلية',
    startPage: 252,
    endPage: 279,
    files: ['chapters/chapter-09-a.html', 'chapters/chapter-09-b.html'],
  },
];

let resolvedBaseDir: string | null = null;
let cached1asCssBundle: { shadowCss: string; fontCss: string } | null = null;
const cachedChapterHtml = new Map<number, string>();
let cachedSearchIndex: Array<{ pageId: string; label: string; text: string; lower: string }> | null =
  null;

function resolveTextbook1asBaseDir(): string {
  if (resolvedBaseDir) return resolvedBaseDir;
  const candidates = [
    path.resolve(__dirname, '../public/1as-st'),
    path.resolve(process.cwd(), 'public/1as-st'),
    path.resolve(__dirname, '../dist/1as-st'),
    path.resolve(process.cwd(), 'dist/1as-st'),
  ];
  for (const dir of candidates) {
    if (
      fs.existsSync(path.join(dir, 'chapters/chapter-01-a.html')) ||
      fs.existsSync(path.join(dir, 'chapters/chapter-01.html'))
    ) {
      resolvedBaseDir = dir;
      return dir;
    }
  }
  resolvedBaseDir = candidates[0];
  return resolvedBaseDir;
}

function read1asFile(relPath: string): string {
  const full = path.join(resolveTextbook1asBaseDir(), relPath);
  if (!fs.existsSync(full)) return '';
  return fs.readFileSync(full, 'utf8');
}

function decodeHtmlEntitiesForTex(raw: string): string {
  return raw
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

const SKIP_MATH_OPEN = /^<(script|style|noscript|textarea|pre|code|svg)\b/i;
const SKIP_MATH_CLOSE = /^<\/(script|style|noscript|textarea|pre|code|svg)\b/i;

function prerender1asHtml(html: string): string {
  // Rewrite relative asset URLs to absolute /1as-st/assets/... and strip any script tags
  const cleaned = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/\bsrc=(["'])assets\//gi, 'src=$1/1as-st/assets/')
    .replace(/\bhref=(["'])assets\//gi, 'href=$1/1as-st/assets/')
    // Pre-render explicit math-inline/math-display spans first so bare `<` inequalities (e.g. $x_1 < x_2$) never split HTML tokenization
    .replace(
      /<span\s+class="math-(inline|display)">\s*(\$\$?[\s\S]*?\$\$?)\s*<\/span>/gi,
      (full, kind: string, expr: string) => {
        const isDisplay = kind.toLowerCase() === 'display' || expr.startsWith('$$');
        const inner = expr.replace(/^\$\$?/, '').replace(/\$\$?$/, '').trim();
        if (!inner) return full;
        try {
          const decoded = decodeHtmlEntitiesForTex(inner);
          const rendered = katex.renderToString(decoded, {
            displayMode: isDisplay,
            throwOnError: false,
            strict: false,
          });
          return `<span class="math-${kind}">${rendered}</span>`;
        } catch {
          return full;
        }
      }
    );

  const tokens = cleaned.match(/<!--[\s\S]*?-->|<\/?[a-zA-Z][^>]*>|(?:[^<]|<(?![a-zA-Z/!]))+/g);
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

function getTextbook1asCssBundle(): { shadowCss: string; fontCss: string } {
  if (cached1asCssBundle) return cached1asCssBundle;
  const base4am = getTextbook4amCssBundle();
  const cssFiles = [
    'css/tokens.css',
    'css/typography.css',
    'css/layout.css',
    'css/components.css',
    'css/print.css',
  ];
  const ownParts = cssFiles
    .map((rel) => read1asFile(rel))
    .filter(Boolean)
    .map((css) =>
      css
        .replace(/:root\s*\{/g, ':host, .tb-root {')
        .replace(/\bhtml\s*\{/g, ':host {')
        .replace(/\bbody\s*\{/g, '.tb-root {')
        .replace(/\bbody\.(qa-compare|show-qed-layer|qed-embedded)\b/g, '.tb-root.$1')
    );

  if (ownParts.length === 0) {
    cached1asCssBundle = base4am;
    return cached1asCssBundle;
  }

  // Layer 1AS-specific CSS on top of KaTeX + base Shadow DOM styles
  cached1asCssBundle = {
    shadowCss: `${base4am.shadowCss}\n/* === 1AS-ST Dedicated Stylesheet === */\n${ownParts.join('\n')}`,
    fontCss: base4am.fontCss,
  };
  return cached1asCssBundle;
}

export function getTextbook1asChapterPayload(
  rawChapterNum: number,
  includeCss: boolean
): ServerTextbookChapterPayload {
  const chapter =
    SERVER_TEXTBOOK_1AS_MANIFEST.find((c) => c.num === rawChapterNum) ??
    SERVER_TEXTBOOK_1AS_MANIFEST[1];

  let html = cachedChapterHtml.get(chapter.num);
  if (html === undefined) {
    const raw = chapter.files.map(read1asFile).join('\n');
    html = prerender1asHtml(raw);
    cachedChapterHtml.set(chapter.num, html);
  }

  if (includeCss) {
    const { shadowCss, fontCss } = getTextbook1asCssBundle();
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

function normalizeArabicForSearch(s: string): string {
  return s
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '') // strip Arabic diacritics (shadda, fatha, etc.) & tatweel
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .toLowerCase();
}

function stripTagsToText(html: string): string {
  return html
    .replace(/<svg\b[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\$\$/g, '')
    .replace(/\$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function searchTextbook1asServer(query: string): ServerTextbookSearchResult[] {
  const q = normalizeArabicForSearch(query.trim());
  if (q.length < 2) return [];

  if (!cachedSearchIndex) {
    const index: Array<{ pageId: string; label: string; text: string; lower: string }> = [];
    const spreadRe = /<div\b[^>]*class="[^"]*page-spread[^"]*"[^>]*>/gi;

    for (const ch of SERVER_TEXTBOOK_1AS_MANIFEST) {
      for (const rel of ch.files) {
        const html = read1asFile(rel);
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
            lower: normalizeArabicForSearch(text),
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

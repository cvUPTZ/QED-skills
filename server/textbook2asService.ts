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

export const SERVER_TEXTBOOK_2AS_MANIFEST: ServerTextbookChapterMeta[] = [
  { num: 0, title: 'الغلاف والمقدمة والفهرس', startPage: 0, endPage: 6, files: ['chapters/front-matter.html'] },
  { num: 1, title: 'المحور 1: الدوال العددية', startPage: 7, endPage: 34, files: ['chapters/chapter-01-a.html', 'chapters/chapter-01-b.html'] },
  { num: 2, title: 'المحور 2: الدوال كثيرات الحدود', startPage: 35, endPage: 60, files: ['chapters/chapter-02-a.html', 'chapters/chapter-02-b.html'] },
  { num: 3, title: 'المحور 3: الاشتقاقية', startPage: 61, endPage: 90, files: ['chapters/chapter-03-a.html', 'chapters/chapter-03-b.html'] },
  { num: 4, title: 'المحور 4: تطبيقات الاشتقاقية', startPage: 91, endPage: 108, files: ['chapters/chapter-04-a.html', 'chapters/chapter-04-b.html'] },
  { num: 5, title: 'المحور 5: النهايات', startPage: 109, endPage: 142, files: ['chapters/chapter-05-a.html', 'chapters/chapter-05-b.html'] },
  { num: 6, title: 'المحور 6: المتتاليات العددية', startPage: 143, endPage: 176, files: ['chapters/chapter-06-a.html', 'chapters/chapter-06-b.html'] },
  { num: 7, title: 'المحور 7: المرجح في المستوي', startPage: 177, endPage: 208, files: ['chapters/chapter-07-a.html', 'chapters/chapter-07-b.html'] },
  { num: 8, title: 'المحور 8: الزوايا الموجّهة', startPage: 209, endPage: 236, files: ['chapters/chapter-08-a.html', 'chapters/chapter-08-b.html'] },
  { num: 9, title: 'المحور 9: المقاطع المستوية — الأشعة في الفضاء', startPage: 237, endPage: 258, files: ['chapters/chapter-09-a.html', 'chapters/chapter-09-b.html'] },
  { num: 10, title: 'المحور 10: التعليم في الفضاء', startPage: 259, endPage: 278, files: ['chapters/chapter-10-a.html', 'chapters/chapter-10-b.html'] },
  { num: 11, title: 'المحور 11: الجداء السلمي', startPage: 279, endPage: 310, files: ['chapters/chapter-11-a.html', 'chapters/chapter-11-b.html'] },
  { num: 12, title: 'المحور 12: التحويلات النقطية في المستوي (التحاكي)', startPage: 311, endPage: 336, files: ['chapters/chapter-12-a.html', 'chapters/chapter-12-b.html'] },
  { num: 13, title: 'المحور 13: الإحصاء', startPage: 337, endPage: 366, files: ['chapters/chapter-13-a.html', 'chapters/chapter-13-b.html'] },
  { num: 14, title: 'المحور 14: الاحتمالات', startPage: 367, endPage: 387, files: ['chapters/chapter-14-a.html', 'chapters/chapter-14-b.html'] },
];

let resolvedBaseDir: string | null = null;
let cached2asCssBundle: { shadowCss: string; fontCss: string } | null = null;
const cachedChapterHtml = new Map<number, string>();
let cachedSearchIndex: Array<{ pageId: string; label: string; text: string; lower: string }> | null = null;

function resolveTextbook2asBaseDir(): string {
  if (resolvedBaseDir) return resolvedBaseDir;
  const candidates = [
    path.resolve(__dirname, '../public/2as-st'),
    path.resolve(process.cwd(), 'public/2as-st'),
    path.resolve(__dirname, '../dist/2as-st'),
    path.resolve(process.cwd(), 'dist/2as-st'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'chapters/front-matter.html'))) {
      resolvedBaseDir = dir;
      return dir;
    }
  }
  resolvedBaseDir = candidates[0];
  return resolvedBaseDir;
}

function read2asFile(relPath: string): string {
  const full = path.join(resolveTextbook2asBaseDir(), relPath);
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

function prerender2asHtml(html: string): string {
  const cleaned = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/\bsrc=(["'])assets\//gi, 'src=$1/2as-st/assets/')
    .replace(/\bhref=(["'])assets\//gi, 'href=$1/2as-st/assets/')
    .replace(
      /<span\b[^>]*\bclass="[^"]*\bmath-(inline|display)\b[^"]*"[^>]*>\s*(\$\$?[\s\S]*?\$\$?)\s*<\/span>/gi,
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
          return `<span class="math-${kind}" dir="ltr">${rendered}</span>`;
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
      if (SKIP_MATH_OPEN.test(tok) && !tok.endsWith('/>')) skipDepth++;
      else if (SKIP_MATH_CLOSE.test(tok) && skipDepth > 0) skipDepth--;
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

function getTextbook2asCssBundle(): { shadowCss: string; fontCss: string } {
  if (cached2asCssBundle) return cached2asCssBundle;
  const base4am = getTextbook4amCssBundle();
  const cssFiles = [
    'css/tokens.css',
    'css/typography.css',
    'css/layout.css',
    'css/components.css',
    'css/print.css',
  ];
  const ownParts = cssFiles
    .map((rel) => read2asFile(rel))
    .filter(Boolean)
    .map((css) =>
      css
        .replace(/:root\s*\{/g, ':host, .tb-root {')
        .replace(/\bhtml\s*\{/g, ':host {')
        .replace(/\bbody\s*\{/g, '.tb-root {')
        .replace(/\bbody\.(qa-compare|show-qed-layer|qed-embedded)\b/g, '.tb-root.$1')
    );

  if (ownParts.length === 0) {
    cached2asCssBundle = base4am;
    return cached2asCssBundle;
  }

  const katexEndIdx = base4am.shadowCss.indexOf('/* ==========================================================================\n   QED 4AM');
  const katexOnlyCss = katexEndIdx > 0 ? base4am.shadowCss.slice(0, katexEndIdx) : '';

  const hostBase = `
    :host {
      display: block;
      width: 100%;
      min-height: 100%;
      direction: rtl;
      font-family: var(--font-ar, 'IBM Plex Sans Arabic', 'Tahoma', sans-serif);
    }
    .tb-root {
      min-height: 100%;
      background: var(--desk-bg, #E5E3DC);
      color: var(--ink, #1B1B1A);
    }
    .book-stage { width: 100%; box-sizing: border-box; }
    .page-spread {
      content-visibility: auto;
      contain-intrinsic-size: 210mm 297mm;
      zoom: var(--tb-zoom, 1);
      margin-inline: auto;
    }
    @media print {
      .page-spread { content-visibility: visible !important; zoom: 1 !important; }
    }
    .katex { direction: ltr !important; unicode-bidi: isolate !important; }
    .katex-display { direction: ltr !important; unicode-bidi: isolate !important; }
    .math-inline, .math-display { direction: ltr; unicode-bidi: isolate; display: inline-block; }
    .math-display { display: block; text-align: center; margin: 6px 0; }
    .tb-root .qed-pill { cursor: pointer; }
  `;

  cached2asCssBundle = {
    shadowCss: [katexOnlyCss, hostBase, ...ownParts].join('\n\n'),
    fontCss: base4am.fontCss,
  };
  return cached2asCssBundle;
}

export function getTextbook2asChapterPayload(
  chapterNum: number,
  includeCss = false
): ServerTextbookChapterPayload | null {
  const meta = SERVER_TEXTBOOK_2AS_MANIFEST.find((c) => c.num === chapterNum);
  if (!meta) return null;

  let html = cachedChapterHtml.get(chapterNum);
  if (html === undefined) {
    const parts = meta.files.map((f) => read2asFile(f)).filter(Boolean);
    if (parts.length === 0) {
      html = `<section class="page-spread" id="page-p${String(meta.startPage).padStart(3, '0')}" data-label="${meta.title}">
        <article class="page-sheet" style="display:flex;align-items:center;justify-content:center;padding:32mm;text-align:center;">
          <div>
            <h2 style="color:var(--opener-red,#1E7A4C);margin-bottom:10px;">${meta.title}</h2>
            <p style="color:var(--ink-muted,#4C4B47);">الصفحات ${meta.startPage} – ${meta.endPage} · جاري استخراج ومراجعة هذا المحور وفق النسخة الرسمية.</p>
          </div>
        </article>
      </section>`;
    } else {
      html = prerender2asHtml(parts.join('\n'));
      cachedChapterHtml.set(chapterNum, html);
    }
  }

  const payload: ServerTextbookChapterPayload = {
    chapter: meta,
    html,
    preRenderedMath: true,
  };
  if (includeCss) {
    const css = getTextbook2asCssBundle();
    payload.shadowCss = css.shadowCss;
    payload.fontCss = css.fontCss;
  }
  return payload;
}

function build2asSearchIndex() {
  if (cachedSearchIndex) return cachedSearchIndex;
  const idx: Array<{ pageId: string; label: string; text: string; lower: string }> = [];
  for (const ch of SERVER_TEXTBOOK_2AS_MANIFEST) {
    for (const f of ch.files) {
      const raw = read2asFile(f);
      if (!raw) continue;
      const re = /<section\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/section>/gi;
      let m: RegExpExecArray | null;
      while ((m = re.exec(raw)) !== null) {
        const pageId = m[1];
        const block = m[0];
        const labelM = block.match(/data-label="([^"]+)"/i);
        const label = labelM ? labelM[1] : `${ch.title} (${pageId})`;
        const text = m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        if (text) idx.push({ pageId, label, text, lower: text.toLowerCase() });
      }
    }
  }
  cachedSearchIndex = idx;
  return idx;
}

export function searchTextbook2as(query: string, limit = 25): ServerTextbookSearchResult[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  const idx = build2asSearchIndex();
  const out: ServerTextbookSearchResult[] = [];
  for (const entry of idx) {
    const pos = entry.lower.indexOf(q);
    if (pos < 0) continue;
    const start = Math.max(0, pos - 40);
    const end = Math.min(entry.text.length, pos + q.length + 70);
    out.push({
      pageId: entry.pageId,
      label: entry.label,
      snippet: (start > 0 ? '…' : '') + entry.text.slice(start, end) + (end < entry.text.length ? '…' : ''),
    });
    if (out.length >= limit) break;
  }
  return out;
}

import { jsPDF } from 'jspdf';
import { toCanvas } from 'html-to-image';

const A4_WIDTH_MM = 210;
const A4_HEIGHT_MM = 297;
const MARGIN_X_MM = 12;
const MARGIN_Y_MM = 12;
const CONTENT_WIDTH_MM = A4_WIDTH_MM - MARGIN_X_MM * 2;
const CONTENT_HEIGHT_MM = A4_HEIGHT_MM - MARGIN_Y_MM * 2;

const VECTOR_PRINT_FONTS_URL =
  'https://fonts.googleapis.com/css2?family=Amiri:ital,wght@0,400;0,700;1,400&family=JetBrains+Mono:wght@600;700&family=Noto+Sans+Math&family=STIX+Two+Text:ital,wght@0,400;0,500;0,600;0,700;1,400;1,500&display=swap';

export function isEmbeddedIframe(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

function escapeHtmlText(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Collects all same-origin CSS rules relevant to `.qp-*`, `.mt-*`, `@page`, and `@media print`
 * so the exported self-contained vector print HTML renders identically at infinite DPI.
 */
function collectPrintStylesheets(): string {
  const chunks: string[] = [];

  // 1. Always grab the injected MathText stylesheet directly
  const mathStyle = document.getElementById('qed-math-css');
  if (mathStyle && mathStyle.textContent) {
    chunks.push(mathStyle.textContent);
  }

  // 2. Grab same-origin rules from document.styleSheets (Vite / Tailwind / paperDiagnostic.css)
  for (let i = 0; i < document.styleSheets.length; i++) {
    const sheet = document.styleSheets[i];
    if (sheet.ownerNode === mathStyle) continue;
    try {
      const rules = sheet.cssRules;
      if (!rules) continue;
      for (let j = 0; j < rules.length; j++) {
        const text = rules[j].cssText;
        if (
          text.includes('.qp-') ||
          text.includes('.mt-') ||
          text.includes('.katex') ||
          text.startsWith('@page') ||
          text.startsWith('@media print')
        ) {
          chunks.push(text);
        }
      }
    } catch {
      // Cross-origin stylesheet (Google Fonts) is loaded via <link> in the exported HTML
    }
  }

  return chunks.join('\n');
}

/**
 * Downloads a 100% self-contained, native-vector, monochrome A4 printable HTML document
 * with embedded Amiri + STIX Two Text + Noto Sans Math fonts and auto-triggered browser print.
 * Delivers infinite-DPI selectable Arabic Unicode PDFs with 0 colored pixels even when
 * the host preview iframe blocks `window.print()`.
 */
export function downloadVectorPrintHtml(
  stageEl: HTMLElement | null,
  fileName: string,
  title: string
): void {
  if (!stageEl) {
    throw new Error('تعذّر العثور على محتوى الورقة للطباعة.');
  }
  const sheets = Array.from(stageEl.querySelectorAll<HTMLElement>('.qp-sheet'));
  if (sheets.length === 0) {
    throw new Error('لا توجد ورقة مفتوحة للطباعة.');
  }

  const cssBundle = collectPrintStylesheets();
  const sheetsHtml = sheets.map((s) => s.outerHTML).join('\n');
  const safeTitle = escapeHtmlText(title || 'كراسة التشخيص الأكاديمية');

  const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link rel="stylesheet" href="${VECTOR_PRINT_FONTS_URL}" crossorigin="anonymous" />
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: #F2EFE9;
      color: #000000;
      font-family: 'Amiri', 'STIX Two Text', 'Noto Sans Math', Georgia, serif;
      direction: rtl;
    }
    .vec-toolbar {
      position: sticky;
      top: 0;
      z-index: 20;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 10px 24px;
      background: #FFFFFF;
      border-bottom: 1px solid #111111;
      font-family: system-ui, sans-serif;
      font-size: 13.5px;
    }
    .vec-btn {
      padding: 7px 18px;
      background: #000000;
      color: #FFFFFF;
      border: 1px solid #000000;
      font-size: 13.5px;
      font-weight: 600;
      cursor: pointer;
    }
    .vec-stage {
      max-width: 210mm;
      margin: 18px auto 40px;
      display: flex;
      flex-direction: column;
      gap: 24px;
    }
    ${cssBundle}
    @page {
      size: A4 portrait;
      margin: 12mm;
    }
    @media print {
      html, body { background: #FFFFFF !important; color: #000000 !important; }
      .vec-toolbar { display: none !important; }
      .vec-stage { max-width: none; margin: 0; gap: 0; }
      .qp-sheet { border: none !important; box-shadow: none !important; padding: 0 !important; }
    }
  </style>
</head>
<body>
  <div class="vec-toolbar no-print">
    <span><strong>${safeTitle}</strong> — نسخة طباعة متّجهة عالية الدقة (اختر «حفظ بتنسيق PDF» من نافذة الطباعة)</span>
    <button type="button" class="vec-btn" onclick="window.print()">طباعة / حفظ كـ PDF متّجه</button>
  </div>
  <main class="vec-stage">
    ${sheetsHtml}
  </main>
  <script>
    (function () {
      var trigger = function () {
        setTimeout(function () { window.print(); }, 250);
      };
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(trigger, trigger);
      } else {
        window.addEventListener('load', trigger);
      }
    })();
  </script>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName.endsWith('.html') ? fileName : `${fileName}.html`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

interface AvoidRange {
  top: number;
  bottom: number;
  priority: 'exercise' | 'sub';
}

/**
 * Measures logical blocks inside a sheet (whole exercises first, then sub-questions,
 * figures, tables, A6 cards) in canvas-pixel coordinates so A4 page breaks keep
 * whole exercises intact and never slice through text or SVGs.
 */
function measureAvoidRanges(sheetEl: HTMLElement, scaleY: number): AvoidRange[] {
  const sheetRect = sheetEl.getBoundingClientRect();
  const ranges: AvoidRange[] = [];

  const collect = (selector: string, priority: 'exercise' | 'sub') => {
    const nodes = sheetEl.querySelectorAll<HTMLElement>(selector);
    nodes.forEach((node) => {
      const r = node.getBoundingClientRect();
      if (r.height <= 4) return;
      const top = Math.max(0, (r.top - sheetRect.top) * scaleY);
      const bottom = Math.max(top, (r.bottom - sheetRect.top) * scaleY);
      ranges.push({ top, bottom, priority });
    });
  };

  collect('.qp-masthead, .qp-exercise, .qp-a6-card', 'exercise');
  collect(
    '.qp-sub-item, .qp-table, .qp-figure-wrap, .qp-geo-frame, .qp-proof-stages, .qp-proof-stage, .qp-euc-academic, .qp-final-line, .qp-edu-table tbody tr, .qv2-sec, .qv2-kpi-grid',
    'sub'
  );

  ranges.sort((a, b) => a.top - b.top || a.bottom - b.bottom);
  return ranges;
}

function chooseSafeBreakY(
  startY: number,
  idealEndY: number,
  totalHeight: number,
  maxPagePx: number,
  avoidRanges: AvoidRange[]
): number {
  if (idealEndY >= totalHeight) return totalHeight;

  let cutY = idealEndY;
  // Pass 1: Keep whole exercises intact whenever they fit on a single page
  const minExerciseCutY = startY + Math.floor(maxPagePx * 0.22);
  for (const range of avoidRanges) {
    if (range.priority !== 'exercise') continue;
    if (range.top < cutY && range.bottom > cutY) {
      const blockHeight = range.bottom - range.top;
      if (blockHeight <= maxPagePx * 0.94 && range.top >= minExerciseCutY) {
        cutY = Math.floor(range.top) - 6;
      }
    }
  }

  // Pass 2: If an individual exercise is taller than a page, snap cleanly above sub-items/tables/SVGs
  const minSubCutY = startY + Math.floor(maxPagePx * 0.30);
  for (const range of avoidRanges) {
    if (range.priority !== 'sub') continue;
    if (range.top < cutY && range.bottom > cutY) {
      const blockHeight = range.bottom - range.top;
      if (blockHeight <= maxPagePx * 0.90 && range.top >= minSubCutY) {
        cutY = Math.floor(range.top) - 6;
      }
    }
  }

  return Math.max(minExerciseCutY, Math.min(totalHeight, cutY));
}

/**
 * Enforces pure monochrome archival ink (#000000 on #FFFFFF) on every pixel of
 * the rendered canvas so exported PDFs have mathematically 0 colored pixels.
 */
function enforceMonochromeCanvas(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = img.data;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    let lum = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
    if (lum > 246) lum = 255;
    else if (lum < 85) lum = 0;
    data[i] = lum;
    data[i + 1] = lum;
    data[i + 2] = lum;
    data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}

async function renderSheetToCanvas(sheetEl: HTMLElement): Promise<HTMLCanvasElement> {
  const prevBorder = sheetEl.style.border;
  const prevShadow = sheetEl.style.boxShadow;
  const prevBg = sheetEl.style.background;
  const prevPadding = sheetEl.style.padding;

  // Strip screen-only frame & padding so jsPDF applies exact 12mm margins on EVERY page
  sheetEl.style.border = 'none';
  sheetEl.style.boxShadow = 'none';
  sheetEl.style.background = '#FFFFFF';
  sheetEl.style.padding = '0';

  const baseOptions = {
    pixelRatio: 3, // ~300+ DPI across 186mm A4 content width
    backgroundColor: '#FFFFFF',
    cacheBust: true,
    filter: (node: HTMLElement) => {
      if (!node || typeof node.classList === 'undefined') return true;
      return !node.classList.contains('no-print');
    },
  };

  try {
    let canvas: HTMLCanvasElement;
    try {
      canvas = await toCanvas(sheetEl, baseOptions);
    } catch {
      // Fallback if any cross-origin stylesheet cannot be read by the browser
      canvas = await toCanvas(sheetEl, { ...baseOptions, skipFonts: true });
    }
    enforceMonochromeCanvas(canvas);
    return canvas;
  } finally {
    sheetEl.style.border = prevBorder;
    sheetEl.style.boxShadow = prevShadow;
    sheetEl.style.background = prevBg;
    sheetEl.style.padding = prevPadding;
  }
}

/**
 * Exports one or more rendered A4 sheets (`.qp-sheet` or any target HTMLElement[])
 * into a 300-DPI, strictly monochrome (#000 on #FFF, 0 colored pixels), cleanly
 * paginated A4 PDF with exact 12mm margins on every page.
 */
export async function exportElementsToA4Pdf(
  elements: HTMLElement[],
  fileName: string
): Promise<void> {
  if (elements.length === 0) {
    throw new Error('لا توجد صفحات قابلة للتصدير حالياً.');
  }

  if (document.fonts && document.fonts.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // continue even if font readiness rejects
    }
  }

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  let isFirstPdfPage = true;
  let pageIndex = 0;

  for (const el of elements) {
    const rectBefore = el.getBoundingClientRect();
    if (rectBefore.width === 0 || rectBefore.height === 0) continue;

    // Measure avoid ranges while padding is 0 so coordinates align 1:1 with the rendered canvas
    const prevPad = el.style.padding;
    el.style.padding = '0';
    const rect = el.getBoundingClientRect();
    const fullCanvas = await renderSheetToCanvas(el);
    const scaleY = fullCanvas.height / Math.max(1, rect.height);
    el.style.padding = '0';
    const avoidRanges = measureAvoidRanges(el, scaleY);
    el.style.padding = prevPad;

    const mmPerPx = CONTENT_WIDTH_MM / fullCanvas.width;
    const maxPagePx = Math.floor(CONTENT_HEIGHT_MM / mmPerPx);

    let y = 0;
    while (y < fullCanvas.height - 2) {
      const idealEnd = Math.min(fullCanvas.height, y + maxPagePx);
      const nextY = chooseSafeBreakY(y, idealEnd, fullCanvas.height, maxPagePx, avoidRanges);
      const sliceH = Math.max(1, nextY - y);

      const pageCanvas = document.createElement('canvas');
      pageCanvas.width = fullCanvas.width;
      pageCanvas.height = sliceH;
      const ctx = pageCanvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
        ctx.drawImage(
          fullCanvas,
          0,
          y,
          fullCanvas.width,
          sliceH,
          0,
          0,
          fullCanvas.width,
          sliceH
        );
      }

      if (!isFirstPdfPage) {
        pdf.addPage('a4', 'portrait');
      }
      isFirstPdfPage = false;

      const sliceMm = sliceH * mmPerPx;
      const imgData = pageCanvas.toDataURL('image/png');
      pdf.addImage(
        imgData,
        'PNG',
        MARGIN_X_MM,
        MARGIN_Y_MM,
        CONTENT_WIDTH_MM,
        sliceMm,
        `qed-page-${pageIndex++}`,
        'FAST'
      );

      if (nextY <= y) break;
      y = nextY;
    }
  }

  const safeName = fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`;
  pdf.save(safeName);
}

/**
 * Exports all `.qp-sheet` pages inside the given container into a downloadable A4 PDF.
 */
export async function exportStageSheetsToPdf(
  stageEl: HTMLElement | null,
  fileName: string
): Promise<void> {
  if (!stageEl) {
    throw new Error('تعذّر العثور على محتوى الورقة.');
  }
  const sheets = Array.from(stageEl.querySelectorAll<HTMLElement>('.qp-sheet'));
  if (sheets.length === 0) {
    throw new Error('لا توجد ورقة مفتوحة للطباعة أو التصدير.');
  }
  await exportElementsToA4Pdf(sheets, fileName);
}

import { jsPDF } from 'jspdf';
import { toCanvas } from 'html-to-image';

const A4_WIDTH_MM = 210;
const A4_HEIGHT_MM = 297;
const MARGIN_X_MM = 12;
const MARGIN_Y_MM = 12;
const CONTENT_WIDTH_MM = A4_WIDTH_MM - MARGIN_X_MM * 2;
const CONTENT_HEIGHT_MM = A4_HEIGHT_MM - MARGIN_Y_MM * 2;

export function isEmbeddedIframe(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

interface AvoidRange {
  top: number;
  bottom: number;
}

/**
 * Measures logical blocks inside a sheet (exercises, sub-questions, figures,
 * A6 cards, table rows) in canvas-pixel coordinates so A4 page cuts snap
 * cleanly ABOVE an indivisible block instead of slicing through text or SVGs.
 */
function measureAvoidRanges(sheetEl: HTMLElement, scaleY: number): AvoidRange[] {
  const sheetRect = sheetEl.getBoundingClientRect();
  const selectors = [
    '.qp-masthead',
    '.qp-exercise',
    '.qp-sub-item',
    '.qp-figure-wrap',
    '.qp-geo-frame',
    '.qp-proof-stage',
    '.qp-euc-academic',
    '.qp-a6-card',
    '.qp-edu-table tbody tr',
    '.qv2-sec',
    '.qv2-kpi-grid',
  ].join(', ');

  const ranges: AvoidRange[] = [];
  const nodes = sheetEl.querySelectorAll<HTMLElement>(selectors);
  nodes.forEach((node) => {
    const r = node.getBoundingClientRect();
    if (r.height <= 4) return;
    const top = Math.max(0, (r.top - sheetRect.top) * scaleY);
    const bottom = Math.max(top, (r.bottom - sheetRect.top) * scaleY);
    ranges.push({ top, bottom });
  });

  // Sort smallest-first so if a whole exercise is taller than a page, we still snap on its sub-items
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
  // Minimum 32% of a page must be consumed so we never enter an infinite loop
  const minCutY = startY + Math.floor(maxPagePx * 0.32);

  for (const range of avoidRanges) {
    // Only consider blocks that straddle the proposed cut line
    if (range.top < cutY && range.bottom > cutY) {
      const blockHeight = range.bottom - range.top;
      // Only snap above blocks that actually fit on a single page
      if (blockHeight < maxPagePx * 0.88 && range.top >= minCutY) {
        cutY = Math.floor(range.top) - 4;
      }
    }
  }

  return Math.max(minCutY, Math.min(totalHeight, cutY));
}

async function renderSheetToCanvas(sheetEl: HTMLElement): Promise<HTMLCanvasElement> {
  const prevBorder = sheetEl.style.border;
  const prevShadow = sheetEl.style.boxShadow;
  const prevBg = sheetEl.style.background;

  // Strip screen-only frame border/shadow so PDF pages look like crisp typeset A4 paper
  sheetEl.style.border = 'none';
  sheetEl.style.boxShadow = 'none';
  sheetEl.style.background = '#FFFFFF';

  const baseOptions = {
    pixelRatio: 2,
    backgroundColor: '#FFFFFF',
    cacheBust: true,
    filter: (node: HTMLElement) => {
      if (!node || typeof node.classList === 'undefined') return true;
      return !node.classList.contains('no-print');
    },
  };

  try {
    try {
      return await toCanvas(sheetEl, baseOptions);
    } catch {
      // Fallback if any cross-origin stylesheet cannot be read by the browser
      return await toCanvas(sheetEl, { ...baseOptions, skipFonts: true });
    }
  } finally {
    sheetEl.style.border = prevBorder;
    sheetEl.style.boxShadow = prevShadow;
    sheetEl.style.background = prevBg;
  }
}

/**
 * Exports one or more rendered A4 sheets (`.qp-sheet` or any target HTMLElement[])
 * into a crisp multi-page A4 PDF and immediately triggers a browser download.
 * Works reliably inside sandboxed iframes where `window.print()` is blocked.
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

  for (const el of elements) {
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue;

    const fullCanvas = await renderSheetToCanvas(el);
    const scaleY = fullCanvas.height / rect.height;
    const avoidRanges = measureAvoidRanges(el, scaleY);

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
      const imgData = pageCanvas.toDataURL('image/jpeg', 0.96);
      pdf.addImage(imgData, 'JPEG', MARGIN_X_MM, MARGIN_Y_MM, CONTENT_WIDTH_MM, sliceMm, undefined, 'FAST');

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

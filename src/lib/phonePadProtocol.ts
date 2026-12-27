/**
 * Shared real-time protocol, validation, idempotent state reducer, and canvas
 * renderer for QED "Phone as a Writing Pad (QR Connection)".
 */

export type PadPaperStyle = 'ruled' | 'grid' | 'blank';
export type PadTool = 'pen' | 'eraser';

export const PAD_INK_COLORS = [
  '#14201A', // Ink (primary)
  '#164E9F', // Math Blue
  '#1F6F80', // QED Teal
  '#C8372D', // QED Red
] as const;

export type PadInkColor = (typeof PAD_INK_COLORS)[number];

export interface PadPoint {
  /** Normalized horizontal position in [0, 1]. */
  x: number;
  /** Normalized vertical position in [0, 1]. */
  y: number;
  /** Optional pressure [0.1, 1.5]. */
  p?: number;
}

export interface PadStroke {
  id: string;
  tool: PadTool;
  color: PadInkColor;
  /** Logical stroke width (1.5 .. 16, relative to 1000px base width). */
  width: number;
  points: PadPoint[];
}

export interface PadRoomSnapshot {
  roomId: string;
  seq: number;
  questionLabel?: string;
  paperStyle: PadPaperStyle;
  /** Phone canvas width / height ratio (clamped to [0.55, 2.0]) so desktop mirror never distorts handwriting. */
  aspectRatio: number;
  strokes: PadStroke[];
  phoneConnected: boolean;
  desktopConnected: boolean;
  updatedAt: number;
  expiresAt: number;
}

export type PadClientEvent =
  | {
      type: 'stroke:upsert';
      stroke: PadStroke;
    }
  | {
      type: 'stroke:append_points';
      strokeId: string;
      tool: PadTool;
      color: PadInkColor;
      width: number;
      points: PadPoint[];
    }
  | {
      type: 'stroke:delete';
      strokeId: string;
    }
  | {
      type: 'pad:clear';
    }
  | {
      type: 'pad:paper';
      paperStyle: PadPaperStyle;
    }
  | {
      type: 'pad:aspect';
      aspectRatio: number;
    };

export type PadServerMessage =
  | {
      type: 'init';
      state: PadRoomSnapshot;
    }
  | {
      type: 'event';
      seq: number;
      event: PadClientEvent;
      updatedAt: number;
    }
  | {
      type: 'presence';
      phoneConnected: boolean;
      desktopConnected: boolean;
    }
  | {
      type: 'error';
      error: string;
    };

export const PAD_MAX_STROKES = 400;
export const PAD_MAX_POINTS_PER_STROKE = 1200;
export const PAD_MAX_POINTS_PER_BATCH = 240;

const VALID_INK_SET: ReadonlySet<string> = new Set(PAD_INK_COLORS);
const VALID_PAPER_SET: ReadonlySet<string> = new Set(['ruled', 'grid', 'blank']);
const STROKE_ID_RE = /^[A-Za-z0-9_-]{4,48}$/;
const ROOM_ID_RE = /^[A-Za-z0-9_-]{16,40}$/;
const SECRET_RE = /^[A-Za-z0-9_-]{16,64}$/;

export function isValidPadRoomId(id: string): boolean {
  return typeof id === 'string' && ROOM_ID_RE.test(id.trim());
}

export function isValidPadSecret(secret: string): boolean {
  return typeof secret === 'string' && SECRET_RE.test(secret.trim());
}

export function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(1, Math.round(n * 10000) / 10000));
}

export function clampAspectRatio(n: number): number {
  if (!Number.isFinite(n)) return 0.75;
  return Math.max(0.55, Math.min(2.0, Math.round(n * 1000) / 1000));
}

export function sanitizePoints(raw: unknown, maxCount: number): PadPoint[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > maxCount) return null;
  const out: PadPoint[] = [];
  for (const pt of raw) {
    if (!pt || typeof pt !== 'object') return null;
    const rec = pt as Record<string, unknown>;
    if (typeof rec.x !== 'number' || typeof rec.y !== 'number') return null;
    if (!Number.isFinite(rec.x) || !Number.isFinite(rec.y)) return null;
    const clean: PadPoint = { x: clamp01(rec.x), y: clamp01(rec.y) };
    if (typeof rec.p === 'number' && Number.isFinite(rec.p)) {
      clean.p = Math.max(0.1, Math.min(1.5, Math.round(rec.p * 100) / 100));
    }
    out.push(clean);
  }
  return out;
}

export function validateAndNormalizePadEvent(raw: unknown): PadClientEvent | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const type = obj.type;

  if (type === 'pad:clear') {
    return { type: 'pad:clear' };
  }

  if (type === 'pad:paper') {
    if (typeof obj.paperStyle !== 'string' || !VALID_PAPER_SET.has(obj.paperStyle)) return null;
    return { type: 'pad:paper', paperStyle: obj.paperStyle as PadPaperStyle };
  }

  if (type === 'pad:aspect') {
    if (typeof obj.aspectRatio !== 'number' || !Number.isFinite(obj.aspectRatio)) return null;
    return { type: 'pad:aspect', aspectRatio: clampAspectRatio(obj.aspectRatio) };
  }

  if (type === 'stroke:delete') {
    if (typeof obj.strokeId !== 'string' || !STROKE_ID_RE.test(obj.strokeId)) return null;
    return { type: 'stroke:delete', strokeId: obj.strokeId };
  }

  if (type === 'stroke:upsert') {
    const s = obj.stroke as Record<string, unknown> | undefined;
    if (!s || typeof s !== 'object') return null;
    if (typeof s.id !== 'string' || !STROKE_ID_RE.test(s.id)) return null;
    const tool: PadTool = s.tool === 'eraser' ? 'eraser' : 'pen';
    const color: PadInkColor =
      typeof s.color === 'string' && VALID_INK_SET.has(s.color)
        ? (s.color as PadInkColor)
        : '#14201A';
    const width =
      typeof s.width === 'number' && Number.isFinite(s.width)
        ? Math.max(1.5, Math.min(24, Math.round(s.width * 10) / 10))
        : 3;
    const points = sanitizePoints(s.points, PAD_MAX_POINTS_PER_STROKE);
    if (!points) return null;
    return {
      type: 'stroke:upsert',
      stroke: { id: s.id, tool, color, width, points },
    };
  }

  if (type === 'stroke:append_points') {
    if (typeof obj.strokeId !== 'string' || !STROKE_ID_RE.test(obj.strokeId)) return null;
    const tool: PadTool = obj.tool === 'eraser' ? 'eraser' : 'pen';
    const color: PadInkColor =
      typeof obj.color === 'string' && VALID_INK_SET.has(obj.color)
        ? (obj.color as PadInkColor)
        : '#14201A';
    const width =
      typeof obj.width === 'number' && Number.isFinite(obj.width)
        ? Math.max(1.5, Math.min(24, Math.round(obj.width * 10) / 10))
        : 3;
    const points = sanitizePoints(obj.points, PAD_MAX_POINTS_PER_BATCH);
    if (!points) return null;
    return {
      type: 'stroke:append_points',
      strokeId: obj.strokeId,
      tool,
      color,
      width,
      points,
    };
  }

  return null;
}

/**
 * Pure, idempotent reducer applying a single PadClientEvent to a room snapshot.
 * Duplicate stroke IDs or duplicate delete/clear events never corrupt state.
 */
export function applyPadEventToSnapshot(
  snapshot: PadRoomSnapshot,
  event: PadClientEvent,
  seq?: number,
  nowMs = Date.now()
): PadRoomSnapshot {
  const nextSeq = seq !== undefined ? Math.max(snapshot.seq, seq) : snapshot.seq + 1;

  if (event.type === 'pad:clear') {
    return {
      ...snapshot,
      seq: nextSeq,
      strokes: [],
      updatedAt: nowMs,
    };
  }

  if (event.type === 'pad:paper') {
    return {
      ...snapshot,
      seq: nextSeq,
      paperStyle: event.paperStyle,
      updatedAt: nowMs,
    };
  }

  if (event.type === 'pad:aspect') {
    return {
      ...snapshot,
      seq: nextSeq,
      aspectRatio: clampAspectRatio(event.aspectRatio),
      updatedAt: nowMs,
    };
  }

  if (event.type === 'stroke:delete') {
    const filtered = snapshot.strokes.filter((s) => s.id !== event.strokeId);
    return {
      ...snapshot,
      seq: nextSeq,
      strokes: filtered,
      updatedAt: nowMs,
    };
  }

  if (event.type === 'stroke:upsert') {
    const idx = snapshot.strokes.findIndex((s) => s.id === event.stroke.id);
    if (idx >= 0) {
      const nextStrokes = snapshot.strokes.slice();
      nextStrokes[idx] = event.stroke;
      return { ...snapshot, seq: nextSeq, strokes: nextStrokes, updatedAt: nowMs };
    }
    const nextStrokes =
      snapshot.strokes.length >= PAD_MAX_STROKES
        ? [...snapshot.strokes.slice(1), event.stroke]
        : [...snapshot.strokes, event.stroke];
    return { ...snapshot, seq: nextSeq, strokes: nextStrokes, updatedAt: nowMs };
  }

  // stroke:append_points
  const idx = snapshot.strokes.findIndex((s) => s.id === event.strokeId);
  if (idx >= 0) {
    const existing = snapshot.strokes[idx];
    const mergedPoints = existing.points.concat(event.points).slice(0, PAD_MAX_POINTS_PER_STROKE);
    const nextStrokes = snapshot.strokes.slice();
    nextStrokes[idx] = { ...existing, points: mergedPoints };
    return { ...snapshot, seq: nextSeq, strokes: nextStrokes, updatedAt: nowMs };
  }

  const created: PadStroke = {
    id: event.strokeId,
    tool: event.tool,
    color: event.color,
    width: event.width,
    points: event.points.slice(0, PAD_MAX_POINTS_PER_STROKE),
  };
  const nextStrokes =
    snapshot.strokes.length >= PAD_MAX_STROKES
      ? [...snapshot.strokes.slice(1), created]
      : [...snapshot.strokes, created];
  return { ...snapshot, seq: nextSeq, strokes: nextStrokes, updatedAt: nowMs };
}

export function generatePadStrokeId(): string {
  const bytes = new Uint8Array(6);
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `stk_${hex}`;
}

/**
 * Renders paper background (ruled / math grid / blank) and quadratic-smoothed
 * ink strokes onto any HTML5 2D canvas. Shared by phone pad, desktop mirror,
 * and PNG snapshot export so handwriting looks identical everywhere.
 */
export function renderPadStrokesToCanvas(
  canvas: HTMLCanvasElement,
  strokes: readonly PadStroke[],
  paperStyle: PadPaperStyle,
  opts?: { widthPx?: number; heightPx?: number; dpr?: number }
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const dpr = opts?.dpr ?? (typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1);
  const cssW = opts?.widthPx ?? canvas.clientWidth;
  const cssH = opts?.heightPx ?? canvas.clientHeight;
  if (cssW <= 0 || cssH <= 0) return;

  const targetW = Math.round(cssW * dpr);
  const targetH = Math.round(cssH * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  ctx.save();
  ctx.scale(dpr, dpr);

  // Warm paper background matching design/DESIGN.md
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, cssW, cssH);

  // Paper guide lines
  if (paperStyle === 'ruled') {
    const step = Math.max(24, Math.round(cssH / 12));
    ctx.strokeStyle = '#EAE6DD';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let y = step; y < cssH; y += step) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(cssW, y + 0.5);
    }
    ctx.stroke();
    // Subtle right margin line for Arabic RTL notebook feel
    const marginX = cssW - Math.max(24, Math.round(cssW * 0.08));
    ctx.strokeStyle = 'rgba(200, 55, 45, 0.18)';
    ctx.beginPath();
    ctx.moveTo(marginX + 0.5, 0);
    ctx.lineTo(marginX + 0.5, cssH);
    ctx.stroke();
  } else if (paperStyle === 'grid') {
    const step = Math.max(20, Math.round(Math.min(cssW, cssH) / 14));
    ctx.strokeStyle = '#EBE8E0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = step; x < cssW; x += step) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, cssH);
    }
    for (let y = step; y < cssH; y += step) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(cssW, y + 0.5);
    }
    ctx.stroke();
  }

  // Draw strokes (eraser paints cleanly with paper white so background lines stay clean or erased)
  const scaleFactor = Math.max(0.55, Math.min(cssW, cssH) / 480);

  for (const stroke of strokes) {
    if (!stroke.points.length) continue;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = stroke.tool === 'eraser' ? '#FFFFFF' : stroke.color;
    ctx.fillStyle = stroke.tool === 'eraser' ? '#FFFFFF' : stroke.color;
    const lw = stroke.width * scaleFactor;
    ctx.lineWidth = lw;

    if (stroke.points.length === 1) {
      const p0 = stroke.points[0];
      ctx.beginPath();
      ctx.arc(p0.x * cssW, p0.y * cssH, lw / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      continue;
    }

    ctx.beginPath();
    const first = stroke.points[0];
    ctx.moveTo(first.x * cssW, first.y * cssH);

    for (let i = 1; i < stroke.points.length - 1; i++) {
      const curr = stroke.points[i];
      const next = stroke.points[i + 1];
      const cx = curr.x * cssW;
      const cy = curr.y * cssH;
      const mx = ((curr.x + next.x) / 2) * cssW;
      const my = ((curr.y + next.y) / 2) * cssH;
      ctx.quadraticCurveTo(cx, cy, mx, my);
    }

    const last = stroke.points[stroke.points.length - 1];
    ctx.lineTo(last.x * cssW, last.y * cssH);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Exports the current phone writing pad state as a compact PNG data URL
 * suitable for saving alongside the student's answer and showing in review.
 */
export function exportPadToPngDataUrl(
  strokes: readonly PadStroke[],
  paperStyle: PadPaperStyle,
  aspectRatio: number
): string {
  if (typeof document === 'undefined' || strokes.length === 0) return '';
  const safeAspect = clampAspectRatio(aspectRatio);
  const widthPx = safeAspect >= 1 ? 840 : Math.round(640 * safeAspect);
  const heightPx = Math.round(widthPx / safeAspect);
  const offscreen = document.createElement('canvas');
  renderPadStrokesToCanvas(offscreen, strokes, paperStyle, {
    widthPx,
    heightPx,
    dpr: 1,
  });
  return offscreen.toDataURL('image/png');
}

export interface SavedPhonePadDrawing {
  roomId: string;
  paperStyle: PadPaperStyle;
  aspectRatio: number;
  strokes: PadStroke[];
  pngDataUrl: string;
  savedAt: string;
}

export function isValidPngDataUrl(url: unknown): url is string {
  return (
    typeof url === 'string' &&
    url.length > 32 &&
    url.length <= 600_000 &&
    /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(url)
  );
}

import type { Choice, Item } from './types.js';

function hashString(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministically shuffles QCM choices per (sessionId, item.id).
 * Varies the correct choice position across sessions while keeping choice order
 * identical if a student reloads mid-session on the same item.
 */
export function shuffleChoicesForSession(sessionId: string, item: Pick<Item, 'id' | 'choices'>): Choice[] {
  const choices = item.choices ? [...item.choices] : [];
  if (choices.length <= 1) return choices;

  const rng = mulberry32(hashString(`${sessionId}::${item.id}`));
  for (let i = choices.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [choices[i], choices[j]] = [choices[j], choices[i]];
  }
  return choices;
}

/**
 * Normalizes a short numeric student entry for exact equivalence checks
 * (converts Arabic-Indic digits and Arabic decimal comma to standard notation).
 */
export function normalizeNumericAnswer(raw: string): string {
  return raw
    .trim()
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[٫,]/g, '.')
    .replace(/−/g, '-')
    .replace(/\s+/g, '');
}

export function isNumericAnswerCorrect(studentRaw: string, expectedRaw: string): boolean {
  const a = normalizeNumericAnswer(studentRaw);
  const b = normalizeNumericAnswer(expectedRaw);
  if (!a || !b) return false;
  if (a === b) return true;
  const na = Number(a);
  const nb = Number(b);
  if (Number.isFinite(na) && Number.isFinite(nb)) {
    return Math.abs(na - nb) < 1e-9;
  }
  return false;
}

export const ADAPTIVE_4AM_FLAG_KEY = 'adaptive4am';

export interface Adaptive4amFlagOptions {
  override?: boolean;
  search?: string;
  storage?: Pick<Storage, 'getItem'> | null;
  envValue?: string | boolean;
}

function parseBoolFlag(raw: unknown): boolean | null {
  if (typeof raw === 'boolean') return raw;
  if (typeof raw !== 'string') return null;
  const v = raw.trim().toLowerCase();
  if (v === '1' || v === 'true' || v === 'on' || v === 'yes') return true;
  if (v === '0' || v === 'false' || v === 'off' || v === 'no') return false;
  return null;
}

/**
 * Feature gate for the new 4AM adaptive diagnostic & remediation flow.
 * Off (`false`) by default until explicitly enabled.
 */
export function isAdaptive4amEnabled(opts?: Adaptive4amFlagOptions): boolean {
  if (typeof opts?.override === 'boolean') {
    return opts.override;
  }

  // 1. Explicit env override passed in tests/server
  const explicitEnv = parseBoolFlag(opts?.envValue);
  if (explicitEnv !== null) {
    return explicitEnv;
  }

  // 2. URL query parameter (?adaptive4am=1 or ?adaptive4am=0)
  const searchStr =
    typeof opts?.search === 'string'
      ? opts.search
      : typeof window !== 'undefined' && window.location
        ? window.location.search
        : '';
  if (searchStr) {
    const params = new URLSearchParams(searchStr);
    const q = parseBoolFlag(params.get(ADAPTIVE_4AM_FLAG_KEY));
    if (q !== null) return q;
  }

  // 3. Browser localStorage opt-in
  try {
    const store =
      opts?.storage !== undefined
        ? opts.storage
        : typeof window !== 'undefined'
          ? window.localStorage
          : null;
    const stored = store?.getItem(ADAPTIVE_4AM_FLAG_KEY);
    const parsed = parseBoolFlag(stored);
    if (parsed !== null) return parsed;
  } catch {
    // Ignore storage access failures in restricted iframes
  }

  // 4. Vite client env or Node process env
  try {
    const viteVal = (import.meta as unknown as { env?: Record<string, unknown> })?.env
      ?.VITE_ADAPTIVE_4AM;
    const parsedVite = parseBoolFlag(viteVal);
    if (parsedVite !== null) return parsedVite;
  } catch {
    // Ignore when import.meta.env is unavailable
  }

  try {
    const nodeVal =
      typeof process !== 'undefined' && process.env ? process.env.ADAPTIVE_4AM : undefined;
    const parsedNode = parseBoolFlag(nodeVal);
    if (parsedNode !== null) return parsedNode;
  } catch {
    // Ignore in browser runtimes without process
  }

  return false;
}

export function setAdaptive4amLocalFlag(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (enabled) {
      window.localStorage.setItem(ADAPTIVE_4AM_FLAG_KEY, '1');
    } else {
      window.localStorage.removeItem(ADAPTIVE_4AM_FLAG_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

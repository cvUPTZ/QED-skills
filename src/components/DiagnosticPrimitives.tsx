import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calculator,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  Eye,
  FileText,
  Lock,
  Maximize2,
  NotebookPen,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { MathExpr, MathText, SolutionStepLines } from './MathText';
import { detectGeoContext, GeoGraphFigure, hasRenderableGeoVisual } from './GeoGraphFigure';
import {
  AnswerPrimitiveKind,
  ContextualSymbolKey,
  GridTablePreset,
  MathSlotVariant,
  OperationItemSpec,
  ProofCardConfig,
  SelectOrderConfig,
} from '../lib/subQuestionClassifier';

/* =========================================================================
   1. SILENT DRAFT PANEL (المسوّدة الصامتة)
   - 3 tabs: خطوات الحل | مسوّدة حرّة | دفتري / صورة الورقة
   - Cycle defaults: collapsed on Primary/Middle, open on High School
   - Never reveals the solution prematurely!
   ========================================================================= */

export interface SilentDraftState {
  stepsText: string;
  scratchText: string;
  paperDone: boolean;
  paperImageDataUrl: string | null;
  paperFileName: string | null;
}

export const EMPTY_SILENT_DRAFT: SilentDraftState = {
  stepsText: '',
  scratchText: '',
  paperDone: false,
  paperImageDataUrl: null,
  paperFileName: null,
};

interface SilentDraftPanelProps {
  track: string;
  draft: SilentDraftState;
  onChange: (next: SilentDraftState) => void;
  onInputFocus?: () => void;
  defaultOpenOverride?: boolean;
  titleAr?: string;
}

type DraftTabId = 'steps' | 'scratch' | 'paper';

export const SilentDraftPanel: React.FC<SilentDraftPanelProps> = ({
  track,
  draft,
  onChange,
  onInputFocus,
  defaultOpenOverride,
  titleAr,
}) => {
  const isHigh = /^[1-3]AS/i.test(track);
  const initialOpen = defaultOpenOverride !== undefined ? defaultOpenOverride : isHigh;
  const [open, setOpen] = useState<boolean>(initialOpen);
  const [tab, setTab] = useState<DraftTabId>('steps');
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setOpen(defaultOpenOverride !== undefined ? defaultOpenOverride : /^[1-3]AS/i.test(track));
  }, [track, defaultOpenOverride]);

  const hasContent = Boolean(
    draft.stepsText.trim() || draft.scratchText.trim() || draft.paperDone || draft.paperImageDataUrl
  );

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const url = typeof reader.result === 'string' ? reader.result : null;
      if (url) {
        onChange({
          ...draft,
          paperDone: true,
          paperImageDataUrl: url,
          paperFileName: file.name,
        });
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <section className="qv2-draft" aria-label={titleAr || 'مسوّدة الحل أو دفتري'}>
      <button
        type="button"
        className="qv2-draft-head"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <div className="qv2-draft-title">
          <NotebookPen size={15} className="qv2-accent-ic" />
          <span>{titleAr || 'مسوّدة الحل أو دفتري الورقي'}</span>
          {hasContent && <span className="qv2-dot-filled" aria-label="تحتوي على ملاحظات" />}
        </div>
        <span className="qv2-draft-toggle">
          {open ? 'إخفاء' : 'إظهار'}
          {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </span>
      </button>

      {open && (
        <div className="qv2-draft-body">
          <div className="qv2-seg-tabs qv2-draft-tabs-3" role="tablist" aria-label="أوضاع المسوّدة">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'steps'}
              className={`qv2-seg-tab ${tab === 'steps' ? 'active' : ''}`}
              onClick={() => setTab('steps')}
            >
              <FileText size={14} />
              خطوات الحل
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'scratch'}
              className={`qv2-seg-tab ${tab === 'scratch' ? 'active' : ''}`}
              onClick={() => setTab('scratch')}
            >
              مسوّدة حرّة
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'paper'}
              className={`qv2-seg-tab ${tab === 'paper' ? 'active' : ''}`}
              onClick={() => setTab('paper')}
            >
              <Camera size={14} />
              صورة الورقة
            </button>
          </div>

          {tab === 'steps' && (
            <textarea
              className="qv2-textarea"
              rows={3}
              value={draft.stepsText}
              onFocus={onInputFocus}
              onChange={(e) => onChange({ ...draft, stepsText: e.target.value })}
              placeholder="اكتب خطوات البرهان أو الحساب المنظّم هنا (اختياري — تُحفظ مع إجابتك)…"
            />
          )}

          {tab === 'scratch' && (
            <textarea
              className="qv2-textarea qv2-scratch"
              rows={3}
              value={draft.scratchText}
              onFocus={onInputFocus}
              onChange={(e) => onChange({ ...draft, scratchText: e.target.value })}
              placeholder="مساحة مسوّدة حرّة للتجريب والمحاولات قبل كتابة الإجابة النهائية…"
            />
          )}

          {tab === 'paper' && (
            <div className="qv2-paper-box">
              <label className="qv2-check-row">
                <input
                  type="checkbox"
                  checked={draft.paperDone}
                  onChange={(e) => onChange({ ...draft, paperDone: e.target.checked })}
                />
                <span>أنجزت خطوات الحل على دفتري الورقي (سأقارنها عند تأكيد الإجابة)</span>
              </label>

              <div className="qv2-paper-actions">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  style={{ display: 'none' }}
                  onChange={handlePhotoUpload}
                />
                <button
                  type="button"
                  className="qv2-btn-outline sm"
                  onClick={() => fileRef.current?.click()}
                >
                  <Camera size={14} />
                  {draft.paperImageDataUrl ? 'تغيير صورة الدفتر' : 'إرفاق صورة من دفتري'}
                </button>
                {draft.paperImageDataUrl && (
                  <button
                    type="button"
                    className="qv2-btn-ghost sm danger"
                    onClick={() =>
                      onChange({ ...draft, paperImageDataUrl: null, paperFileName: null })
                    }
                  >
                    <Trash2 size={14} />
                    حذف الصورة
                  </button>
                )}
              </div>

              {draft.paperImageDataUrl && (
                <div className="qv2-paper-preview">
                  <img
                    src={draft.paperImageDataUrl}
                    alt={draft.paperFileName || 'صورة ورقة الدفتر'}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
};

/* =========================================================================
   2. MATH SLOT INPUT (Primitive 1)
   - Supports: euclidean, fraction, interval (with live SVG number-line),
     time (h:min:s), unit_numeric, symbolic
   - Single compact contextual symbol row (5–8 keys) + collapsed numpad toggle
   ========================================================================= */

interface MathSlotInputProps {
  variant: MathSlotVariant;
  value: string;
  onChange: (next: string) => void;
  contextualSymbols: ContextualSymbolKey[];
  suggestedUnits: string[];
  euclideanHint?: { dividend: string; divisor: string } | null;
  hasWordQuestion?: boolean;
  wordQuestionHintAr?: string;
  onInputFocus?: () => void;
  onSubmit?: () => void;
}

interface ParsedEuclidean {
  q: string;
  r: string;
  eq: string;
  note: string;
}

function parseEuclideanString(raw: string): ParsedEuclidean {
  const res: ParsedEuclidean = { q: '', r: '', eq: '', note: '' };
  if (!raw) return res;
  const qm = raw.match(/الحاصل\s*:\s*([^|;\n]+)/);
  const rm = raw.match(/الباقي\s*:\s*([^|;\n]+)/);
  const eqm = raw.match(/المساواة\s*:\s*([^|;\n]+)/);
  const nm = raw.match(/التعليل\s*:\s*([^|\n]+)/);
  if (qm) res.q = qm[1].trim();
  if (rm) res.r = rm[1].trim();
  if (eqm) res.eq = eqm[1].trim();
  if (nm) res.note = nm[1].trim();
  if (!qm && !rm && !eqm && !nm && raw.trim()) {
    res.eq = raw.trim();
  }
  return res;
}

function serializeEuclidean(p: ParsedEuclidean): string {
  const parts: string[] = [];
  if (p.q.trim()) parts.push(`الحاصل: ${p.q.trim()}`);
  if (p.r.trim()) parts.push(`الباقي: ${p.r.trim()}`);
  if (p.eq.trim()) parts.push(`المساواة: ${p.eq.trim()}`);
  if (p.note.trim()) parts.push(`التعليل: ${p.note.trim()}`);
  return parts.join(' | ');
}

function parseIntervalPreview(raw: string): {
  leftClosed: boolean;
  rightClosed: boolean;
  leftVal: string;
  rightVal: string;
  valid: boolean;
} {
  const m = raw
    .trim()
    .match(/^([[\]])\s*([^;]+)\s*;\s*([^[\]]+)\s*([[\]])$/);
  if (!m) return { leftClosed: true, rightClosed: true, leftVal: '', rightVal: '', valid: false };
  return {
    leftClosed: m[1] === '[',
    rightClosed: m[4] === ']',
    leftVal: m[2].trim(),
    rightVal: m[3].trim(),
    valid: true,
  };
}

const COMPACT_NUMPAD = ['7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '−', '0', ',', '=', '+'];

export const MathSlotInput: React.FC<MathSlotInputProps> = ({
  variant,
  value,
  onChange,
  contextualSymbols,
  suggestedUnits,
  euclideanHint,
  hasWordQuestion,
  wordQuestionHintAr,
  onInputFocus,
  onSubmit,
}) => {
  const [showNumpad, setShowNumpad] = useState(false);
  const activeInputRef = useRef<HTMLInputElement | null>(null);
  const [activeEuclideanField, setActiveEuclideanField] = useState<'q' | 'r' | 'eq' | 'note'>('q');

  // Parse structured variants cleanly from `value`
  const euc = useMemo(
    () => (variant === 'euclidean' ? parseEuclideanString(value) : { q: '', r: '', eq: '', note: '' }),
    [variant, value]
  );

  const fracParts = useMemo(() => {
    if (variant !== 'fraction') return { num: '', den: '' };
    const idx = value.indexOf('/');
    if (idx === -1) return { num: value, den: '' };
    return { num: value.slice(0, idx).trim(), den: value.slice(idx + 1).trim() };
  }, [variant, value]);

  const timeParts = useMemo(() => {
    if (variant !== 'time') return { h: '', m: '', s: '' };
    const hm = value.match(/(\d+)\s*h/);
    const mm = value.match(/(\d+)\s*min/);
    const sm = value.match(/(\d+)\s*s\b/);
    return { h: hm?.[1] ?? '', m: mm?.[1] ?? '', s: sm?.[1] ?? '' };
  }, [variant, value]);

  const intervalPreview = useMemo(
    () => (variant === 'interval' ? parseIntervalPreview(value) : null),
    [variant, value]
  );

  const insertToken = (token: string, back = 0) => {
    if (variant === 'euclidean') {
      const next = { ...euc };
      const cur = next[activeEuclideanField] || '';
      next[activeEuclideanField] = cur + token;
      onChange(serializeEuclidean(next));
      return;
    }
    if (variant === 'fraction') {
      const el = activeInputRef.current;
      if (el && el.dataset.slot === 'den') {
        const nextDen = fracParts.den + token;
        onChange(`${fracParts.num}/${nextDen}`);
      } else {
        const nextNum = fracParts.num + token;
        onChange(fracParts.den ? `${nextNum}/${fracParts.den}` : nextNum);
      }
      return;
    }
    const el = activeInputRef.current;
    if (el) {
      const start = el.selectionStart ?? value.length;
      const end = el.selectionEnd ?? value.length;
      const next = value.slice(0, start) + token + value.slice(end);
      onChange(next);
      requestAnimationFrame(() => {
        el.focus();
        const pos = start + token.length - back;
        el.setSelectionRange(pos, pos);
      });
    } else {
      onChange(value + token);
    }
  };

  const applyUnit = (unit: string) => {
    const cleaned = value.trim();
    if (!cleaned) {
      onChange(` ${unit}`);
      return;
    }
    // Avoid duplicating the same trailing unit
    const escaped = unit.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`\\s*${escaped}$`).test(cleaned)) return;
    onChange(`${cleaned} ${unit}`);
  };

  const updateEuc = (patch: Partial<ParsedEuclidean>) => {
    const next = { ...euc, ...patch };
    // Auto-compose Euclidean equality hint when both q and r are typed and eq is empty
    if (euclideanHint && (patch.q !== undefined || patch.r !== undefined) && !euc.eq.trim()) {
      const qVal = (patch.q ?? euc.q).trim();
      const rVal = (patch.r ?? euc.r).trim();
      if (qVal && rVal) {
        next.eq = `${euclideanHint.dividend} = ${euclideanHint.divisor} × ${qVal} + ${rVal}`;
      }
    }
    onChange(serializeEuclidean(next));
  };

  const updateTime = (patch: Partial<{ h: string; m: string; s: string }>) => {
    const next = { ...timeParts, ...patch };
    const out: string[] = [];
    if (next.h.trim()) out.push(`${next.h.trim()} h`);
    if (next.m.trim()) out.push(`${next.m.trim()} min`);
    if (next.s.trim()) out.push(`${next.s.trim()} s`);
    onChange(out.join(' '));
  };

  return (
    <div className="qv2-slot-wrap">
      {/* VARIANT A: EUCLIDEAN DIVISION SLOTS (Zero Answer Leakage) */}
      {variant === 'euclidean' && (
        <div className="qv2-euc-grid">
          <div className="qv2-euc-pair">
            <label className="qv2-field-group">
              <span className="qv2-field-label">الحاصل</span>
              <input
                type="text"
                inputMode="decimal"
                dir="ltr"
                className="qv2-math-input"
                placeholder="…"
                value={euc.q}
                onFocus={(e) => {
                  activeInputRef.current = e.currentTarget;
                  setActiveEuclideanField('q');
                  onInputFocus?.();
                }}
                onChange={(e) => updateEuc({ q: e.target.value })}
              />
            </label>
            <label className="qv2-field-group">
              <span className="qv2-field-label">الباقي</span>
              <input
                type="text"
                inputMode="decimal"
                dir="ltr"
                className="qv2-math-input"
                placeholder="…"
                value={euc.r}
                onFocus={(e) => {
                  activeInputRef.current = e.currentTarget;
                  setActiveEuclideanField('r');
                  onInputFocus?.();
                }}
                onChange={(e) => updateEuc({ r: e.target.value })}
              />
            </label>
          </div>

          <label className="qv2-field-group">
            <span className="qv2-field-label">المساواة الإقليدية</span>
            <input
              type="text"
              dir="ltr"
              className="qv2-math-input"
              placeholder={
                euclideanHint
                  ? `${euclideanHint.dividend} = ${euclideanHint.divisor} × … + …`
                  : 'a = b × q + r'
              }
              value={euc.eq}
              onFocus={(e) => {
                activeInputRef.current = e.currentTarget;
                setActiveEuclideanField('eq');
                onInputFocus?.();
              }}
              onChange={(e) => updateEuc({ eq: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && onSubmit) {
                  e.preventDefault();
                  onSubmit();
                }
              }}
            />
          </label>

          {hasWordQuestion && (
            <label className="qv2-field-group">
              <span className="qv2-field-label">
                {wordQuestionHintAr || 'إجابة المسألة والتعليل المختصر'}
              </span>
              <input
                type="text"
                dir="rtl"
                className="qv2-text-input"
                placeholder="اكتب جوابك المختصر مع التعليل…"
                value={euc.note}
                onFocus={(e) => {
                  activeInputRef.current = e.currentTarget;
                  setActiveEuclideanField('note');
                  onInputFocus?.();
                }}
                onChange={(e) => updateEuc({ note: e.target.value })}
              />
            </label>
          )}
        </div>
      )}

      {/* VARIANT B: STACKED FRACTION */}
      {variant === 'fraction' && (
        <div className="qv2-frac-box" dir="ltr">
          <input
            type="text"
            inputMode="decimal"
            data-slot="num"
            className="qv2-frac-in"
            placeholder="البسط"
            value={fracParts.num}
            onFocus={(e) => {
              activeInputRef.current = e.currentTarget;
              onInputFocus?.();
            }}
            onChange={(e) =>
              onChange(fracParts.den ? `${e.target.value}/${fracParts.den}` : e.target.value)
            }
          />
          <div className="qv2-frac-bar" />
          <input
            type="text"
            inputMode="decimal"
            data-slot="den"
            className="qv2-frac-in"
            placeholder="المقام"
            value={fracParts.den}
            onFocus={(e) => {
              activeInputRef.current = e.currentTarget;
              onInputFocus?.();
            }}
            onChange={(e) => onChange(`${fracParts.num}/${e.target.value}`)}
          />
        </div>
      )}

      {/* VARIANT C: BASE-60 TIME */}
      {variant === 'time' && (
        <div className="qv2-time-row" dir="ltr">
          <label className="qv2-time-slot">
            <input
              type="text"
              inputMode="numeric"
              className="qv2-math-input"
              placeholder="00"
              value={timeParts.h}
              onFocus={(e) => {
                activeInputRef.current = e.currentTarget;
                onInputFocus?.();
              }}
              onChange={(e) => updateTime({ h: e.target.value.replace(/[^\d]/g, '') })}
            />
            <span>سا (h)</span>
          </label>
          <span className="qv2-time-colon">:</span>
          <label className="qv2-time-slot">
            <input
              type="text"
              inputMode="numeric"
              className="qv2-math-input"
              placeholder="00"
              value={timeParts.m}
              onFocus={(e) => {
                activeInputRef.current = e.currentTarget;
                onInputFocus?.();
              }}
              onChange={(e) => updateTime({ m: e.target.value.replace(/[^\d]/g, '') })}
            />
            <span>د (min)</span>
          </label>
          <span className="qv2-time-colon">:</span>
          <label className="qv2-time-slot">
            <input
              type="text"
              inputMode="numeric"
              className="qv2-math-input"
              placeholder="00"
              value={timeParts.s}
              onFocus={(e) => {
                activeInputRef.current = e.currentTarget;
                onInputFocus?.();
              }}
              onChange={(e) => updateTime({ s: e.target.value.replace(/[^\d]/g, '') })}
            />
            <span>ث (s)</span>
          </label>
        </div>
      )}

      {/* VARIANT D: INTERVAL / UNIT NUMERIC / SYMBOLIC */}
      {(variant === 'interval' || variant === 'unit_numeric' || variant === 'symbolic') && (
        <div className="qv2-field-group">
          <input
            type="text"
            dir={value ? 'ltr' : 'rtl'}
            className="qv2-math-input qv2-math-input-lg"
            value={value}
            onFocus={(e) => {
              activeInputRef.current = e.currentTarget;
              onInputFocus?.();
            }}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && onSubmit) {
                e.preventDefault();
                onSubmit();
              }
            }}
            placeholder={
              variant === 'interval'
                ? 'مثال: [-2 ; +∞['
                : variant === 'unit_numeric'
                  ? 'اكتب النتيجة العددية هنا...'
                  : 'اكتب الإجابة النهائية هنا...'
            }
          />

          {/* Live SVG Number-Line Preview for Intervals */}
          {variant === 'interval' && (
            <div className="qv2-interval-preview" dir="ltr" aria-label="معاينة المجال على المستقيم العددي">
              <svg viewBox="0 0 360 54" width="100%" height="54">
                <line x1="20" y1="28" x2="340" y2="28" stroke="var(--border-strong)" strokeWidth="2" />
                <polygon points="342,28 334,24 334,32" fill="var(--border-strong)" />
                {intervalPreview?.valid ? (
                  <>
                    <line x1="95" y1="28" x2="265" y2="28" stroke="var(--brand)" strokeWidth="5" strokeLinecap="round" />
                    <circle
                      cx="95"
                      cy="28"
                      r="5.5"
                      fill={intervalPreview.leftClosed ? 'var(--brand)' : 'var(--sheet)'}
                      stroke="var(--brand)"
                      strokeWidth="2.2"
                    />
                    <circle
                      cx="265"
                      cy="28"
                      r="5.5"
                      fill={intervalPreview.rightClosed ? 'var(--brand)' : 'var(--sheet)'}
                      stroke="var(--brand)"
                      strokeWidth="2.2"
                    />
                    <text x="95" y="48" textAnchor="middle" fontSize="12" fontFamily="JetBrains Mono, monospace" fill="var(--ink)">
                      {intervalPreview.leftVal}
                    </text>
                    <text x="265" y="48" textAnchor="middle" fontSize="12" fontFamily="JetBrains Mono, monospace" fill="var(--ink)">
                      {intervalPreview.rightVal}
                    </text>
                  </>
                ) : (
                  <text x="180" y="18" textAnchor="middle" fontSize="11.5" fill="var(--muted)" fontFamily="Tajawal, sans-serif">
                    اكتب مجالاً مثل [-2 ; 5[ لمعاينته على المستقيم العددي
                  </text>
                )}
              </svg>
            </div>
          )}

          {/* Unit pills when relevant */}
          {suggestedUnits.length > 0 && variant !== 'interval' && (
            <div className="qv2-units-row">
              <span className="qv2-mini-label">الوحدة:</span>
              {suggestedUnits.map((u) => (
                <button
                  key={u}
                  type="button"
                  className="qv2-unit-chip"
                  onClick={() => applyUnit(u)}
                >
                  <MathExpr src={u} />
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SINGLE COMPACT CONTEXTUAL SYMBOL STRIP (5–8 KEYS MAX) + COLLAPSED NUMPAD TOGGLE */}
      <div className="qv2-sym-bar" aria-label="رموز سياقية للإجابة">
        <div className="qv2-sym-keys" dir="ltr">
          {contextualSymbols.slice(0, 8).map((k) => (
            <button
              key={k.label}
              type="button"
              className="qv2-sym-key"
              title={k.titleAr || k.label}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => insertToken(k.insert, k.back ?? 0)}
            >
              {k.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          className={`qv2-numpad-toggle ${showNumpad ? 'active' : ''}`}
          onClick={() => setShowNumpad((v) => !v)}
          aria-expanded={showNumpad}
        >
          <Calculator size={14} />
          <span>لوحة الأرقام</span>
        </button>
      </div>

      {/* OPTIONAL COLLAPSED COMPACT 4x4 NUMERIC PAD */}
      {showNumpad && (
        <div className="qv2-numpad" dir="ltr">
          {COMPACT_NUMPAD.map((k) => (
            <button
              key={k}
              type="button"
              className="qv2-num-key"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => insertToken(k === '=' || k === '+' || k === '−' || k === '×' || k === '÷' ? ` ${k} ` : k)}
            >
              {k}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

/* =========================================================================
   3. SELECT & ORDER BOARD (Primitive 2)
   - Tactile comparison (< > = ∈ ∉ ∥ ⊥), True/False, Click-to-Order sequence
   ========================================================================= */

interface SelectOrderBoardProps {
  config: SelectOrderConfig;
  value: string;
  onChange: (next: string) => void;
}

export const SelectOrderBoard: React.FC<SelectOrderBoardProps> = ({
  config,
  value,
  onChange,
}) => {
  const [ordered, setOrdered] = useState<string[]>([]);
  const [tfNote, setTfNote] = useState<string>('');

  useEffect(() => {
    if (!value) {
      setOrdered([]);
      setTfNote('');
    }
  }, [value]);

  if (config.mode === 'tf') {
    const selectedChoice = value.startsWith('صحيح')
      ? 'صحيح'
      : value.startsWith('خطأ')
        ? 'خطأ'
        : '';
    return (
      <div className="qv2-select-wrap">
        <div className="qv2-tf-row">
          {config.choices.map((ch) => (
            <button
              key={ch}
              type="button"
              className={`qv2-choice-card ${selectedChoice === ch ? 'active' : ''}`}
              onClick={() => onChange(tfNote.trim() ? `${ch} — ${tfNote.trim()}` : ch)}
            >
              {ch}
            </button>
          ))}
        </div>
        <input
          type="text"
          className="qv2-text-input"
          placeholder="التعليل المختصر (اختياري)…"
          value={tfNote}
          onChange={(e) => {
            setTfNote(e.target.value);
            if (selectedChoice) {
              onChange(e.target.value.trim() ? `${selectedChoice} — ${e.target.value.trim()}` : selectedChoice);
            }
          }}
        />
      </div>
    );
  }

  if (config.mode === 'order' && config.items) {
    const remaining = config.items.filter((it) => !ordered.includes(it));
    const pushItem = (it: string) => {
      const next = [...ordered, it];
      setOrdered(next);
      onChange(next.join(' ، '));
    };
    const removeAt = (idx: number) => {
      const next = ordered.filter((_, i) => i !== idx);
      setOrdered(next);
      onChange(next.join(' ، '));
    };

    return (
      <div className="qv2-select-wrap">
        <div className="qv2-mini-label">{config.directionLabelAr || config.titleAr}</div>
        <div className="qv2-order-slots" dir="ltr">
          {ordered.length === 0 ? (
            <span className="qv2-order-empty">انقر على البطاقات أدناه بالترتيب المطلوب…</span>
          ) : (
            ordered.map((it, idx) => (
              <button
                key={`${it}-${idx}`}
                type="button"
                className="qv2-order-chip placed"
                onClick={() => removeAt(idx)}
                title="انقر للإزالة"
              >
                <span className="qv2-chip-idx">{idx + 1}</span>
                <MathExpr src={it} />
              </button>
            ))
          )}
        </div>
        <div className="qv2-order-pool" dir="ltr">
          {remaining.map((it) => (
            <button
              key={it}
              type="button"
              className="qv2-order-chip"
              onClick={() => pushItem(it)}
            >
              <MathExpr src={it} />
            </button>
          ))}
          {ordered.length > 0 && (
            <button
              type="button"
              className="qv2-btn-ghost sm"
              onClick={() => {
                setOrdered([]);
                onChange('');
              }}
            >
              <RotateCcw size={13} />
              إفراغ
            </button>
          )}
        </div>
      </div>
    );
  }

  // Default: Compare mode (< = > / ∈ ∉ / ∥ ⊥)
  const pair = config.pairs?.[0] ?? { id: 'p0', left: 'الأول', right: 'الثاني' };
  const selectedSym = config.choices.find((c) => value.includes(` ${c} `) || value.trim() === c) || '';

  return (
    <div className="qv2-select-wrap">
      <div className="qv2-compare-stage" dir="ltr">
        <span className="qv2-compare-term">
          <MathExpr src={pair.left} />
        </span>
        <div className="qv2-compare-choices">
          {config.choices.map((sym) => (
            <button
              key={sym}
              type="button"
              className={`qv2-sym-choice ${selectedSym === sym ? 'active' : ''}`}
              onClick={() => onChange(`${pair.left} ${sym} ${pair.right}`)}
            >
              {sym}
            </button>
          ))}
        </div>
        <span className="qv2-compare-term">
          <MathExpr src={pair.right} />
        </span>
      </div>
    </div>
  );
};

/* =========================================================================
   4. GRID TABLE COMPOSER (Primitive 3)
   - Structured interactive table for:
     • Approximation / rounding (جدول الحصر والتقريب والمدوّر)
     • Divisibility (جدول قابلية القسمة — clickable ✓ / ✗ cells)
     • Variation / sign tables (+ − 0 || ↗ ↘ cycling cells)
     • Proportionality & generic tables
   ========================================================================= */

interface GridTableComposerProps {
  preset: GridTablePreset;
  value: string;
  onChange: (next: string) => void;
  onInputFocus?: () => void;
}

const SIGN_VAR_CYCLE = ['', '+', '−', '0', '||', '↗', '↘'];

function serializeTableCells(
  preset: GridTablePreset,
  cells: Record<string, string>
): string {
  const rowsOut: string[] = [];
  for (const row of preset.rows) {
    const colPairs: string[] = [];
    for (const col of preset.columns) {
      const k = `${row.id}__${col.id}`;
      const val = (cells[k] || '').trim();
      if (!val) continue;
      if (preset.kind === 'divisibility') {
        if (val === '✓') colPairs.push(col.labelAr);
      } else {
        colPairs.push(`${col.labelAr}: ${val}`);
      }
    }
    if (preset.kind === 'divisibility') {
      const anyTouched = preset.columns.some((c) => Boolean(cells[`${row.id}__${c.id}`]));
      if (anyTouched) {
        rowsOut.push(
          `${row.label} ← ${colPairs.length > 0 ? `يقبل على (${colPairs.join('، ')})` : 'لا يقبل على أي منها'}`
        );
      }
    } else if (colPairs.length > 0) {
      rowsOut.push(`${row.label} ← ${colPairs.join(' | ')}`);
    }
  }
  return rowsOut.join('\n');
}

export const GridTableComposer: React.FC<GridTableComposerProps> = ({
  preset,
  value,
  onChange,
  onInputFocus,
}) => {
  const [cells, setCells] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!value) {
      setCells({});
    }
  }, [value]);

  const updateCell = (rowId: string, colId: string, nextVal: string) => {
    const next = { ...cells, [`${rowId}__${colId}`]: nextVal };
    setCells(next);
    onChange(serializeTableCells(preset, next));
  };

  const toggleCheckX = (rowId: string, colId: string) => {
    const k = `${rowId}__${colId}`;
    const cur = cells[k] || '';
    const nextVal = cur === '' ? '✓' : cur === '✓' ? '✗' : '';
    updateCell(rowId, colId, nextVal);
  };

  const cycleSignVar = (rowId: string, colId: string) => {
    const k = `${rowId}__${colId}`;
    const cur = cells[k] || '';
    const idx = SIGN_VAR_CYCLE.indexOf(cur);
    const nextVal = SIGN_VAR_CYCLE[(idx + 1) % SIGN_VAR_CYCLE.length];
    updateCell(rowId, colId, nextVal);
  };

  return (
    <div className="qv2-table-wrap">
      <div className="qv2-table-head-meta">
        <strong>{preset.titleAr}</strong>
        <span>{preset.instructionAr}</span>
      </div>

      <div className="qv2-table-scroll">
        <table className="qv2-grid-tbl">
          <thead>
            <tr>
              <th className="qv2-tbl-corner">
                {preset.kind === 'divisibility'
                  ? 'العدد / القاسم'
                  : preset.kind === 'approximation'
                    ? 'العملية'
                    : 'البند'}
              </th>
              {preset.columns.map((col) => (
                <th key={col.id}>
                  {col.isMath ? <MathExpr src={col.labelAr} /> : col.labelAr}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {preset.rows.map((row) => (
              <tr key={row.id}>
                <th scope="row" className="qv2-tbl-rowhead">
                  {row.isMath ? <MathExpr src={row.label} /> : row.label}
                </th>
                {preset.columns.map((col) => {
                  const lockedVal = row.lockedCells?.[col.id];
                  const cellVal = cells[`${row.id}__${col.id}`] || '';

                  if (lockedVal !== undefined) {
                    return (
                      <td key={col.id} className="qv2-tbl-locked">
                        <MathExpr src={lockedVal} />
                      </td>
                    );
                  }

                  if (col.cellType === 'check_x') {
                    return (
                      <td key={col.id} className="qv2-tbl-toggle-td">
                        <button
                          type="button"
                          className={`qv2-cx-btn ${
                            cellVal === '✓' ? 'yes' : cellVal === '✗' ? 'no' : ''
                          }`}
                          onClick={() => toggleCheckX(row.id, col.id)}
                          aria-label={`${row.label} على ${col.labelAr}: ${
                            cellVal === '✓' ? 'يقبل' : cellVal === '✗' ? 'لا يقبل' : 'غير محدد'
                          }`}
                        >
                          {cellVal === '✓' ? <Check size={16} strokeWidth={2.8} /> : cellVal === '✗' ? <X size={15} strokeWidth={2.5} /> : '·'}
                        </button>
                      </td>
                    );
                  }

                  if (col.cellType === 'sign_var') {
                    return (
                      <td key={col.id} className="qv2-tbl-toggle-td">
                        <button
                          type="button"
                          className={`qv2-sv-btn ${cellVal ? 'filled' : ''}`}
                          onClick={() => cycleSignVar(row.id, col.id)}
                          dir="ltr"
                        >
                          {cellVal || '—'}
                        </button>
                      </td>
                    );
                  }

                  return (
                    <td key={col.id} className="qv2-tbl-in-td">
                      <input
                        type="text"
                        dir={col.isMath ? 'ltr' : 'rtl'}
                        className="qv2-tbl-input"
                        value={cellVal}
                        onFocus={onInputFocus}
                        placeholder={
                          col.id === 'framing'
                            ? '2 < q < 3'
                            : col.id === 'quotient'
                              ? '2,51'
                              : '…'
                        }
                        onChange={(e) => updateCell(row.id, col.id, e.target.value)}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

/* =========================================================================
   4.5. OPERATIONS LIST COMPOSER (Per-Operation Answer Under Every Operation)
   - Whenever a sub-question contains direct operations (fill-in-the-blank,
     conversions, calculations, comparisons, equations), each operation renders
     as its own exam-sheet block with its dedicated answer input(s) directly
     underneath it — NEVER forcing 4 separate operations into one generic box.
   ========================================================================= */

interface OperationsListComposerProps {
  items: OperationItemSpec[];
  value: string;
  onChange: (nextVal: string) => void;
  contextualSymbols: ContextualSymbolKey[];
  onInputFocus?: () => void;
  onSubmit?: () => void;
}

const OP_BLANK_RE = /\.{2,}|…|_{2,}/g;
const OP_AR_LABELS = ['أ', 'ب', 'ج', 'د', 'هـ', 'و', 'ز', 'ح', 'ط', 'ي'];

function fillOperationBlanks(expr: string, slotValues: string[]): string {
  let idx = 0;
  return expr.replace(OP_BLANK_RE, () => {
    const v = (slotValues[idx] || '').trim();
    idx += 1;
    return v || '...';
  });
}

function serializeOperationsAnswers(
  items: OperationItemSpec[],
  answersMap: Record<string, string[]>
): string {
  const lines: string[] = [];
  for (const op of items) {
    const slots = answersMap[op.id] || [];
    const hasAny = slots.some((s) => s.trim() !== '');
    if (!hasAny) continue;

    if (op.blankCount >= 1) {
      lines.push(fillOperationBlanks(op.expression, slots));
    } else {
      const ans = (slots[0] || '').trim();
      const hasEq = /=/.test(op.expression);
      lines.push(hasEq ? `${op.expression} ⇐ ${ans}` : `${op.expression} = ${ans}`);
    }
  }
  return lines.join('\n');
}

function extractBlankSlotsFromLine(op: OperationItemSpec, line: string): string[] | null {
  if (op.blankCount === 0) {
    if (line.startsWith(op.expression)) {
      const rest = line.slice(op.expression.length).trim();
      if (rest.startsWith('⇐')) return [rest.slice(1).trim()];
      if (rest.startsWith('=')) return [rest.slice(1).trim()];
    }
    return null;
  }
  const parts = op.expression.split(OP_BLANK_RE);
  if (parts.length !== op.blankCount + 1) return null;
  const extracted: string[] = [];
  let cursor = 0;
  for (let b = 0; b < op.blankCount; b++) {
    const left = parts[b];
    const right = parts[b + 1];
    if (left) {
      const li = line.indexOf(left, cursor);
      if (li === -1) return null;
      cursor = li + left.length;
    }
    if (right) {
      const ri = line.indexOf(right, cursor);
      if (ri === -1) return null;
      const val = line.slice(cursor, ri).trim();
      extracted.push(val === '...' ? '' : val);
      cursor = ri;
    } else {
      const val = line.slice(cursor).trim();
      extracted.push(val === '...' ? '' : val);
    }
  }
  return extracted.length === op.blankCount ? extracted : null;
}

function parseOperationsAnswers(
  items: OperationItemSpec[],
  serialized: string
): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const op of items) {
    out[op.id] = Array.from({ length: Math.max(1, op.blankCount) }, () => '');
  }
  if (!serialized.trim()) return out;

  const lines = serialized.split('\n').map((l) => l.trim()).filter(Boolean);
  const matchedOps = new Set<string>();
  const unmatchedLines: string[] = [];

  // First pass: match every serialized line to its exact operation skeleton (preserves partial answers in any order)
  for (const line of lines) {
    let found = false;
    for (const op of items) {
      if (matchedOps.has(op.id)) continue;
      const slots = extractBlankSlotsFromLine(op, line);
      if (slots) {
        out[op.id] = slots;
        matchedOps.add(op.id);
        found = true;
        break;
      }
    }
    if (!found) unmatchedLines.push(line);
  }

  // Fallback pass: assign any remaining freeform lines in order to unmatched operations
  let uIdx = 0;
  for (const op of items) {
    if (matchedOps.has(op.id) || uIdx >= unmatchedLines.length) continue;
    const line = unmatchedLines[uIdx++];
    if (op.blankCount === 0) {
      if (line.includes('⇐')) {
        out[op.id] = [line.split('⇐').slice(1).join('⇐').trim()];
      } else {
        out[op.id] = [line];
      }
    } else {
      out[op.id][0] = line;
    }
  }
  return out;
}

export const OperationsListComposer: React.FC<OperationsListComposerProps> = ({
  items,
  value,
  onChange,
  contextualSymbols,
  onInputFocus,
  onSubmit,
}) => {
  const [answersMap, setAnswersMap] = useState<Record<string, string[]>>(() =>
    parseOperationsAnswers(items, value)
  );
  const [activeKey, setActiveKey] = useState<string>(() => (items[0] ? `${items[0].id}__0` : ''));
  const [numpadOpen, setNumpadOpen] = useState(false);
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const itemsSignature = useMemo(
    () => items.map((it) => `${it.id}:${it.expression}`).join('||'),
    [items]
  );

  // Re-sync when active sub-question's operation list changes or when reset clears value
  useEffect(() => {
    setAnswersMap(parseOperationsAnswers(items, value));
    if (items[0]) {
      setActiveKey(`${items[0].id}__0`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemsSignature]);

  useEffect(() => {
    if (!value) {
      const fresh: Record<string, string[]> = {};
      for (const op of items) {
        fresh[op.id] = Array.from({ length: Math.max(1, op.blankCount) }, () => '');
      }
      setAnswersMap(fresh);
    }
  }, [value, items]);

  const updateSlot = (opId: string, slotIdx: number, nextVal: string) => {
    setAnswersMap((prev) => {
      const op = items.find((x) => x.id === opId);
      const count = Math.max(1, op?.blankCount ?? 1);
      const existing = prev[opId]
        ? [...prev[opId]]
        : Array.from({ length: count }, () => '');
      existing[slotIdx] = nextVal;
      const next = { ...prev, [opId]: existing };
      onChange(serializeOperationsAnswers(items, next));
      return next;
    });
  };

  const insertIntoFocusedSlot = (txt: string, back = 0) => {
    const key = activeKey || (items[0] ? `${items[0].id}__0` : '');
    if (!key) return;
    const [opId, idxStr] = key.split('__');
    const slotIdx = Number(idxStr) || 0;
    const el = inputRefs.current[key];
    const current = answersMap[opId]?.[slotIdx] ?? '';
    if (!el) {
      updateSlot(opId, slotIdx, current + txt);
      return;
    }
    const start = el.selectionStart ?? current.length;
    const end = el.selectionEnd ?? current.length;
    const nextVal = current.slice(0, start) + txt + current.slice(end);
    updateSlot(opId, slotIdx, nextVal);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + txt.length - back;
      el.setSelectionRange(pos, pos);
    });
  };

  const backspaceFocusedSlot = () => {
    const key = activeKey || (items[0] ? `${items[0].id}__0` : '');
    if (!key) return;
    const [opId, idxStr] = key.split('__');
    const slotIdx = Number(idxStr) || 0;
    const el = inputRefs.current[key];
    const current = answersMap[opId]?.[slotIdx] ?? '';
    if (!el) {
      updateSlot(opId, slotIdx, current.slice(0, -1));
      return;
    }
    const start = el.selectionStart ?? current.length;
    const end = el.selectionEnd ?? current.length;
    let nextVal = current;
    let nextPos = start;
    if (start !== end) {
      nextVal = current.slice(0, start) + current.slice(end);
    } else if (start > 0) {
      nextVal = current.slice(0, start - 1) + current.slice(end);
      nextPos = start - 1;
    }
    updateSlot(opId, slotIdx, nextVal);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(nextPos, nextPos);
    });
  };

  const answeredCount = items.filter((op) =>
    (answersMap[op.id] || []).some((v) => v.trim() !== '')
  ).length;

  const hasTextSlots = items.some((op) => !op.compareChoices);

  return (
    <div className="qv2-op-wrap">
      {items.length > 1 && (
        <div className="qv2-op-summary">
          <span>حرّر جواب كل عملية أسفلها مباشرة</span>
          <span className="qv2-op-progress" dir="ltr">
            {answeredCount} / {items.length}
          </span>
        </div>
      )}

      <div className="qv2-op-list">
        {items.map((op, opIdx) => {
          const slots = answersMap[op.id] ?? Array.from({ length: Math.max(1, op.blankCount) }, () => '');
          const isFilled = slots.every((v) => v.trim() !== '');
          const labelMark = OP_AR_LABELS[opIdx] ?? String(opIdx + 1);

          return (
            <div key={op.id} className={`qv2-op-card ${isFilled ? 'done' : ''}`}>
              {/* Operation statement with visible blanks */}
              <div className="qv2-op-head">
                <span className={`qv2-op-num ${isFilled ? 'done' : ''}`} aria-hidden="true">
                  {isFilled ? <Check size={13} strokeWidth={2.6} /> : labelMark}
                </span>
                <div className="qv2-op-expr">
                  <MathText text={op.expression} inlineOnly />
                </div>
              </div>

              {/* Answer editor directly underneath this operation */}
              {op.compareChoices ? (
                <div className="qv2-op-choices" role="group" aria-label={`اختيار العملية ${opIdx + 1}`}>
                  {op.compareChoices.map((ch) => (
                    <button
                      key={ch}
                      type="button"
                      className={`qv2-choice-chip sm ${slots[0] === ch ? 'on' : ''}`}
                      onClick={() => updateSlot(op.id, 0, ch)}
                    >
                      {ch}
                    </button>
                  ))}
                </div>
              ) : op.blankCount >= 2 ? (
                <div className="qv2-op-multi-slots">
                  {slots.map((slotVal, sIdx) => {
                    const slotKey = `${op.id}__${sIdx}`;
                    return (
                      <label key={slotKey} className="qv2-op-slot-item">
                        <span className="qv2-op-slot-lbl">الفراغ {sIdx + 1}</span>
                        <input
                          ref={(node) => {
                            inputRefs.current[slotKey] = node;
                          }}
                          type="text"
                          dir="ltr"
                          className="qv2-math-input qv2-op-in"
                          value={slotVal}
                          onFocus={() => {
                            setActiveKey(slotKey);
                            onInputFocus?.();
                          }}
                          onChange={(e) => updateSlot(op.id, sIdx, e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              if (sIdx + 1 < slots.length) {
                                inputRefs.current[`${op.id}__${sIdx + 1}`]?.focus();
                              } else if (opIdx + 1 < items.length) {
                                inputRefs.current[`${items[opIdx + 1].id}__0`]?.focus();
                              } else {
                                onSubmit?.();
                              }
                            }
                          }}
                          placeholder="…"
                        />
                      </label>
                    );
                  })}
                </div>
              ) : (
                <div className="qv2-op-single-row">
                  <input
                    ref={(node) => {
                      inputRefs.current[`${op.id}__0`] = node;
                    }}
                    type="text"
                    dir={slots[0] ? 'ltr' : 'rtl'}
                    className="qv2-math-input qv2-op-in"
                    value={slots[0] || ''}
                    onFocus={() => {
                      setActiveKey(`${op.id}__0`);
                      onInputFocus?.();
                    }}
                    onChange={(e) => updateSlot(op.id, 0, e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        if (opIdx + 1 < items.length) {
                          inputRefs.current[`${items[opIdx + 1].id}__0`]?.focus();
                        } else {
                          onSubmit?.();
                        }
                      }
                    }}
                    placeholder={
                      op.blankCount === 1
                        ? 'اكتب القيمة المناسبة في الفراغ...'
                        : 'اكتب جواب هذه العملية...'
                    }
                  />
                  {op.unitHint && (
                    <span className="qv2-op-unit" dir="ltr">
                      {op.unitHint}
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Shared compact contextual symbol strip + optional collapsible numpad */}
      {hasTextSlots && (
        <>
          <div className="qv2-sym-bar">
            <div className="qv2-sym-keys" role="toolbar" aria-label="رموز رياضية مختصرة">
              {contextualSymbols.slice(0, 8).map((k) => (
                <button
                  key={k.label}
                  type="button"
                  className="qv2-sym-key"
                  title={k.titleAr}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => insertIntoFocusedSlot(k.insert, k.back ?? 0)}
                >
                  {k.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              className={`qv2-numpad-toggle ${numpadOpen ? 'active' : ''}`}
              onClick={() => setNumpadOpen((v) => !v)}
              aria-expanded={numpadOpen}
            >
              <Calculator size={14} />
              <span>لوحة الأرقام</span>
            </button>
          </div>

          {numpadOpen && (
            <div className="qv2-numpad" dir="ltr">
              {['7', '8', '9', '⌫', '4', '5', '6', ',', '1', '2', '3', '−', '0', '.', '/', '='].map(
                (k) => (
                  <button
                    key={k}
                    type="button"
                    className="qv2-num-key"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      if (k === '⌫') backspaceFocusedSlot();
                      else insertIntoFocusedSlot(k);
                    }}
                  >
                    {k}
                  </button>
                )
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};

/* =========================================================================
   4.5. STRUCTURED 3-STAGE PROOF CARD (Fix 3)
   - Dedicated composer for Proofs, TVI, Justification & Parametric Discussions
   - 3 clear stages: 1. المعطيات والشروط → 2. الخاصية / المبرهنة → 3. الاستنتاج
   - Includes contextual symbol bar + prominent paper/camera capture option
   ========================================================================= */

interface StructuredProofCardProps {
  config: ProofCardConfig;
  value: string;
  onChange: (next: string) => void;
  draft: SilentDraftState;
  onDraftChange: (next: SilentDraftState) => void;
  contextualSymbols: ContextualSymbolKey[];
  onInputFocus?: () => void;
}

const PROOF_STAGE_PREFIXES = ['[1] ', '[2] ', '[3] '] as const;

function parseProofStages(raw: string): [string, string, string] {
  if (!raw.trim()) return ['', '', ''];
  const s1 = raw.match(/\[1\]\s*([\s\S]*?)(?=\n\[2\]|\n\[3\]|$)/);
  const s2 = raw.match(/\[2\]\s*([\s\S]*?)(?=\n\[3\]|$)/);
  const s3 = raw.match(/\[3\]\s*([\s\S]*?)$/);
  if (s1 || s2 || s3) {
    return [
      s1 ? s1[1].trim() : '',
      s2 ? s2[1].trim() : '',
      s3 ? s3[1].trim() : '',
    ];
  }
  return [raw, '', ''];
}

function serializeProofStages(stages: [string, string, string]): string {
  const parts: string[] = [];
  stages.forEach((txt, idx) => {
    const clean = txt.trim();
    if (clean) parts.push(`${PROOF_STAGE_PREFIXES[idx]}${clean}`);
  });
  return parts.join('\n');
}

export const StructuredProofCard: React.FC<StructuredProofCardProps> = ({
  config,
  value,
  onChange,
  draft,
  onDraftChange,
  contextualSymbols,
  onInputFocus,
}) => {
  const [stages, setStages] = useState<[string, string, string]>(() => parseProofStages(value));
  const activeStageRef = useRef<0 | 1 | 2>(0);
  const textareaRefs = useRef<Array<HTMLTextAreaElement | null>>([null, null, null]);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!value.trim()) {
      setStages(['', '', '']);
    }
  }, [value]);

  const updateStage = (idx: 0 | 1 | 2, nextText: string) => {
    const next: [string, string, string] = [...stages] as [string, string, string];
    next[idx] = nextText;
    setStages(next);
    onChange(serializeProofStages(next));
  };

  const insertSymbol = (insert: string, back = 0) => {
    const idx = activeStageRef.current;
    const el = textareaRefs.current[idx];
    const current = stages[idx];
    if (!el) {
      updateStage(idx, current + insert);
      return;
    }
    const start = el.selectionStart ?? current.length;
    const end = el.selectionEnd ?? current.length;
    const nextText = current.slice(0, start) + insert + current.slice(end);
    updateStage(idx, nextText);
    const caret = Math.max(0, start + insert.length - back);
    requestAnimationFrame(() => {
      el.focus();
      try {
        el.setSelectionRange(caret, caret);
      } catch {
        // Ignore selection errors on unfocused inputs
      }
    });
  };

  const handlePaperUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const url = typeof reader.result === 'string' ? reader.result : null;
      if (url) {
        onDraftChange({
          ...draft,
          paperDone: true,
          paperImageDataUrl: url,
          paperFileName: file.name,
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const stageSpecs: Array<{ idx: 0 | 1 | 2; num: string; label: string; placeholder: string }> = [
    { idx: 0, num: '1', label: config.stage1LabelAr, placeholder: config.stage1PlaceholderAr },
    { idx: 1, num: '2', label: config.stage2LabelAr, placeholder: config.stage2PlaceholderAr },
    { idx: 2, num: '3', label: config.stage3LabelAr, placeholder: config.stage3PlaceholderAr },
  ];

  return (
    <div className="qv2-proof-card" aria-label={config.titleAr}>
      <div className="qv2-proof-head">
        <strong>{config.titleAr}</strong>
        <span>رتّب خطوات برهانك في المراحل الثلاث، أو أنجزه على دفترك وأرفق صورته.</span>
      </div>

      <div className="qv2-proof-stages">
        {stageSpecs.map((st) => (
          <label key={st.num} className="qv2-proof-stage">
            <span className="qv2-proof-stage-lbl">
              <span className="qv2-proof-step-num">{st.num}</span>
              <span>{st.label}</span>
            </span>
            <textarea
              ref={(node) => {
                textareaRefs.current[st.idx] = node;
              }}
              rows={2}
              dir="rtl"
              className="qv2-textarea"
              value={stages[st.idx]}
              onFocus={() => {
                activeStageRef.current = st.idx;
                onInputFocus?.();
              }}
              onChange={(e) => updateStage(st.idx, e.target.value)}
              placeholder={st.placeholder}
            />
          </label>
        ))}
      </div>

      {/* Single compact non-wrapping contextual symbol strip */}
      <div className="qv2-sym-bar" aria-label="رموز البرهان المختصرة">
        <div className="qv2-sym-keys" dir="ltr">
          {contextualSymbols.slice(0, 7).map((k) => (
            <button
              key={k.label}
              type="button"
              className="qv2-sym-key"
              title={k.titleAr || k.label}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => insertSymbol(k.insert, k.back ?? 0)}
            >
              {k.label}
            </button>
          ))}
        </div>
      </div>

      {/* Prominent Notebook / Paper Capture Option */}
      <div className="qv2-proof-paper">
        <div className="qv2-proof-paper-row">
          <label className="qv2-check-row">
            <input
              type="checkbox"
              checked={draft.paperDone}
              onChange={(e) => onDraftChange({ ...draft, paperDone: e.target.checked })}
            />
            <span>كتبت البرهان الكامل على دفتري الورقي</span>
          </label>

          <div className="qv2-paper-actions">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              capture="environment"
              style={{ display: 'none' }}
              onChange={handlePaperUpload}
            />
            <button
              type="button"
              className="qv2-btn-outline sm"
              onClick={() => fileRef.current?.click()}
            >
              <Camera size={14} />
              <span>{draft.paperImageDataUrl ? 'تغيير صورة الورقة' : 'دفتري / صورة الورقة'}</span>
            </button>
            {draft.paperImageDataUrl && (
              <button
                type="button"
                className="qv2-btn-ghost sm danger"
                onClick={() =>
                  onDraftChange({ ...draft, paperImageDataUrl: null, paperFileName: null })
                }
              >
                <Trash2 size={14} />
                حذف
              </button>
            )}
          </div>
        </div>

        {draft.paperImageDataUrl && (
          <div className="qv2-paper-preview">
            <img
              src={draft.paperImageDataUrl}
              alt={draft.paperFileName || 'صورة البرهان من الدفتر'}
            />
          </div>
        )}
      </div>
    </div>
  );
};

/* =========================================================================
   5. PROMPT FIGURE WITH ZOOM MODAL (Read-Only, Zero Answer Leakage)
   ========================================================================= */

interface PromptFigureWithZoomProps {
  statementAr: string;
  domainCode?: string;
  hasFigure?: boolean;
  actionVerbAr?: string;
  skillTitleAr?: string;
}

export const PromptFigureWithZoom: React.FC<PromptFigureWithZoomProps> = ({
  statementAr,
  domainCode,
  hasFigure,
  actionVerbAr,
  skillTitleAr,
}) => {
  const [zoomOpen, setZoomOpen] = useState(false);
  const detection = useMemo(
    () => detectGeoContext(statementAr, domainCode, hasFigure, actionVerbAr, skillTitleAr),
    [statementAr, domainCode, hasFigure, actionVerbAr, skillTitleAr]
  );

  // Never render an empty "الشكل التوضيحي للمعطيات" shell when no concrete SVG figure exists
  if (!hasRenderableGeoVisual(detection)) return null;

  return (
    <div className="qv2-fig-wrap">
      <div className="qv2-fig-bar">
        <span className="qv2-mini-label">الشكل التوضيحي للمعطيات</span>
        <button
          type="button"
          className="qv2-btn-ghost sm"
          onClick={() => setZoomOpen(true)}
          aria-label="تكبير الشكل"
        >
          <Maximize2 size={14} />
          تكبير الشكل
        </button>
      </div>
      <GeoGraphFigure detection={detection} hasFigure={hasFigure} bare />

      {zoomOpen && (
        <div
          className="qv2-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="معاينة الشكل بالحجم الكامل"
          onClick={() => setZoomOpen(false)}
        >
          <div className="qv2-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="qv2-modal-head">
              <strong>الشكل التوضيحي للمعطيات</strong>
              <button
                type="button"
                className="qv2-icon-btn"
                onClick={() => setZoomOpen(false)}
                aria-label="إغلاق"
              >
                <X size={18} />
              </button>
            </div>
            <div className="qv2-modal-body">
              <GeoGraphFigure detection={detection} hasFigure={hasFigure} bare />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* =========================================================================
   6. TEACHER / ASSESSOR SLIDE-OVER DRAWER (380px, Hidden by Default)
   - Opened ONLY via `وضع الأستاذ ▾`
   - Wired to existing /api/educator/* auth flow + /api/educator/diag-inspect
   - Exposes expected answer, misconception trap, QED decision controls,
     and manual input-mode override dropdown
   ========================================================================= */

export type ManualPrimitiveOverride = 'auto' | AnswerPrimitiveKind;

export interface EducatorInspectPayload {
  skillId: string;
  skillNameAr: string;
  expectedAnswerAr: string;
  acceptedAlternativesAr: string;
  commonTrapAr: string;
  misconceptionAnalysisAr: string;
  triggerClueAr: string;
  sympyVerified: boolean;
  prereqTitleAr: string | null;
  prereqTrack: string | null;
  probePromptAr: string;
  probeExpectedAr: string;
}

interface TeacherSlideOverDrawerProps {
  open: boolean;
  onClose: () => void;
  sessionToken: string | null;
  currentPhase: string | null;
  educatorToken: string | null;
  onEducatorAuthenticated: (token: string) => void;
  manualOverride: ManualPrimitiveOverride;
  onManualOverrideChange: (mode: ManualPrimitiveOverride) => void;
  onTeacherDecision: (
    decision: 'independent_mastery' | 'first_error_probe' | 'remediation_hints' | 'dag_backtrack'
  ) => void;
  busy: boolean;
}

export const TeacherSlideOverDrawer: React.FC<TeacherSlideOverDrawerProps> = ({
  open,
  onClose,
  sessionToken,
  currentPhase,
  educatorToken,
  onEducatorAuthenticated,
  manualOverride,
  onManualOverrideChange,
  onTeacherDecision,
  busy,
}) => {
  const [authStatus, setAuthStatus] = useState<{ configured: boolean; source: string } | null>(null);
  const [passcode, setPasscode] = useState('');
  const [authErr, setAuthErr] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [inspectData, setInspectData] = useState<EducatorInspectPayload | null>(null);
  const [inspectLoading, setInspectLoading] = useState(false);
  const [zipBusy, setZipBusy] = useState(false);
  const [zipErr, setZipErr] = useState<string | null>(null);

  // Check educator auth configuration when drawer opens
  useEffect(() => {
    if (!open || educatorToken) return;
    let active = true;
    void fetch('/api/educator/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d && typeof d.configured === 'boolean') {
          setAuthStatus(d);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open, educatorToken]);

  // Fetch protected item inspection once authenticated
  useEffect(() => {
    if (!open || !educatorToken || !sessionToken) {
      setInspectData(null);
      return;
    }
    let active = true;
    setInspectLoading(true);
    void fetch('/api/educator/diag-inspect', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${educatorToken}`,
      },
      body: JSON.stringify({ sessionToken }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: EducatorInspectPayload | null) => {
        if (active && d) setInspectData(d);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setInspectLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, educatorToken, sessionToken, currentPhase]);

  if (!open) return null;

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthErr(null);
    setAuthBusy(true);
    try {
      const endpoint = authStatus?.configured ? '/api/educator/login' : '/api/educator/setup';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: passcode.trim() }),
      });
      const data = (await res.json().catch(() => null)) as { token?: string; error?: string } | null;
      if (!res.ok || !data?.token) {
        setAuthErr(data?.error || 'تعذّر التحقق من رمز الأستاذ.');
        return;
      }
      setPasscode('');
      onEducatorAuthenticated(data.token);
    } catch {
      setAuthErr('تعذّر الاتصال بالخادم.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleDownloadDiagnosticZip = async () => {
    if (!educatorToken || zipBusy) return;
    setZipBusy(true);
    setZipErr(null);
    try {
      const res = await fetch('/api/educator/export-diagnostic-1am-zip', {
        headers: { Authorization: `Bearer ${educatorToken}` },
      });
      if (!res.ok) {
        throw new Error('تعذّر تحميل الحزمة. تأكّد من تسجيل الدخول.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'diagnostic-1am-files.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch (err: unknown) {
      setZipErr(err instanceof Error ? err.message : 'تعذّر تحميل الملف.');
    } finally {
      setZipBusy(false);
    }
  };

  return (
    <div className="qv2-drawer-backdrop" onClick={onClose}>
      <aside
        className="qv2-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="وضع الأستاذ والمقيّم"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="qv2-drawer-head">
          <div className="qv2-drawer-title">
            <ShieldCheck size={17} className="qv2-accent-ic" />
            <span>وضع الأستاذ · لوحة التقييم QED</span>
          </div>
          <button type="button" className="qv2-icon-btn" onClick={onClose} aria-label="إغلاق">
            <X size={18} />
          </button>
        </div>

        <div className="qv2-drawer-body">
          {/* Manual Input-Mode Override (Available directly for live classroom switching) */}
          <div className="qv2-drawer-sec">
            <label className="qv2-field-group">
              <span className="qv2-field-label">
                <SlidersHorizontal size={13} style={{ display: 'inline', marginLeft: 5 }} />
                تبديل نمط الإدخال يدوياً
              </span>
              <select
                className="qv2-select"
                value={manualOverride}
                onChange={(e) => onManualOverrideChange(e.target.value as ManualPrimitiveOverride)}
              >
                <option value="auto">تلقائي حسب طبيعة السؤال الفرعي</option>
                <option value="math_slot">إدخال رياضي (MathSlotInput)</option>
                <option value="operations_list">جواب تحت كل عملية (OperationsList)</option>
                <option value="select_order">اختيار ومقارنة وترتيب (SelectOrderBoard)</option>
                <option value="grid_table">جدول تفاعلي (GridTableComposer)</option>
                <option value="structured_proof">بطاقة البرهان المنظّم (StructuredProofCard)</option>
                <option value="direct_svg">لوحة الرسم المباشر 68% (DirectOnSvg)</option>
              </select>
            </label>
          </div>

          {/* Auth Gate for Sensitive Expected Answer & Trap */}
          {!educatorToken ? (
            <form className="qv2-drawer-sec qv2-auth-box" onSubmit={(e) => void handleAuthSubmit(e)}>
              <div className="qv2-auth-head">
                <Lock size={15} className="qv2-accent-ic" />
                <strong>
                  {authStatus?.configured
                    ? 'أدخل رمز الأستاذ لعرض التصحيح والفخاخ'
                    : 'عيّن رمز الأستاذ (6 أحرف فأكثر)'}
                </strong>
              </div>
              <p className="qv2-muted-sm">
                تبقى الإجابة النموذجية وفخاخ التصور الخاطئ محمية عن التلميذ ولا تُكشف إلا بعد توثيق الأستاذ.
              </p>
              <input
                type="password"
                dir="ltr"
                className="qv2-math-input"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="EDUCATOR_PASSCODE"
                autoComplete="current-password"
              />
              {authErr && <div className="qv2-err-inline">{authErr}</div>}
              <button type="submit" className="qv2-btn-pri" disabled={authBusy || !passcode.trim()}>
                {authBusy ? 'جاري التحقق…' : authStatus?.configured ? 'فتح وضع الأستاذ' : 'تعيين الرمز والدخول'}
              </button>
            </form>
          ) : (
            <>
              {/* Expected SymPy Answer */}
              <div className="qv2-drawer-sec">
                <div className="qv2-drawer-sec-title">
                  <Eye size={14} />
                  <span>الإجابة المتوقعة</span>
                  {inspectData?.sympyVerified && (
                    <span className="qv2-mono-tag">SymPy ✓</span>
                  )}
                </div>
                {inspectLoading ? (
                  <p className="qv2-muted-sm">جاري جلب بيانات السؤال…</p>
                ) : inspectData ? (
                  <div className="qv2-answer-preview">
                    <SolutionStepLines text={inspectData.expectedAnswerAr} />
                    {inspectData.acceptedAlternativesAr && (
                      <p className="qv2-muted-sm" style={{ marginTop: 8 }}>
                        <strong>بدائل مقبولة: </strong>
                        <MathText text={inspectData.acceptedAlternativesAr} />
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="qv2-muted-sm">ابدأ جلسة تشخيص لعرض الإجابة النموذجية للسؤال النشط.</p>
                )}
              </div>

              {/* Misconception Trap */}
              {inspectData && (inspectData.commonTrapAr || inspectData.misconceptionAnalysisAr) && (
                <div className="qv2-drawer-sec qv2-trap-box">
                  <div className="qv2-drawer-sec-title red">
                    <span>فخ التصور الخاطئ الشائع</span>
                  </div>
                  {inspectData.commonTrapAr && (
                    <p className="qv2-sm">
                      <MathText text={inspectData.commonTrapAr} />
                    </p>
                  )}
                  {inspectData.misconceptionAnalysisAr && (
                    <p className="qv2-muted-sm" style={{ marginTop: 6 }}>
                      <MathText text={inspectData.misconceptionAnalysisAr} />
                    </p>
                  )}
                </div>
              )}

              {/* QED Decision Controls */}
              {sessionToken && (
                <div className="qv2-drawer-sec">
                  <div className="qv2-drawer-sec-title">
                    <Sparkles size={14} />
                    <span>قرار المقيّم (بروتوكول QED)</span>
                  </div>
                  <div className="qv2-decision-stack">
                    <button
                      type="button"
                      className="qv2-dec-btn brand"
                      disabled={busy}
                      onClick={() => onTeacherDecision('independent_mastery')}
                    >
                      <strong>نجاح مستقل</strong>
                      <span>0 تلميحات · إتقان مثبت للمهارة</span>
                    </button>
                    <button
                      type="button"
                      className="qv2-dec-btn red"
                      disabled={busy}
                      onClick={() => onTeacherDecision('first_error_probe')}
                    >
                      <strong>خطأ أول ← مسبار فارق</strong>
                      <span>فحص سريع (دقيقة) للتمييز بين الزلة والخلط</span>
                    </button>
                    <button
                      type="button"
                      className="qv2-dec-btn amber"
                      disabled={busy}
                      onClick={() => onTeacherDecision('remediation_hints')}
                    >
                      <strong>العلاج بـ 4 تلميحات</strong>
                      <span>المساعدة ≠ إتقان (يُصنّف للتثبيت)</span>
                    </button>
                    <button
                      type="button"
                      className="qv2-dec-btn slate"
                      disabled={busy}
                      onClick={() => onTeacherDecision('dag_backtrack')}
                    >
                      <strong>تراجع قبلي DAG</strong>
                      <span>
                        {inspectData?.prereqTitleAr
                          ? `فحص المكتسب القبلي: ${inspectData.prereqTitleAr}`
                          : 'الانتقال لفحص المهارة القبلية المباشرة'}
                      </span>
                    </button>
                  </div>
                </div>
              )}
              {/* Diagnostic/1AM Source Files ZIP Export (Educator-authenticated) */}
              <div className="qv2-drawer-sec">
                <div className="qv2-drawer-sec-title">
                  <Download size={14} />
                  <span>حزمة ملفات التشخيص (1AM)</span>
                </div>
                <button
                  type="button"
                  className="qv2-btn-outline sm"
                  style={{ width: '100%' }}
                  disabled={zipBusy}
                  onClick={() => void handleDownloadDiagnosticZip()}
                >
                  <Download size={14} />
                  <span>{zipBusy ? 'جاري التحميل…' : 'تحميل diagnostic-1am-files.zip (16 ملفاً)'}</span>
                </button>
                {zipErr && <div className="qv2-err-inline">{zipErr}</div>}
              </div>
            </>
          )}
        </div>
      </aside>
    </div>
  );
};

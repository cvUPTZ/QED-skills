import React, { useCallback, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, QrCode, Smartphone, Trash2, X } from 'lucide-react';
import {
  applyPadEventToSnapshot,
  clampAspectRatio,
  exportPadToPngDataUrl,
  renderPadStrokesToCanvas,
  type PadClientEvent,
  type PadPaperStyle,
  type PadRoomSnapshot,
  type PadServerMessage,
  type PadStroke,
  type SavedPhonePadDrawing,
} from '../lib/phonePadProtocol';

export interface PhonePadDesktopBridgeProps {
  /** Short question label shown in the phone header so the student keeps context. */
  questionLabel?: string;
  /** Default paper background for the writing pad. */
  initialPaperStyle?: PadPaperStyle;
  /** Current saved drawing for this question/sub-question (if any). */
  value?: SavedPhonePadDrawing | null;
  /** Fires whenever phone strokes update so the parent saves the drawing with the answer. */
  onChange: (drawing: SavedPhonePadDrawing | null) => void;
  /** Compact variant for narrow containers (e.g. transfer boxes). */
  compact?: boolean;
}

interface ActiveRoomCredentials {
  roomId: string;
  writeSecret: string;
  padUrl: string;
  qrDataUrl: string;
}

export const PhonePadDesktopBridge: React.FC<PhonePadDesktopBridgeProps> = ({
  questionLabel,
  initialPaperStyle = 'ruled',
  value,
  onChange,
  compact = false,
}) => {
  const [panelOpen, setPanelOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [room, setRoom] = useState<ActiveRoomCredentials | null>(null);
  const [showQr, setShowQr] = useState(true);
  const [copiedLink, setCopiedLink] = useState(false);

  const [phoneConnected, setPhoneConnected] = useState(false);
  const [strokes, setStrokes] = useState<PadStroke[]>(value?.strokes ?? []);
  const [paperStyle, setPaperStyle] = useState<PadPaperStyle>(
    value?.paperStyle ?? initialPaperStyle
  );
  const [aspectRatio, setAspectRatio] = useState<number>(value?.aspectRatio ?? 1.25);

  const mirrorCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const snapshotRef = useRef<PadRoomSnapshot | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const sseRef = useRef<EventSource | null>(null);
  const pollTimerRef = useRef<number | null>(null);
  const exportTimerRef = useRef<number | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  // Sync external reset / sub-question switch when disconnected or switching slots
  useEffect(() => {
    if (!room) {
      setStrokes(value?.strokes ?? []);
      setPaperStyle(value?.paperStyle ?? initialPaperStyle);
      setAspectRatio(value?.aspectRatio ?? 1.25);
    }
  }, [value?.roomId, value?.savedAt, initialPaperStyle, room]);

  // Render live mirror canvas whenever strokes/paper/aspect change
  const redrawMirror = useCallback(() => {
    const canvas = mirrorCanvasRef.current;
    if (!canvas) return;
    renderPadStrokesToCanvas(canvas, strokes, paperStyle);
  }, [strokes, paperStyle]);

  useEffect(() => {
    redrawMirror();
  }, [redrawMirror, aspectRatio, panelOpen]);

  useEffect(() => {
    const canvas = mirrorCanvasRef.current;
    if (!canvas || !canvas.parentElement) return;
    const ro = new ResizeObserver(() => redrawMirror());
    ro.observe(canvas.parentElement);
    return () => ro.disconnect();
  }, [redrawMirror, panelOpen]);

  // Debounced PNG export + parent onChange whenever room strokes change
  const emitSavedSnapshot = useCallback(
    (
      roomId: string,
      nextStrokes: PadStroke[],
      nextPaper: PadPaperStyle,
      nextAspect: number
    ) => {
      if (exportTimerRef.current !== null) {
        window.clearTimeout(exportTimerRef.current);
      }
      exportTimerRef.current = window.setTimeout(() => {
        exportTimerRef.current = null;
        if (nextStrokes.length === 0) {
          onChangeRef.current(null);
          return;
        }
        const pngDataUrl = exportPadToPngDataUrl(nextStrokes, nextPaper, nextAspect);
        onChangeRef.current({
          roomId,
          paperStyle: nextPaper,
          aspectRatio: nextAspect,
          strokes: nextStrokes,
          pngDataUrl,
          savedAt: new Date().toISOString(),
        });
      }, 220);
    },
    []
  );

  const disconnectRoom = useCallback(() => {
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
    if (sseRef.current) {
      try {
        sseRef.current.close();
      } catch {
        // ignore
      }
      sseRef.current = null;
    }
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    setRoom(null);
    setPhoneConnected(false);
    snapshotRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      if (exportTimerRef.current !== null) {
        window.clearTimeout(exportTimerRef.current);
      }
      disconnectRoom();
    };
  }, [disconnectRoom]);

  const applyServerState = useCallback(
    (next: PadRoomSnapshot) => {
      snapshotRef.current = next;
      setStrokes(next.strokes);
      setPaperStyle(next.paperStyle);
      setAspectRatio(clampAspectRatio(next.aspectRatio));
      setPhoneConnected(next.phoneConnected);
      if (next.phoneConnected || next.strokes.length > 0) {
        setShowQr(false);
      }
      emitSavedSnapshot(next.roomId, next.strokes, next.paperStyle, next.aspectRatio);
    },
    [emitSavedSnapshot]
  );

  const startLiveSubscription = useCallback(
    (roomId: string, writeSecret: string) => {
      let wsConnected = false;

      const startHttpFallback = () => {
        if (sseRef.current || pollTimerRef.current !== null) return;
        // Prefer SSE stream; also backstop with gentle delta poll
        if (typeof EventSource !== 'undefined') {
          const sse = new EventSource(
            `/api/pad/rooms/${encodeURIComponent(roomId)}/stream?k=${encodeURIComponent(writeSecret)}`
          );
          sseRef.current = sse;
          sse.onmessage = (evt) => {
            try {
              const msg = JSON.parse(String(evt.data)) as PadServerMessage;
              if (msg.type === 'init') {
                applyServerState(msg.state);
              } else if (msg.type === 'presence') {
                setPhoneConnected(msg.phoneConnected);
                if (msg.phoneConnected) setShowQr(false);
              } else if (msg.type === 'event' && snapshotRef.current) {
                const updated = applyPadEventToSnapshot(
                  snapshotRef.current,
                  msg.event,
                  msg.seq,
                  msg.updatedAt
                );
                applyServerState(updated);
              }
            } catch {
              // ignore
            }
          };
          sse.onerror = () => {
            sse.close();
            sseRef.current = null;
          };
        }

        pollTimerRef.current = window.setInterval(async () => {
          if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) return;
          try {
            const sinceSeq = snapshotRef.current?.seq ?? 0;
            const res = await fetch(
              `/api/pad/rooms/${encodeURIComponent(roomId)}?role=desktop&sinceSeq=${sinceSeq}&k=${encodeURIComponent(writeSecret)}`,
              { headers: { 'x-pad-key': writeSecret } }
            );
            if (!res.ok) return;
            const data = (await res.json()) as { state?: PadRoomSnapshot };
            if (data.state) {
              applyServerState(data.state);
            }
          } catch {
            // ignore transient network errors
          }
        }, 700);
      };

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${proto}//${window.location.host}/ws/pad?room=${encodeURIComponent(roomId)}&k=${encodeURIComponent(writeSecret)}&role=desktop`;
      try {
        const ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        ws.onopen = () => {
          wsConnected = true;
        };

        ws.onmessage = (evt) => {
          try {
            const msg = JSON.parse(String(evt.data)) as PadServerMessage;
            if (msg.type === 'init') {
              applyServerState(msg.state);
            } else if (msg.type === 'presence') {
              setPhoneConnected(msg.phoneConnected);
              if (msg.phoneConnected) setShowQr(false);
            } else if (msg.type === 'event' && snapshotRef.current) {
              const updated = applyPadEventToSnapshot(
                snapshotRef.current,
                msg.event,
                msg.seq,
                msg.updatedAt
              );
              applyServerState(updated);
            }
          } catch {
            // ignore
          }
        };

        ws.onclose = () => {
          wsRef.current = null;
          startHttpFallback();
        };

        ws.onerror = () => {
          if (!wsConnected) {
            startHttpFallback();
          }
        };
      } catch {
        startHttpFallback();
      }
    },
    [applyServerState]
  );

  const handleOpenAndPair = async () => {
    setPanelOpen(true);
    if (room) return;
    setCreating(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/pad/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          questionLabel: questionLabel?.slice(0, 120),
          paperStyle,
        }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setErrorMsg(data.error || 'تعذّر إنشاء جلسة الكتابة بالهاتف.');
        return;
      }
      const created = (await res.json()) as {
        roomId: string;
        writeSecret: string;
        state: PadRoomSnapshot;
      };
      const padUrl = `${window.location.origin}/#pad/${encodeURIComponent(
        created.roomId
      )}?k=${encodeURIComponent(created.writeSecret)}`;
      const qrDataUrl = await QRCode.toDataURL(padUrl, {
        width: 220,
        margin: 1,
        errorCorrectionLevel: 'M',
        color: { dark: '#14201A', light: '#FFFFFF' },
      });

      snapshotRef.current = created.state;
      setRoom({
        roomId: created.roomId,
        writeSecret: created.writeSecret,
        padUrl,
        qrDataUrl,
      });
      setShowQr(true);
      startLiveSubscription(created.roomId, created.writeSecret);
    } catch {
      setErrorMsg('تعذّر الاتصال بالخادم لإنشاء رمز QR.');
    } finally {
      setCreating(false);
    }
  };

  const sendDesktopEvent = async (event: PadClientEvent) => {
    if (!room) return;
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ event }));
    } else {
      await fetch(
        `/api/pad/rooms/${encodeURIComponent(room.roomId)}/events?k=${encodeURIComponent(
          room.writeSecret
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-pad-key': room.writeSecret },
          body: JSON.stringify({ role: 'desktop', event }),
        }
      ).catch(() => {});
    }
    if (snapshotRef.current) {
      const next = applyPadEventToSnapshot(snapshotRef.current, event);
      applyServerState(next);
    }
  };

  const handleClearFromDesktop = () => {
    if (room) {
      void sendDesktopEvent({ type: 'pad:clear' });
    } else {
      setStrokes([]);
      onChangeRef.current(null);
    }
  };

  const handleCopyLink = async () => {
    if (!room) return;
    try {
      await navigator.clipboard.writeText(room.padUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const hasSavedDrawing = strokes.length > 0 || Boolean(value?.pngDataUrl);

  return (
    <div dir="rtl" className="w-full space-y-3">
      {/* Primary Trigger Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            if (panelOpen) {
              setPanelOpen(false);
            } else {
              void handleOpenAndPair();
            }
          }}
          className={`inline-flex min-h-[42px] items-center gap-2 rounded-lg border px-3.5 py-2 text-[13.5px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F6F80] ${
            panelOpen || phoneConnected
              ? 'border-[#1F6F80] bg-[#EBE5DC] text-[#14201A]'
              : 'border-[#1F6F80] bg-white text-[#1F6F80] hover:bg-[#1F6F80] hover:text-white'
          }`}
        >
          <Smartphone className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>اكتب بهاتفك</span>
        </button>

        {hasSavedDrawing && !panelOpen && (
          <div className="flex items-center gap-2 text-[12.5px] text-[#228055] font-medium">
            <span>تم حفظ كتابة الهاتف مع إجابتك ({strokes.length || value?.strokes.length || 1} خط)</span>
            <button
              type="button"
              onClick={() => setPanelOpen(true)}
              className="underline text-[#1F6F80] hover:text-[#14201A]"
            >
              عرض
            </button>
          </div>
        )}
      </div>

      {/* Expanded Pairing + Live Mirror Workspace */}
      {panelOpen && (
        <div className="rounded-lg border border-[#DDD9D0] bg-white p-4 space-y-4">
          {/* Header Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DDD9D0] pb-3">
            <div className="flex flex-wrap items-center gap-2 text-[13px]">
              <span className="font-bold text-[#14201A]">لوح الكتابة بالهاتف</span>
              <span className="text-[#DDD9D0]" aria-hidden="true">
                ·
              </span>
              <span
                className={
                  phoneConnected ? 'font-semibold text-[#228055]' : 'text-[#5C655F]'
                }
              >
                {creating
                  ? 'جاري إنشاء رمز QR…'
                  : phoneConnected
                    ? 'الهاتف متصل — الكتابة تظهر مباشرة'
                    : 'بانتظار مسح رمز QR من هاتفك'}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {room && (
                <button
                  type="button"
                  onClick={() => setShowQr((prev) => !prev)}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[#DDD9D0] bg-[#FAF9F6] px-2.5 text-[12px] font-medium text-[#14201A] hover:bg-[#EBE5DC]"
                >
                  <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{showQr ? 'إخفاء QR' : 'إظهار QR'}</span>
                </button>
              )}

              {strokes.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearFromDesktop}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[#DDD9D0] bg-white px-2.5 text-[12px] font-medium text-[#C8372D] hover:bg-[#FAF9F6]"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>مسح</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setPanelOpen(false)}
                aria-label="طي لوح الهاتف"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#5C655F] hover:bg-[#EBE5DC] hover:text-[#14201A]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {errorMsg && (
            <p role="alert" className="text-[13px] font-medium text-[#C8372D]">
              {errorMsg}
            </p>
          )}

          {/* QR Code Pairing Block */}
          {room && showQr && (
            <div className="flex flex-col items-center gap-4 border-b border-[#DDD9D0] pb-4 sm:flex-row sm:items-start">
              <div className="shrink-0 rounded-lg border border-[#DDD9D0] bg-white p-2">
                <img
                  src={room.qrDataUrl}
                  alt="رمز QR لفتح لوح الكتابة على الهاتف"
                  width={compact ? 148 : 176}
                  height={compact ? 148 : 176}
                  className="block"
                />
              </div>

              <div className="flex-1 space-y-2.5 text-right">
                <h3 className="text-[15px] font-bold text-[#14201A]">
                  امسح الرمز بكاميرا هاتفك — بدون تطبيق ولا تسجيل دخول
                </h3>
                <ol className="space-y-1 text-[13.5px] leading-[1.7] text-[#5C655F]">
                  <li>1. وجّه كاميرا الهاتف نحو الرمز وافتح الرابط الظاهر.</li>
                  <li>2. اكتب خطوات الحل أو ارسم الشكل بإصبعك أو القلم على شاشة الهاتف.</li>
                  <li>3. يظهر كل ما تكتبه هنا فوراً ويُحفظ تلقائياً مع إجابتك.</li>
                </ol>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void handleCopyLink()}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-[#DDD9D0] bg-[#FAF9F6] px-3 text-[12.5px] font-medium text-[#14201A] hover:bg-[#EBE5DC]"
                  >
                    {copiedLink ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#228055]" aria-hidden="true" />
                        <span>تم نسخ الرابط</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 text-[#5C655F]" aria-hidden="true" />
                        <span>نسخ رابط اللوح</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      disconnectRoom();
                      void handleOpenAndPair();
                    }}
                    className="min-h-[36px] px-2 text-[12.5px] text-[#5C655F] hover:text-[#14201A]"
                  >
                    توليد رمز جديد
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Live Mirror Canvas — Exact Phone Proportions */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[12px] text-[#5C655F]">
              <span>معاينة مباشرة لورقة الهاتف</span>
              <span className="tabular-nums">
                {strokes.length > 0 ? `${strokes.length} خط محفوظ مع الإجابة` : 'بانتظار الكتابة…'}
              </span>
            </div>

            <div className="flex justify-center rounded-lg border border-[#DDD9D0] bg-[#FAF9F6] p-2">
              <div
                className="relative w-full overflow-hidden rounded border border-[#DDD9D0] bg-white"
                style={{
                  aspectRatio: String(clampAspectRatio(aspectRatio)),
                  maxHeight: compact ? '280px' : '380px',
                  maxWidth: `${Math.round((compact ? 280 : 380) * clampAspectRatio(aspectRatio))}px`,
                }}
              >
                <canvas
                  ref={mirrorCanvasRef}
                  className="block h-full w-full"
                  aria-label="المعاينة المباشرة لما يكتبه التلميذ على الهاتف"
                />
                {strokes.length === 0 && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4 text-center text-[13px] text-[#5C655F]">
                    {phoneConnected
                      ? 'الهاتف متصل — ابدأ بالكتابة على شاشة الهاتف الآن'
                      : 'سيظهر خط يدك هنا مباشرة بمجرد المسح والكتابة'}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

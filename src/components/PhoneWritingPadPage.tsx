import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Eraser, Grid3X3, Pen, RotateCcw, Trash2 } from 'lucide-react';
import {
  PAD_INK_COLORS,
  applyPadEventToSnapshot,
  clamp01,
  clampAspectRatio,
  generatePadStrokeId,
  isValidPadRoomId,
  isValidPadSecret,
  renderPadStrokesToCanvas,
  type PadClientEvent,
  type PadInkColor,
  type PadPaperStyle,
  type PadPoint,
  type PadRoomSnapshot,
  type PadServerMessage,
  type PadStroke,
  type PadTool,
} from '../lib/phonePadProtocol';

export interface PhoneWritingPadPageProps {
  roomId: string;
  writeSecret: string;
}

const PEN_WIDTHS = [
  { label: 'رفيع', width: 2.4 },
  { label: 'متوسط', width: 4.2 },
  { label: 'عريض', width: 7.2 },
] as const;

const PAPER_CYCLE: ReadonlyArray<{ id: PadPaperStyle; label: string }> = [
  { id: 'ruled', label: 'سطور' },
  { id: 'grid', label: 'مربعات' },
  { id: 'blank', label: 'أبيض' },
];

type SyncState = 'connecting' | 'connected' | 'reconnecting' | 'expired';

export const PhoneWritingPadPage: React.FC<PhoneWritingPadPageProps> = ({
  roomId,
  writeSecret,
}) => {
  const validParams = isValidPadRoomId(roomId) && isValidPadSecret(writeSecret);

  const [syncState, setSyncState] = useState<SyncState>(validParams ? 'connecting' : 'expired');
  const [desktopConnected, setDesktopConnected] = useState(false);
  const [questionLabel, setQuestionLabel] = useState<string>('');
  const [strokes, setStrokes] = useState<PadStroke[]>([]);
  const [paperStyle, setPaperStyle] = useState<PadPaperStyle>('ruled');
  const [tool, setTool] = useState<PadTool>('pen');
  const [inkColor, setInkColor] = useState<PadInkColor>('#14201A');
  const [widthIdx, setWidthIdx] = useState<number>(1);
  const [confirmClear, setConfirmClear] = useState(false);

  const canvasWrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const strokesRef = useRef<PadStroke[]>([]);
  const paperRef = useRef<PadPaperStyle>('ruled');
  const snapshotRef = useRef<PadRoomSnapshot | null>(null);

  // Active pointer stroke state
  const activePointerIdRef = useRef<number | null>(null);
  const activeStrokeRef = useRef<PadStroke | null>(null);
  const pendingPointsRef = useRef<PadPoint[]>([]);
  const flushTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  // Transport state (WebSocket primary + HTTP POST fallback queue)
  const wsRef = useRef<WebSocket | null>(null);
  const httpQueueRef = useRef<PadClientEvent[]>([]);
  const httpFlushingRef = useRef(false);
  const lastReportedAspectRef = useRef<number>(0);

  strokesRef.current = strokes;
  paperRef.current = paperStyle;

  const scheduleRedraw = useCallback(() => {
    if (rafRef.current !== null) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const all = activeStrokeRef.current
        ? [...strokesRef.current, activeStrokeRef.current]
        : strokesRef.current;
      renderPadStrokesToCanvas(canvas, all, paperRef.current);
    });
  }, []);

  const flushHttpQueue = useCallback(async () => {
    if (httpFlushingRef.current || httpQueueRef.current.length === 0) return;
    httpFlushingRef.current = true;
    try {
      while (httpQueueRef.current.length > 0) {
        const batch = httpQueueRef.current.splice(0, 12);
        const res = await fetch(
          `/api/pad/rooms/${encodeURIComponent(roomId)}/events?k=${encodeURIComponent(writeSecret)}`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-pad-key': writeSecret,
            },
            body: JSON.stringify({ role: 'phone', events: batch }),
          }
        );
        if (res.status === 404) {
          setSyncState('expired');
          httpQueueRef.current = [];
          return;
        }
        if (res.ok) {
          setSyncState('connected');
        }
      }
    } catch {
      // Keep retrying on next draw/reconnect
    } finally {
      httpFlushingRef.current = false;
    }
  }, [roomId, writeSecret]);

  const sendPadEvent = useCallback(
    (event: PadClientEvent) => {
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(JSON.stringify({ event }));
          return;
        } catch {
          // Fall through to HTTP queue
        }
      }
      httpQueueRef.current.push(event);
      void flushHttpQueue();
    },
    [flushHttpQueue]
  );

  // Report canvas aspect ratio so desktop mirror preserves exact proportions
  const reportAspectRatio = useCallback(() => {
    const wrap = canvasWrapRef.current;
    if (!wrap) return;
    const w = wrap.clientWidth;
    const h = wrap.clientHeight;
    if (w < 60 || h < 60) return;
    const ratio = clampAspectRatio(w / h);
    if (Math.abs(ratio - lastReportedAspectRef.current) > 0.03) {
      lastReportedAspectRef.current = ratio;
      sendPadEvent({ type: 'pad:aspect', aspectRatio: ratio });
    }
  }, [sendPadEvent]);

  // Initial room fetch + WebSocket connection with automatic reconnect
  useEffect(() => {
    if (!validParams) return;
    let cancelled = false;
    let reconnectTimer: number | null = null;
    let heartbeatTimer: number | null = null;

    const loadInitial = async () => {
      try {
        const res = await fetch(
          `/api/pad/rooms/${encodeURIComponent(roomId)}?role=phone&k=${encodeURIComponent(writeSecret)}`,
          { headers: { 'x-pad-key': writeSecret } }
        );
        if (cancelled) return;
        if (res.status === 404) {
          setSyncState('expired');
          return;
        }
        if (res.ok) {
          const data = (await res.json()) as { state?: PadRoomSnapshot };
          if (data.state) {
            snapshotRef.current = data.state;
            setStrokes(data.state.strokes);
            setPaperStyle(data.state.paperStyle);
            setDesktopConnected(data.state.desktopConnected);
            if (data.state.questionLabel) setQuestionLabel(data.state.questionLabel);
            setSyncState('connected');
            scheduleRedraw();
          }
        }
      } catch {
        // Retry via WS/HTTP
      }
    };

    const connectWs = () => {
      if (cancelled) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${proto}//${window.location.host}/ws/pad?room=${encodeURIComponent(roomId)}&k=${encodeURIComponent(writeSecret)}&role=phone`;
      let ws: WebSocket;
      try {
        ws = new WebSocket(url);
      } catch {
        return;
      }
      wsRef.current = ws;

      ws.onopen = () => {
        if (cancelled) {
          ws.close();
          return;
        }
        setSyncState('connected');
        reportAspectRatio();
        // Flush any events buffered while offline
        if (httpQueueRef.current.length > 0) {
          const pending = httpQueueRef.current.splice(0, httpQueueRef.current.length);
          for (const ev of pending) {
            ws.send(JSON.stringify({ event: ev }));
          }
        }
        if (heartbeatTimer) window.clearInterval(heartbeatTimer);
        heartbeatTimer = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping' }));
          }
        }, 18_000);
      };

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(String(evt.data)) as PadServerMessage;
          if (msg.type === 'init') {
            snapshotRef.current = msg.state;
            setStrokes(msg.state.strokes);
            setPaperStyle(msg.state.paperStyle);
            setDesktopConnected(msg.state.desktopConnected);
            if (msg.state.questionLabel) setQuestionLabel(msg.state.questionLabel);
            scheduleRedraw();
          } else if (msg.type === 'presence') {
            setDesktopConnected(msg.desktopConnected);
          } else if (msg.type === 'event' && snapshotRef.current) {
            const next = applyPadEventToSnapshot(
              snapshotRef.current,
              msg.event,
              msg.seq,
              msg.updatedAt
            );
            snapshotRef.current = next;
            setStrokes(next.strokes);
            setPaperStyle(next.paperStyle);
            scheduleRedraw();
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = (ev) => {
        if (heartbeatTimer) {
          window.clearInterval(heartbeatTimer);
          heartbeatTimer = null;
        }
        wsRef.current = null;
        if (cancelled) return;
        if (ev.code === 1000 && ev.reason === 'room_expired') {
          setSyncState('expired');
          return;
        }
        setSyncState('reconnecting');
        reconnectTimer = window.setTimeout(connectWs, 1800);
      };

      ws.onerror = () => {
        // onclose will trigger reconnect; HTTP fallback still delivers strokes immediately
      };
    };

    void loadInitial();
    connectWs();

    return () => {
      cancelled = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (heartbeatTimer) window.clearInterval(heartbeatTimer);
      if (flushTimerRef.current) window.clearTimeout(flushTimerRef.current);
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {
          // ignore
        }
        wsRef.current = null;
      }
    };
  }, [validParams, roomId, writeSecret, reportAspectRatio, scheduleRedraw]);

  // Resize observer to keep canvas crisp on portrait/landscape changes
  useEffect(() => {
    const wrap = canvasWrapRef.current;
    if (!wrap) return;
    const ro = new ResizeObserver(() => {
      scheduleRedraw();
      reportAspectRatio();
    });
    ro.observe(wrap);
    scheduleRedraw();
    return () => ro.disconnect();
  }, [scheduleRedraw, reportAspectRatio]);

  useEffect(() => {
    scheduleRedraw();
  }, [strokes, paperStyle, scheduleRedraw]);

  const flushActivePoints = useCallback(() => {
    if (flushTimerRef.current !== null) {
      window.clearTimeout(flushTimerRef.current);
      flushTimerRef.current = null;
    }
    const stroke = activeStrokeRef.current;
    if (!stroke || pendingPointsRef.current.length === 0) return;
    const pts = pendingPointsRef.current.splice(0, pendingPointsRef.current.length);
    sendPadEvent({
      type: 'stroke:append_points',
      strokeId: stroke.id,
      tool: stroke.tool,
      color: stroke.color,
      width: stroke.width,
      points: pts,
    });
  }, [sendPadEvent]);

  const pointFromPointerEvent = (e: React.PointerEvent<HTMLCanvasElement> | PointerEvent): PadPoint | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: clamp01((e.clientX - rect.left) / rect.width),
      y: clamp01((e.clientY - rect.top) / rect.height),
      p: typeof e.pressure === 'number' && e.pressure > 0 ? Math.min(1.5, Math.max(0.2, e.pressure)) : 0.6,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (syncState === 'expired') return;
    if (activePointerIdRef.current !== null) return;
    e.preventDefault();
    setConfirmClear(false);

    const pt = pointFromPointerEvent(e);
    if (!pt) return;

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unavailable
    }

    const baseWidth = tool === 'eraser' ? 16 : PEN_WIDTHS[widthIdx].width;
    const stroke: PadStroke = {
      id: generatePadStrokeId(),
      tool,
      color: inkColor,
      width: baseWidth,
      points: [pt],
    };
    activePointerIdRef.current = e.pointerId;
    activeStrokeRef.current = stroke;
    pendingPointsRef.current = [pt];
    scheduleRedraw();

    if (flushTimerRef.current === null) {
      flushTimerRef.current = window.setTimeout(flushActivePoints, 45);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== e.pointerId || !activeStrokeRef.current) return;
    e.preventDefault();

    const nativeEvt = e.nativeEvent as PointerEvent & { getCoalescedEvents?: () => PointerEvent[] };
    const samples =
      typeof nativeEvt.getCoalescedEvents === 'function'
        ? nativeEvt.getCoalescedEvents()
        : [nativeEvt];

    let added = false;
    const stroke = activeStrokeRef.current;
    for (const sample of samples) {
      const pt = pointFromPointerEvent(sample);
      if (!pt) continue;
      const last = stroke.points[stroke.points.length - 1];
      const dx = pt.x - last.x;
      const dy = pt.y - last.y;
      if (dx * dx + dy * dy < 0.000004) continue; // skip sub-pixel jitter
      if (stroke.points.length < 1190) {
        stroke.points.push(pt);
        pendingPointsRef.current.push(pt);
        added = true;
      }
    }

    if (added) {
      scheduleRedraw();
      if (pendingPointsRef.current.length >= 8) {
        flushActivePoints();
      } else if (flushTimerRef.current === null) {
        flushTimerRef.current = window.setTimeout(flushActivePoints, 45);
      }
    }
  };

  const finishStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== e.pointerId || !activeStrokeRef.current) return;
    e.preventDefault();
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (flushTimerRef.current !== null) {
      window.clearTimeout(flushTimerRef.current);
      flushTimerRef.current = null;
    }

    const finished = activeStrokeRef.current;
    activePointerIdRef.current = null;
    activeStrokeRef.current = null;
    pendingPointsRef.current = [];

    setStrokes((prev) => [...prev, finished]);
    sendPadEvent({ type: 'stroke:upsert', stroke: finished });
    scheduleRedraw();
  };

  const handleUndo = () => {
    if (strokesRef.current.length === 0) return;
    const last = strokesRef.current[strokesRef.current.length - 1];
    setStrokes((prev) => prev.slice(0, -1));
    sendPadEvent({ type: 'stroke:delete', strokeId: last.id });
  };

  const handleClearAll = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    setConfirmClear(false);
    setStrokes([]);
    sendPadEvent({ type: 'pad:clear' });
  };

  const handleCyclePaper = () => {
    const idx = PAPER_CYCLE.findIndex((p) => p.id === paperStyle);
    const next = PAPER_CYCLE[(idx + 1) % PAPER_CYCLE.length].id;
    setPaperStyle(next);
    sendPadEvent({ type: 'pad:paper', paperStyle: next });
  };

  const handleCycleWidth = () => {
    setTool('pen');
    setWidthIdx((prev) => (prev + 1) % PEN_WIDTHS.length);
  };

  if (syncState === 'expired') {
    return (
      <div
        dir="rtl"
        className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#FAF9F6] px-6 text-center text-[#14201A]"
        style={{ fontFamily: "'IBM Plex Sans Arabic', system-ui, sans-serif" }}
      >
        <div className="max-w-sm space-y-3 rounded-lg border border-[#DDD9D0] bg-white p-6">
          <p dir="ltr" className="inline-flex items-center gap-1.5 text-[18px] font-bold tracking-[4px]">
            <span>QED</span>
            <span className="inline-block h-[11px] w-[11px] bg-[#C8372D]" aria-hidden="true" />
          </p>
          <h1 className="text-[18px] font-bold">انتهت جلسة لوح الكتابة</h1>
          <p className="text-[14px] leading-[1.7] text-[#5C655F]">
            ارجع إلى شاشة الحاسوب واضغط على «اكتب بهاتفك» لإنشاء رمز QR جديد.
          </p>
        </div>
      </div>
    );
  }

  const currentPaperLabel = PAPER_CYCLE.find((p) => p.id === paperStyle)?.label ?? 'سطور';

  return (
    <div
      dir="rtl"
      className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#FAF9F6] text-[#14201A] select-none"
      style={{
        fontFamily: "'IBM Plex Sans Arabic', system-ui, sans-serif",
        overscrollBehavior: 'none',
      }}
    >
      {/* Compact 44px Top Header */}
      <header className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-[#DDD9D0] bg-[#FAF9F6] px-3">
        <div className="flex items-center gap-2 min-w-0">
          <span
            dir="ltr"
            className="inline-flex items-center gap-1 text-[15px] font-bold tracking-[3px] text-[#14201A] shrink-0"
          >
            <span>QED</span>
            <span className="inline-block h-[9px] w-[9px] bg-[#C8372D]" aria-hidden="true" />
          </span>
          {questionLabel && (
            <>
              <span className="text-[#DDD9D0]" aria-hidden="true">
                ·
              </span>
              <span className="truncate text-[12px] font-medium text-[#5C655F]">
                {questionLabel}
              </span>
            </>
          )}
        </div>

        <span
          className={`shrink-0 text-[12px] font-semibold ${
            syncState === 'connected' && desktopConnected
              ? 'text-[#228055]'
              : syncState === 'connected'
                ? 'text-[#1F6F80]'
                : 'text-[#5C655F]'
          }`}
        >
          {syncState === 'connected' && desktopConnected
            ? 'متصل بالحاسوب'
            : syncState === 'connected'
              ? 'جاهز للمزامنة'
              : 'جاري الاتصال…'}
        </span>
      </header>

      {/* Full-Bleed Touch Drawing Paper (~86% of phone viewport) */}
      <div
        ref={canvasWrapRef}
        className="relative flex-1 w-full overflow-hidden bg-white"
        style={{ touchAction: 'none' }}
      >
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
          className="block h-full w-full cursor-crosshair"
          style={{ touchAction: 'none' }}
          aria-label="لوح الكتابة والرسم بالهاتف"
        />
        {strokes.length === 0 && !activeStrokeRef.current && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6 text-center">
            <p className="text-[15px] font-medium text-[#5C655F]/70">
              اكتب خطواتك أو ارسم هنا — سيظهر حلك مباشرة على شاشة الحاسوب
            </p>
          </div>
        )}
      </div>

      {/* Bottom Thumb-Zone Toolbar (compact 58px, >= 44px touch targets) */}
      <footer className="flex shrink-0 items-center justify-between gap-1.5 border-t border-[#DDD9D0] bg-[#FAF9F6] px-2 py-1.5">
        {/* Pen & Eraser */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setTool('pen')}
            aria-label="قلم"
            aria-pressed={tool === 'pen'}
            className={`flex h-11 w-11 items-center justify-center rounded-lg border transition-colors ${
              tool === 'pen'
                ? 'border-[#1F6F80] bg-[#1F6F80] text-white'
                : 'border-[#DDD9D0] bg-white text-[#14201A]'
            }`}
          >
            <Pen className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setTool('eraser')}
            aria-label="ممحاة"
            aria-pressed={tool === 'eraser'}
            className={`flex h-11 w-11 items-center justify-center rounded-lg border transition-colors ${
              tool === 'eraser'
                ? 'border-[#1F6F80] bg-[#1F6F80] text-white'
                : 'border-[#DDD9D0] bg-white text-[#14201A]'
            }`}
          >
            <Eraser className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* 4 Pen Inks + Width */}
        <div className="flex items-center gap-1">
          {PAD_INK_COLORS.map((c) => {
            const active = tool === 'pen' && inkColor === c;
            return (
              <button
                key={c}
                type="button"
                onClick={() => {
                  setTool('pen');
                  setInkColor(c);
                }}
                aria-label={`لون ${c}`}
                aria-pressed={active}
                className={`flex h-11 w-9 items-center justify-center rounded-lg border ${
                  active ? 'border-[#1F6F80] bg-[#EBE5DC]' : 'border-transparent'
                }`}
              >
                <span
                  className="block h-5 w-5 rounded-full border border-black/15"
                  style={{ backgroundColor: c }}
                />
              </button>
            );
          })}

          <button
            type="button"
            onClick={handleCycleWidth}
            title="سمك القلم"
            className="flex h-11 min-w-[44px] items-center justify-center rounded-lg border border-[#DDD9D0] bg-white px-2 text-[12px] font-semibold text-[#14201A]"
          >
            {PEN_WIDTHS[widthIdx].label}
          </button>
        </div>

        {/* Paper style, Undo, Clear */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleCyclePaper}
            title="نوع الورقة"
            className="flex h-11 items-center gap-1 rounded-lg border border-[#DDD9D0] bg-white px-2.5 text-[12px] font-semibold text-[#14201A]"
          >
            <Grid3X3 className="h-3.5 w-3.5 text-[#5C655F]" aria-hidden="true" />
            <span className="hidden xs:inline sm:inline">{currentPaperLabel}</span>
          </button>

          <button
            type="button"
            onClick={handleUndo}
            disabled={strokes.length === 0}
            aria-label="تراجع"
            className="flex h-11 w-11 items-center justify-center rounded-lg border border-[#DDD9D0] bg-white text-[#14201A] disabled:opacity-40"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={handleClearAll}
            disabled={strokes.length === 0}
            aria-label={confirmClear ? 'تأكيد المسح' : 'مسح الكل'}
            className={`flex h-11 items-center justify-center rounded-lg border px-2.5 text-[12px] font-semibold transition-colors disabled:opacity-40 ${
              confirmClear
                ? 'border-[#C8372D] bg-[#C8372D] text-white'
                : 'border-[#DDD9D0] bg-white text-[#C8372D]'
            }`}
          >
            {confirmClear ? <span>تأكيد؟</span> : <Trash2 className="h-4 w-4" aria-hidden="true" />}
          </button>
        </div>
      </footer>
    </div>
  );
};

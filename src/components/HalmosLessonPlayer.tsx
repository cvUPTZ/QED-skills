import React, { useEffect, useMemo, useState } from 'react';
import { Check, Maximize2, PlayCircle, X } from 'lucide-react';

interface HalmosLessonSpec {
  u?: number;
  d?: string;
  dur?: number;
  stampAt?: number;
  t?: string;
  m?: string;
  caps?: Array<[number, number, string]>;
}

interface HalmosRuntimeBundle {
  SPECS_HALMOS: Record<string, HalmosLessonSpec>;
  HALMOS_ENGINE_SRC: string;
  HALMOS_PLAYER_CSS: string;
}

declare global {
  interface Window {
    QED_HALMOS_RUNTIME?: HalmosRuntimeBundle;
  }
}

let runtimePromise: Promise<HalmosRuntimeBundle | null> | null = null;

function loadHalmosRuntime(): Promise<HalmosRuntimeBundle | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (window.QED_HALMOS_RUNTIME) return Promise.resolve(window.QED_HALMOS_RUNTIME);
  if (!runtimePromise) {
    runtimePromise = new Promise((resolve) => {
      const existing = document.querySelector<HTMLScriptElement>(
        'script[data-qed-halmos-runtime="1"]'
      );
      if (existing) {
        existing.addEventListener('load', () => resolve(window.QED_HALMOS_RUNTIME ?? null));
        existing.addEventListener('error', () => resolve(null));
        return;
      }
      const script = document.createElement('script');
      script.src = '/halmos-runtime.js';
      script.async = true;
      script.dataset.qedHalmosRuntime = '1';
      script.onload = () => resolve(window.QED_HALMOS_RUNTIME ?? null);
      script.onerror = () => resolve(null);
      document.head.appendChild(script);
    });
  }
  return runtimePromise;
}

function buildLessonSrcDoc(
  bundle: HalmosRuntimeBundle,
  skillId: string,
  hideHeader: boolean
): string {
  const sp = bundle.SPECS_HALMOS[skillId];
  if (!sp) return '';
  const spJson = JSON.stringify(sp).replace(/<\//g, '<\\/');
  const idJson = JSON.stringify(skillId);
  const autoH = `(function(){const m=document.getElementById("m"),send=()=>{const h=Math.ceil(m.getBoundingClientRect().height);if(h>120)try{parent.postMessage({qed:"lesson-height",skill:${idJson},h},"*")}catch(_){}};if(window.ResizeObserver)new ResizeObserver(send).observe(m);addEventListener("load",send);setTimeout(send,80);setTimeout(send,340);})();`;

  return (
    '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Aref+Ruqaa:wght@700&family=IBM+Plex+Mono:wght@700&family=IBM+Plex+Sans+Arabic:wght@500;700;800&display=swap">' +
    '<style>html,body{margin:0;padding:0;background:#F7F2E4;overflow:hidden;font-family:"IBM Plex Sans Arabic",system-ui,sans-serif}#m{width:100%}' +
    bundle.HALMOS_PLAYER_CSS +
    '</style></head><body><div id="m"></div><script>' +
    bundle.HALMOS_ENGINE_SRC +
    '\ninitHalmosPlayer(document.getElementById("m"),' +
    spJson +
    ',' +
    idJson +
    ',{hideHeader:' +
    (hideHeader ? 'true' : 'false') +
    '});\n' +
    autoH +
    '</script></body></html>'
  );
}

interface HalmosLessonPlayerProps {
  skillId: string;
  skillName: string;
  isStamped?: boolean;
  onToggleStamp?: (skillId: string) => void;
}

export const HalmosLessonPlayer: React.FC<HalmosLessonPlayerProps> = ({
  skillId,
  skillName,
  isStamped = false,
  onToggleStamp,
}) => {
  const [bundle, setBundle] = useState<HalmosRuntimeBundle | null>(
    () => (typeof window !== 'undefined' ? window.QED_HALMOS_RUNTIME ?? null : null)
  );
  const [loading, setLoading] = useState<boolean>(!bundle);
  const [iframeHeight, setIframeHeight] = useState<number>(306);
  const [expanded, setExpanded] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    if (!bundle) {
      setLoading(true);
      loadHalmosRuntime().then((loaded) => {
        if (!active) return;
        setBundle(loaded);
        setLoading(false);
      });
    }
    return () => {
      active = false;
    };
  }, [bundle]);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (
        e.data &&
        typeof e.data === 'object' &&
        e.data.qed === 'lesson-height' &&
        e.data.skill === skillId &&
        typeof e.data.h === 'number' &&
        e.data.h > 140
      ) {
        setIframeHeight(Math.min(540, Math.max(240, e.data.h)));
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [skillId]);

  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [expanded]);

  const spec = bundle?.SPECS_HALMOS?.[skillId] ?? null;

  const inlineSrcDoc = useMemo(() => {
    if (!bundle || !spec) return '';
    return buildLessonSrcDoc(bundle, skillId, true);
  }, [bundle, spec, skillId]);

  const fullSrcDoc = useMemo(() => {
    if (!expanded || !bundle || !spec) return '';
    return buildLessonSrcDoc(bundle, skillId, false);
  }, [expanded, bundle, spec, skillId]);

  if (loading) {
    return (
      <div className="rounded-md border border-[#E2DDD2] bg-[#F7F2E4] px-3 py-5 text-center text-xs text-[#64606E] dark:border-[#242C40] dark:bg-[#0D1322] dark:text-[#94A3B8]">
        جارٍ تحميل درس كرّاس هالموس المرئي ({skillId})…
      </div>
    );
  }

  if (!spec || !inlineSrcDoc) {
    return null;
  }

  return (
    <>
      <div className="overflow-hidden rounded-md border border-[#231F1B] bg-[#F7F2E4] dark:border-[#3A435C]">
        {/* Crisp Cahier Lesson Bar */}
        <div className="flex items-center justify-between gap-2 border-b border-[#231F1B]/25 bg-[#EAE1CE] px-3 py-1.5 text-[11px] font-bold text-[#231F1B] dark:border-[#242C40] dark:bg-[#171D2E] dark:text-[#F3F4F6]">
          <div className="flex items-center gap-1.5 min-w-0">
            <PlayCircle className="h-3.5 w-3.5 shrink-0 text-[#B83B28]" />
            <span className="truncate">كرّاس هالموس المرئي</span>
            {spec.dur ? (
              <span dir="ltr" className="font-mono-math text-[10px] text-[#64606E] dark:text-[#94A3B8]">
                {spec.dur}s
              </span>
            ) : null}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {onToggleStamp && (
              <button
                type="button"
                onClick={() => onToggleStamp(skillId)}
                className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold transition-colors ${
                  isStamped
                    ? 'bg-[#146C43] text-white'
                    : 'border border-[#231F1B]/30 bg-[#FAF8F3] text-[#231F1B] hover:border-[#6C22A6] dark:border-[#2A3348] dark:bg-[#111624] dark:text-[#E6E9F0]'
                }`}
                title="تأشير بختم هالموس QED ∎"
              >
                {isStamped ? <Check className="h-3 w-3" /> : <span>∎</span>}
                <span>{isStamped ? 'مختومة' : 'ختم ∎'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setExpanded(true)}
              className="inline-flex h-6 w-6 items-center justify-center rounded border border-[#231F1B]/25 bg-[#FAF8F3] text-[#231F1B] hover:border-[#6C22A6] dark:border-[#2A3348] dark:bg-[#111624] dark:text-[#E6E9F0]"
              title="عرض الدرس في وضع السبورة الكامل"
              aria-label="تكبير درس هالموس"
            >
              <Maximize2 className="h-3 w-3" />
            </button>
          </div>
        </div>

        {/* Sandboxed Self-Contained Animated SVG Player */}
        <iframe
          key={`halmos-inline-${skillId}`}
          title={`درس هالموس المرئي: ${skillName}`}
          sandbox="allow-scripts"
          allowFullScreen
          srcDoc={inlineSrcDoc}
          style={{ height: `${iframeHeight}px` }}
          className="block w-full border-0 bg-[#F7F2E4]"
        />
      </div>

      {/* Full-Screen Classroom Board Modal */}
      {expanded && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-[#FAF8F3] dark:bg-[#0A0E1A]"
          role="dialog"
          aria-label={`درس كرّاس هالموس: ${skillName}`}
        >
          <div className="flex items-center justify-between gap-3 border-b border-[#E2DDD2] bg-[#FFFFFF] px-5 py-3 dark:border-[#242C40] dark:bg-[#111624]">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                dir="ltr"
                className="font-mono-math rounded bg-[#6C22A6] px-2 py-0.5 text-xs font-bold text-white"
              >
                {skillId}
              </span>
              <h3 className="truncate text-sm font-bold text-[#17161B] dark:text-[#F3F4F6]">
                كرّاس هالموس المرئي — {skillName}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setExpanded(false)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#E2DDD2] bg-[#FAF8F3] px-3 py-1.5 text-xs font-bold text-[#17161B] hover:border-[#B42318] hover:text-[#B42318] dark:border-[#242C40] dark:bg-[#0D1322] dark:text-[#F3F4F6]"
            >
              <X className="h-3.5 w-3.5" />
              <span>إغلاق</span>
            </button>
          </div>
          <div className="flex flex-1 items-center justify-center overflow-auto p-4 sm:p-6">
            <div className="w-full max-w-5xl overflow-hidden rounded-md border border-[#231F1B] bg-[#F7F2E4]">
              <iframe
                key={`halmos-full-${skillId}`}
                title={`درس هالموس الكامل: ${skillName}`}
                sandbox="allow-scripts"
                allowFullScreen
                srcDoc={fullSrcDoc}
                className="block aspect-[16/10] w-full border-0 bg-[#F7F2E4]"
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
};

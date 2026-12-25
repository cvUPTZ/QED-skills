import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Contrast,
  KeyRound,
  Lock,
  LogOut,
  PanelRightClose,
  PanelRightOpen,
  Printer,
  Search,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Textbook4AMProbesPanel } from './Textbook4AMProbesPanel';
import {
  normalizeTextbookPageId,
  TEXTBOOK_4AM_CHAPTERS,
  Textbook4AMChapter,
} from '../lib/textbook4amMap';
import {
  buildChapterFragment,
  clearTextbookChapterCache,
  loadChapterBundle,
  prefetchTextbookChapter,
  resolveChapterNumForPage,
  searchFullTextbook,
  TextbookAccessDeniedError,
  TextbookSearchResult,
} from '../lib/textbook4amLoader';

interface TextbookAccessState {
  checked: boolean;
  authorized: boolean;
  role: 'admin' | 'teacher' | 'none';
  teacherName?: string;
  allowedChapters: number[] | null;
  scopes?: Array<'textbook_4am' | 'diagnostic'>;
  expiresAt?: string | null;
  reason?: string;
}

export interface Textbook4AMActionPayload {
  action: 'diagnostic' | 'decortiqueur' | 'skill-map';
  skillId?: string;
  track?: string;
  unit?: number;
}

export interface Textbook4AMViewerProps {
  initialPageId?: string;
  darkMode: boolean;
  onToggleDark?: () => void;
  onBack?: () => void;
  backLabel?: string;
  onStartDiagnostic?: (trackId?: string) => void;
  onTextbookAction?: (payload: Textbook4AMActionPayload) => void;
  embeddedInStudio?: boolean;
}

export const Textbook4AMViewer: React.FC<Textbook4AMViewerProps> = ({
  initialPageId,
  darkMode,
  onToggleDark,
  onBack,
  backLabel = 'العودة',
  onStartDiagnostic,
  onTextbookAction,
  embeddedInStudio = false,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const shadowHostRef = useRef<HTMLDivElement | null>(null);
  const shadowRootRef = useRef<ShadowRoot | null>(null);
  const tbRootRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLElement | null>(null);
  const renderedChapterRef = useRef<number>(-1);
  const observerRef = useRef<IntersectionObserver | null>(null);

  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeChapterNum, setActiveChapterNum] = useState<number>(() =>
    resolveChapterNumForPage(initialPageId)
  );
  const [targetPageReq, setTargetPageReq] = useState<{
    pageId: string;
    pulse: boolean;
    seq: number;
  }>(() => ({
    pageId: normalizeTextbookPageId(initialPageId),
    pulse: false,
    seq: 0,
  }));
  const [currentPageId, setCurrentPageId] = useState<string>(() =>
    normalizeTextbookPageId(initialPageId)
  );
  const [currentPageLabel, setCurrentPageLabel] = useState<string>('الغلاف');
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1024 : false
  );
  const [tocOpen, setTocOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [stageWidth, setStageWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1024
  );
  const [zoomMode, setZoomMode] = useState<'fit' | number>('fit');
  const [qedLayerOn, setQedLayerOn] = useState<boolean>(true);
  const [compareOn, setCompareOn] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<'reader' | 'probes'>('reader');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchResults, setSearchResults] = useState<TextbookSearchResult[]>([]);

  // Track mobile viewport (< 1024px) for slide-over TOC drawer behavior
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 1023px)');
    const onChange = (e: MediaQueryListEvent | MediaQueryList) => {
      const mobile = e.matches;
      setIsMobile(mobile);
      if (mobile) setTocOpen(false);
    };
    onChange(mq);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Teacher / Admin Access Control State
  const [accessState, setAccessState] = useState<TextbookAccessState>({
    checked: embeddedInStudio,
    authorized: embeddedInStudio,
    role: embeddedInStudio ? 'admin' : 'none',
    allowedChapters: null,
  });
  const [accessCodeInput, setAccessCodeInput] = useState<string>('');
  const [unlockBusy, setUnlockBusy] = useState<boolean>(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);

  // Measure textbook scroll stage width for automatic A4 fit-to-width scaling on phones & tablets
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const updateWidth = () => {
      const w = el.clientWidth;
      if (w > 0) setStageWidth(w);
    };
    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, [accessState.authorized, viewMode]);

  const fitScale = useMemo(() => {
    // ONPS A4 page is 210mm (~794px). Fit cleanly inside viewport with 12px breathing room.
    if (!stageWidth || stageWidth >= 820) return 1;
    return Math.min(1, Math.max(0.36, (stageWidth - 12) / 794));
  }, [stageWidth]);

  const effectiveScale = zoomMode === 'fit' ? fitScale : zoomMode;

  const isChapterAllowed = useCallback(
    (chNum: number): boolean => {
      if (chNum === 0) return true;
      if (!accessState.allowedChapters) return true;
      return accessState.allowedChapters.includes(chNum);
    },
    [accessState.allowedChapters]
  );

  // Check teacher/admin access on mount + handle ?key=... invite links automatically
  useEffect(() => {
    if (embeddedInStudio) return;
    let cancelled = false;

    const checkAccess = async () => {
      const hashQuery = window.location.hash.includes('?')
        ? window.location.hash.split('?')[1]
        : '';
      const searchParams = new URLSearchParams(hashQuery || window.location.search);
      const urlKey = (searchParams.get('key') || searchParams.get('code') || '').trim();

      if (urlKey) {
        try {
          const unlockRes = await fetch('/api/textbook-4am/unlock', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify(
              urlKey.startsWith('tb4.') ? { inviteToken: urlKey } : { code: urlKey }
            ),
          });
          const data = (await unlockRes.json().catch(() => ({}))) as Partial<TextbookAccessState> & {
            error?: string;
          };
          // Strip ?key=... from URL cleanly
          const cleanHash = window.location.hash.split('?')[0] || '#textbook-4am';
          window.history.replaceState(null, '', cleanHash);

          if (!cancelled) {
            if (unlockRes.ok && data.authorized) {
              clearTextbookChapterCache();
              setAccessState({
                checked: true,
                authorized: true,
                role: data.role || 'teacher',
                teacherName: data.teacherName,
                allowedChapters: data.allowedChapters ?? null,
                expiresAt: data.expiresAt ?? null,
              });
              setUnlockError(null);
              return;
            }
            setUnlockError(data.error || 'رابط الدعوة غير صالح أو منتهي الصلاحية.');
          }
        } catch {
          if (!cancelled) {
            setUnlockError('تعذّر التحقق من رابط الدعوة حالياً.');
          }
        }
      }

      try {
        const res = await fetch('/api/textbook-4am/access-status', {
          credentials: 'same-origin',
        });
        const data = (await res.json().catch(() => ({}))) as Partial<TextbookAccessState>;
        if (!cancelled) {
          setAccessState({
            checked: true,
            authorized: Boolean(data.authorized),
            role: data.role || 'none',
            teacherName: data.teacherName,
            allowedChapters: data.allowedChapters ?? null,
            expiresAt: data.expiresAt ?? null,
            reason: data.reason,
          });
        }
      } catch {
        if (!cancelled) {
          setAccessState({
            checked: true,
            authorized: false,
            role: 'none',
            allowedChapters: null,
            reason: 'missing',
          });
        }
      }
    };

    void checkAccess();
    return () => {
      cancelled = true;
    };
  }, [embeddedInStudio]);

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = accessCodeInput.trim();
    if (!clean) {
      setUnlockError('يُرجى إدخال رمز الدخول.');
      return;
    }
    setUnlockBusy(true);
    setUnlockError(null);
    try {
      const res = await fetch('/api/textbook-4am/unlock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(
          clean.startsWith('tb4.') ? { inviteToken: clean } : { code: clean }
        ),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<TextbookAccessState> & {
        error?: string;
      };
      if (!res.ok || !data.authorized) {
        setUnlockError(data.error || 'رمز الدخول غير صحيح.');
        return;
      }
      clearTextbookChapterCache();
      renderedChapterRef.current = -1;
      setAccessCodeInput('');
      setAccessState({
        checked: true,
        authorized: true,
        role: data.role || 'teacher',
        teacherName: data.teacherName,
        allowedChapters: data.allowedChapters ?? null,
        scopes: data.scopes ?? ['textbook_4am'],
        expiresAt: data.expiresAt ?? null,
      });
    } catch {
      setUnlockError('تعذّر الاتصال بالخادم. أعد المحاولة بعد قليل.');
    } finally {
      setUnlockBusy(false);
    }
  };

  const handleTeacherLock = async () => {
    try {
      await fetch('/api/textbook-4am/lock', { method: 'POST', credentials: 'same-origin' });
    } catch {
      // ignore
    }
    clearTextbookChapterCache();
    renderedChapterRef.current = -1;
    setAccessState({
      checked: true,
      authorized: false,
      role: 'none',
      allowedChapters: null,
      reason: 'missing',
    });
  };

  const isTeacherOnly = !embeddedInStudio && accessState.role === 'teacher';
  const hasDiagnosticScope =
    embeddedInStudio ||
    accessState.role === 'admin' ||
    Boolean(accessState.scopes?.includes('diagnostic'));

  // Keep latest callbacks in refs for Shadow DOM click delegation
  const actionCallbacksRef = useRef({
    onTextbookAction,
    onStartDiagnostic,
    isTeacherOnly,
    hasDiagnosticScope,
  });
  useEffect(() => {
    actionCallbacksRef.current = {
      onTextbookAction,
      onStartDiagnostic,
      isTeacherOnly,
      hasDiagnosticScope,
    };
  }, [onTextbookAction, onStartDiagnostic, isTeacherOnly, hasDiagnosticScope]);

  const jumpToPage = useCallback((pageId: string, pulse = true) => {
    const normalized = normalizeTextbookPageId(pageId);
    const chNum = resolveChapterNumForPage(normalized);
    setCurrentPageId(normalized);
    setActiveChapterNum(chNum);
    setViewMode('reader');
    setTargetPageReq((prev) => ({ pageId: normalized, pulse, seq: prev.seq + 1 }));
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setTocOpen(false);
    }
  }, []);

  const jumpToChapter = useCallback((chNum: number) => {
    const pageId =
      chNum === 0
        ? 'page-cover'
        : TEXTBOOK_4AM_CHAPTERS.find((c) => c.chapterNumber === chNum)?.introPageId || 'page-p07';
    jumpToPage(pageId, false);
  }, [jumpToPage]);

  // Sync external initialPageId changes ONLY when the prop actually changes after mount
  const prevInitialPageIdRef = useRef<string | undefined>(initialPageId);
  useEffect(() => {
    if (!initialPageId || initialPageId === prevInitialPageIdRef.current) return;
    prevInitialPageIdRef.current = initialPageId;
    jumpToPage(initialPageId, true);
  }, [initialPageId, jumpToPage]);

  // Helper to scroll directly to an element inside the Shadow Root
  const scrollToShadowPage = useCallback((rawPageId: string, smooth: boolean, pulse: boolean) => {
    const root = shadowRootRef.current;
    const scroller = scrollContainerRef.current;
    if (!root || !scroller) return;

    const id = normalizeTextbookPageId(rawPageId);
    const target =
      root.getElementById(id) || root.getElementById(id.replace(/^page-p0/, 'page-p'));

    if (!target) {
      scroller.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' });
      return;
    }

    target.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
    const label = target.getAttribute('data-page-label') || id;
    setCurrentPageId(target.id);
    setCurrentPageLabel(label);

    if (pulse) {
      target.classList.remove('qed-highlight-pulse');
      void target.offsetWidth;
      target.classList.add('qed-highlight-pulse');
      window.setTimeout(() => target.classList.remove('qed-highlight-pulse'), 1800);
    }
  }, []);

  // Synchronously ensure isolated Shadow DOM host exists (never returns null once mounted)
  const ensureShadowDom = useCallback(() => {
    const host = shadowHostRef.current;
    if (!host) return null;

    const shadow = host.shadowRoot || host.attachShadow({ mode: 'open' });
    shadowRootRef.current = shadow;

    let tbRoot = shadow.querySelector('.tb-root') as HTMLDivElement | null;
    let stage = shadow.querySelector('.book-stage') as HTMLElement | null;

    if (!tbRoot || !stage) {
      shadow.replaceChildren();
      const styleEl = document.createElement('style');
      styleEl.setAttribute('data-tb-style', '1');
      shadow.appendChild(styleEl);

      tbRoot = document.createElement('div');
      tbRoot.className = 'tb-root qed-embedded show-qed-layer';
      tbRoot.setAttribute('dir', 'rtl');

      stage = document.createElement('main');
      stage.className = 'book-stage';
      tbRoot.appendChild(stage);
      shadow.appendChild(tbRoot);
    }

    tbRootRef.current = tbRoot;
    stageRef.current = stage;
    return { shadow, tbRoot, stage };
  }, []);

  // Attach delegated Shadow DOM click listener once
  useEffect(() => {
    const dom = ensureShadowDom();
    if (!dom) return;
    const { shadow } = dom;

    const handleShadowClick = (e: Event) => {
      const target = e.target as Element | null;
      if (!target || !target.closest) return;

      const navBtn = target.closest('button[data-nav-chapter]') as HTMLButtonElement | null;
      if (navBtn) {
        const nextCh = Number(navBtn.dataset.navChapter);
        if (!Number.isNaN(nextCh)) {
          jumpToChapter(nextCh);
        }
        return;
      }

      const pageLink = target.closest('a[href^="#page-"]') as HTMLAnchorElement | null;
      if (pageLink) {
        e.preventDefault();
        const href = pageLink.getAttribute('href');
        if (href) jumpToPage(href, true);
        return;
      }

      const qedLink = target.closest('a[data-qed-action]') as HTMLAnchorElement | null;
      if (qedLink) {
        e.preventDefault();
        const {
          onTextbookAction: onAct,
          onStartDiagnostic: onDiag,
          hasDiagnosticScope: canDiag,
        } = actionCallbacksRef.current;
        if (!canDiag) return;
        const rawAction = qedLink.getAttribute('data-qed-action') || 'diagnostic';
        const action: Textbook4AMActionPayload['action'] =
          rawAction === 'decortiqueur' || rawAction === 'skill-map' ? rawAction : 'diagnostic';
        const unitRaw = qedLink.getAttribute('data-unit');
        const payload: Textbook4AMActionPayload = {
          action,
          skillId: qedLink.getAttribute('data-skill-id') || undefined,
          track: qedLink.getAttribute('data-track') || '4AM',
          unit: unitRaw ? Number(unitRaw) : undefined,
        };
        if (onAct) {
          onAct(payload);
        } else if (onDiag) {
          onDiag(payload.track || '4AM');
        }
      }
    };

    shadow.addEventListener('click', handleShadowClick);
    return () => {
      shadow.removeEventListener('click', handleShadowClick);
      observerRef.current?.disconnect();
    };
  }, [ensureShadowDom, jumpToChapter, jumpToPage]);

  // Toggle QED layer, original-scan comparison, dark-mode desk & mobile responsive zoom on Shadow DOM root
  useEffect(() => {
    const tbRoot = tbRootRef.current;
    if (!tbRoot) return;
    const isDark = Boolean(darkMode || document.documentElement.classList.contains('dark'));
    tbRoot.classList.toggle('show-qed-layer', hasDiagnosticScope && qedLayerOn);
    tbRoot.classList.toggle('qa-compare', compareOn);
    tbRoot.style.setProperty('--desk-bg', isDark ? '#14171F' : '#E5E3DC');
    tbRoot.style.setProperty('--tb-zoom', String(effectiveScale));
    tbRoot.style.backgroundColor = isDark ? '#14171F' : '';
    if (stageRef.current) {
      stageRef.current.style.backgroundColor = isDark ? '#14171F' : '';
      stageRef.current.style.zoom = '';
      stageRef.current.style.padding =
        effectiveScale < 0.85 ? '10px 6px 76px' : '20px 12px 64px';
    }
  }, [qedLayerOn, compareOn, hasDiagnosticScope, darkMode, effectiveScale]);

  // Load single-request server-pre-rendered chapter directly into Shadow DOM
  useEffect(() => {
    if (!accessState.checked || !accessState.authorized) return;
    let cancelled = false;

    const loadAndRender = async () => {
      const dom = ensureShadowDom();
      if (!dom) {
        setLoading(false);
        return;
      }
      const { shadow, tbRoot, stage } = dom;
      const isDark = Boolean(darkMode || document.documentElement.classList.contains('dark'));
      tbRoot.classList.toggle('show-qed-layer', hasDiagnosticScope && qedLayerOn);
      tbRoot.classList.toggle('qa-compare', compareOn);
      tbRoot.style.setProperty('--desk-bg', isDark ? '#14171F' : '#E5E3DC');
      tbRoot.style.setProperty('--tb-zoom', String(effectiveScale));
      tbRoot.style.backgroundColor = isDark ? '#14171F' : '';
      stage.style.backgroundColor = isDark ? '#14171F' : '';
      stage.style.zoom = '';
      stage.style.padding =
        effectiveScale < 0.85 ? '10px 6px 76px' : '20px 12px 64px';

      // Fast path: already rendered this chapter — just scroll to requested page
      if (renderedChapterRef.current === activeChapterNum && stage.childNodes.length > 0) {
        setLoading(false);
        scrollToShadowPage(targetPageReq.pageId, true, targetPageReq.pulse);
        return;
      }

      setLoading(true);
      setLoadError(null);

      try {
        const { chapter, html, shadowCss, preRenderedMath } =
          await loadChapterBundle(activeChapterNum);
        if (cancelled) return;

        const styleEl = shadow.querySelector('style[data-tb-style="1"]');
        if (styleEl && !styleEl.textContent) {
          styleEl.textContent = shadowCss;
        }

        const fragment = buildChapterFragment(html, chapter.num, preRenderedMath);
        stage.replaceChildren(fragment);
        renderedChapterRef.current = chapter.num;
        setLoading(false);

        // Set up scroll observer for live page label updates
        observerRef.current?.disconnect();
        const scroller = scrollContainerRef.current;
        if (scroller && typeof IntersectionObserver !== 'undefined') {
          const spreads = stage.querySelectorAll('.page-spread');
          observerRef.current = new IntersectionObserver(
            (entries) => {
              let best: IntersectionObserverEntry | null = null;
              for (const entry of entries) {
                if (
                  entry.isIntersecting &&
                  (!best || entry.intersectionRatio > best.intersectionRatio)
                ) {
                  best = entry;
                }
              }
              if (best?.target?.id) {
                setCurrentPageId(best.target.id);
                setCurrentPageLabel(
                  best.target.getAttribute('data-page-label') || chapter.title
                );
              }
            },
            { root: scroller, threshold: [0.25, 0.55] }
          );
          spreads.forEach((sp) => observerRef.current?.observe(sp));
        }

        requestAnimationFrame(() => {
          if (!cancelled) {
            scrollToShadowPage(targetPageReq.pageId, false, targetPageReq.pulse);
          }
        });

        // Silently warm up next chapter if allowed
        if (chapter.num < 14 && isChapterAllowed(chapter.num + 1)) {
          window.setTimeout(() => prefetchTextbookChapter(chapter.num + 1), 250);
        }
      } catch (err) {
        if (!cancelled) {
          if (err instanceof TextbookAccessDeniedError) {
            if (err.reason === 'chapter_locked') {
              setLoadError(err.message);
              setLoading(false);
              return;
            }
            setUnlockError(err.message);
            setAccessState({
              checked: true,
              authorized: false,
              role: 'none',
              allowedChapters: null,
              reason: err.reason,
            });
            setLoading(false);
            return;
          }
          console.error('Failed to load 4AM textbook chapter:', err);
          setLoadError('تعذّر تحميل صفحات هذا الباب. يُرجى المحاولة مجدداً.');
          setLoading(false);
        }
      }
    };

    void loadAndRender();
    return () => {
      cancelled = true;
    };
  }, [
    accessState.checked,
    accessState.authorized,
    activeChapterNum,
    targetPageReq,
    ensureShadowDom,
    scrollToShadowPage,
    isChapterAllowed,
  ]);

  // Trigger live full-book search (lazily indexed on first query)
  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void searchFullTextbook(q).then((res) => {
        if (!cancelled) setSearchResults(res);
      });
    }, 180);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchQuery]);

  const handlePrint = () => {
    if (viewMode !== 'reader') {
      setViewMode('reader');
      window.setTimeout(() => window.print(), 100);
    } else {
      window.print();
    }
  };

  const numericChapters = useMemo(
    () => TEXTBOOK_4AM_CHAPTERS.filter((c) => c.sectionAr === 'الأنشطة العددية وتنظيم المعطيات'),
    []
  );
  const geometryChapters = useMemo(
    () => TEXTBOOK_4AM_CHAPTERS.filter((c) => c.sectionAr === 'الأنشطة الهندسية'),
    []
  );

  const renderChapterRow = (ch: Textbook4AMChapter) => {
    const isActive = activeChapterNum === ch.chapterNumber;
    const allowed = isChapterAllowed(ch.chapterNumber);
    const idxStr = String(ch.chapterNumber).padStart(2, '0');
    return (
      <li key={ch.chapterNumber}>
        <button
          type="button"
          disabled={!allowed}
          onClick={() => allowed && jumpToPage(ch.introPageId, false)}
          title={!allowed ? 'هذا الباب غير مشمول في صلاحية الدخول الحالية' : undefined}
          className={`group flex w-full items-baseline justify-between gap-2.5 border-r-2 px-2.5 py-2 text-right transition-colors ${
            !allowed
              ? 'cursor-not-allowed border-transparent text-[#9A978E] opacity-60 dark:text-[#5B6170]'
              : isActive
                ? 'border-[#25788C] bg-[#EAE6DC] text-[#1B1B1A] dark:border-[#62C3D8] dark:bg-[#1E232E] dark:text-[#F5F4F0]'
                : 'border-transparent text-[#3A3833] hover:bg-[#F1EEE6] hover:text-[#1B1B1A] dark:text-[#B4B2AA] dark:hover:bg-[#171B24] dark:hover:text-[#F5F4F0]'
          }`}
        >
          <span className="flex min-w-0 items-baseline gap-2">
            <span
              className={`shrink-0 font-mono text-[11px] tabular-nums ${
                isActive && allowed ? 'text-[#25788C] dark:text-[#62C3D8]' : 'text-[#7C7970] dark:text-[#787E8C]'
              }`}
            >
              {idxStr}
            </span>
            <span className={`truncate text-[13px] ${isActive ? 'font-bold' : 'font-medium'}`}>
              {ch.titleAr}
            </span>
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] tabular-nums text-[#8A877E] dark:text-[#6E7482]">
            {!allowed && <Lock className="h-3 w-3" />}
            <span>
              {ch.startPage}–{ch.endPage}
            </span>
          </span>
        </button>

        {/* Progressive disclosure: clean unboxed section anchors ONLY for the active chapter */}
        {isActive && (
          <div className="flex items-center gap-2 pr-8 pb-2 pt-1 text-[11.5px] text-[#5C5A54] dark:text-[#989DA8]">
            <button
              type="button"
              onClick={() => jumpToPage(ch.knowledgePageId, true)}
              className="hover:text-[#25788C] hover:underline dark:hover:text-[#62C3D8]"
            >
              معارف
            </button>
            <span aria-hidden="true" className="text-[#C2BEB3] dark:text-[#3A404D]">
              ·
            </span>
            <button
              type="button"
              onClick={() => jumpToPage(ch.methodsPageId, true)}
              className="hover:text-[#25788C] hover:underline dark:hover:text-[#62C3D8]"
            >
              طرائق
            </button>
            <span aria-hidden="true" className="text-[#C2BEB3] dark:text-[#3A404D]">
              ·
            </span>
            <button
              type="button"
              onClick={() => jumpToPage(ch.exercisesPageId, true)}
              className="hover:text-[#25788C] hover:underline dark:hover:text-[#62C3D8]"
            >
              أوظّف
            </button>
            <span aria-hidden="true" className="text-[#C2BEB3] dark:text-[#3A404D]">
              ·
            </span>
            <button
              type="button"
              onClick={() => jumpToPage(ch.checkPageId, true)}
              className="hover:text-[#25788C] hover:underline dark:hover:text-[#62C3D8]"
            >
              أؤكّد
            </button>
          </div>
        )}
      </li>
    );
  };

  // Gate Screen when teacher/admin is not yet authorized
  if (!embeddedInStudio && (!accessState.checked || !accessState.authorized)) {
    return (
      <div
        dir="rtl"
        className="flex min-h-screen flex-col bg-[#E5E3DC] text-[#1B1B1A] dark:bg-[#14171F] dark:text-[#F1EFEA]"
        style={{ fontFamily: "'Cairo', 'IBM Plex Sans Arabic', 'Tahoma', sans-serif" }}
      >
        <header className="flex h-11 shrink-0 items-center justify-between border-b border-[#D4D1C7] bg-[#FAF9F5] px-4 dark:border-[#232732] dark:bg-[#12151C]">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-2 text-[#1B1B1A] dark:text-[#F1EFEA]">
              <span dir="ltr" className="inline-flex items-center gap-1.5 font-mono text-[15px] font-bold">
                <span className="tracking-[0.22em]">QED</span>
                <span className="inline-block h-[0.72em] w-[0.72em] rounded-[1px] bg-[#C83E2B]" />
              </span>
            </span>
            <span className="h-[18px] w-px bg-[#D4D1C7] dark:bg-[#232732]" />
            <span className="text-[13px] font-semibold text-[#4C4B47] dark:text-[#9BA5BE]">
              الرابعة متوسط · كتاب الرياضيات
            </span>
          </div>
          {onToggleDark && (
            <button
              type="button"
              onClick={onToggleDark}
              className="inline-flex h-8 w-8 items-center justify-center rounded-[3px] border border-[#B8B4A8] bg-white text-[#1B1B1A] dark:border-[#334155] dark:bg-[#11172A] dark:text-[#F1EFEA]"
              aria-label="تبديل الوضع"
            >
              <Contrast className="h-[15px] w-[15px]" />
            </button>
          )}
        </header>

        <main className="mx-auto flex w-full max-w-[540px] flex-1 items-center px-4 py-10">
          {!accessState.checked ? (
            <div className="w-full border border-[#9EBCC7] bg-[#D4E6EB] p-8 text-center text-sm text-[#4C4B47] dark:border-[#3B5466] dark:bg-[#18232E] dark:text-[#9BA5BE]">
              جاري التحقق من صلاحية الدخول…
            </div>
          ) : (
            <section className="w-full border border-[#9EBCC7] bg-[#D4E6EB] p-6 sm:p-7 dark:border-[#3B5466] dark:bg-[#18232E]">
              <div className="mb-5 flex items-stretch">
                <div className="flex w-14 shrink-0 items-center justify-center bg-[#C83E2B] text-white">
                  <Lock className="h-6 w-6" />
                </div>
                <div className="flex flex-1 items-center rounded-l-full bg-white px-5 py-2.5 dark:bg-[#11172A]">
                  <h1 className="text-lg font-extrabold text-[#C83E2B] dark:text-[#FCA5A5]">
                    الدخول إلى كتاب الرياضيات · 4AM
                  </h1>
                </div>
              </div>

              <div className="border border-[#B7CED6] bg-white p-4 text-sm leading-relaxed text-[#4C4B47] dark:border-[#324859] dark:bg-[#11172A] dark:text-[#9BA5BE]">
                الوصول إلى النسخة الرقمية لكتاب السنة الرابعة متوسط محصور بالأساتذة المصرّح لهم.
                أدخل رمز الدعوة الذي استلمته من المشرف أو افتح رابط الدعوة المباشر.
              </div>

              <form onSubmit={(e) => void handleUnlockSubmit(e)} className="mt-4 border border-[#9EBCC7] bg-[#BDD3DC] p-4 dark:border-[#3B5466] dark:bg-[#1E2C38]">
                <label className="block text-xs font-bold text-[#C83E2B] dark:text-[#FCA5A5]">
                  رمز دخول الأستاذ
                </label>
                <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                  <div className="relative flex-1">
                    <KeyRound className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-[#75726A]" />
                    <input
                      type="text"
                      dir="ltr"
                      value={accessCodeInput}
                      onChange={(e) => setAccessCodeInput(e.target.value)}
                      placeholder="QED-4AM-XXXXXX"
                      autoFocus
                      className="h-10 w-full border border-[#B7CED6] bg-white pr-9 pl-3 font-mono text-sm font-semibold text-[#1B1B1A] focus:border-[#C83E2B] focus:outline-none dark:border-[#324859] dark:bg-[#11172A] dark:text-[#F1EFEA]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={unlockBusy}
                    className="h-10 w-full shrink-0 bg-[#C83E2B] px-5 text-xs font-bold text-white transition-colors hover:bg-[#A93221] disabled:opacity-55 sm:w-auto"
                  >
                    {unlockBusy ? 'جاري التحقق…' : 'فتح الكتاب'}
                  </button>
                </div>

                {unlockError && (
                  <p className="mt-2.5 text-xs font-bold text-[#C83E2B] dark:text-[#FCA5A5]" role="alert">
                    {unlockError}
                  </p>
                )}
              </form>
            </section>
          )}
        </main>
      </div>
    );
  }

  return (
    <div
      dir="rtl"
      className={`flex flex-col bg-[#E5E3DC] text-[#1B1B1A] dark:bg-[#14171F] dark:text-[#F1EFEA] ${
        embeddedInStudio ? 'h-screen' : 'h-screen min-h-screen'
      }`}
    >
      {/* Unified QED Archival Top Bar (44px) — Exact Shell Match with Diagnostic Portal */}
      <header className="no-print grid h-11 shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-1.5 border-b border-[#D4D1C7] bg-[#FAF9F5] px-2.5 sm:gap-3 sm:px-4 dark:border-[#232732] dark:bg-[#12151C]">
        {/* Right (RTL Start): QED Wordmark + Red Square | Level Label | الصفحة الرئيسية | TOC Toggle */}
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2.5">
          {!embeddedInStudio && (
            <>
              {isTeacherOnly ? (
                <span className="inline-flex shrink-0 items-center gap-2 text-[#1B1B1A] dark:text-[#F1EFEA]">
                  <span
                    dir="ltr"
                    className="inline-flex items-center gap-1.5 font-mono text-[15px] font-bold leading-none"
                  >
                    <span className="tracking-[0.22em]">QED</span>
                    <span
                      className="inline-block h-[0.72em] w-[0.72em] shrink-0 rounded-[1px] bg-[#C83E2B] dark:bg-[#FCA5A5]"
                      aria-hidden="true"
                    />
                  </span>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={onBack}
                  className="inline-flex shrink-0 items-center gap-2 text-[#1B1B1A] transition-colors hover:text-[#25788C] dark:text-[#F1EFEA] dark:hover:text-[#62C3D8]"
                  title="العودة إلى الصفحة الرئيسية"
                >
                  <span
                    dir="ltr"
                    className="inline-flex items-center gap-1.5 font-mono text-[15px] font-bold leading-none"
                  >
                    <span className="tracking-[0.22em]">QED</span>
                    <span
                      className="inline-block h-[0.72em] w-[0.72em] shrink-0 rounded-[1px] bg-[#C83E2B] dark:bg-[#FCA5A5]"
                      aria-hidden="true"
                    />
                  </span>
                </button>
              )}

              <span className="hidden h-[18px] w-px shrink-0 bg-[#D4D1C7] sm:inline-block dark:bg-[#232732]" aria-hidden="true" />
            </>
          )}

          <div className="hidden min-w-0 items-baseline gap-1.5 sm:flex">
            <span className="truncate whitespace-nowrap text-[13px] font-semibold text-[#4C4B47] dark:text-[#9BA5BE]">
              الرابعة متوسط
            </span>
            <span
              className="hidden truncate text-[11.5px] text-[#75726A] xl:inline dark:text-[#7E8492]"
              aria-live="polite"
            >
              · {currentPageLabel}
            </span>
          </div>

          {!embeddedInStudio && !isTeacherOnly && onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 px-2 text-[12.5px] font-semibold text-[#4C4B47] transition-colors hover:bg-[#F4F5F2] hover:text-[#1B1B1A] dark:text-[#9BA5BE] dark:hover:bg-[#1A223B] dark:hover:text-[#F1EFEA]"
            >
              <ArrowRight className="h-3.5 w-3.5" />
              <span className="hidden whitespace-nowrap md:inline">{backLabel}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setTocOpen((v) => !v)}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center text-[#4C4B47] transition-colors hover:bg-[#F4F5F2] hover:text-[#1B1B1A] dark:text-[#9BA5BE] dark:hover:bg-[#1A223B] dark:hover:text-[#F1EFEA]"
            title={tocOpen ? 'إخفاء الفهرس' : 'إظهار الفهرس'}
            aria-label={tocOpen ? 'إخفاء الفهرس' : 'إظهار الفهرس'}
          >
            {tocOpen ? (
              <PanelRightClose className="h-4 w-4" />
            ) : (
              <PanelRightOpen className="h-4 w-4" />
            )}
          </button>
        </div>

        {/* Center: Clean View Mode Tabs (aligned with Diagnostic's centered progress slot) */}
        <nav className="flex h-full shrink-0 items-center justify-center gap-3 sm:gap-5" aria-label="أوضاع عرض الكتاب">
          <button
            type="button"
            onClick={() => setViewMode('reader')}
            className={`relative flex h-full items-center whitespace-nowrap text-xs transition-colors ${
              viewMode === 'reader'
                ? 'font-bold text-[#25788C] dark:text-[#62C3D8]'
                : 'font-medium text-[#4C4B47] hover:text-[#1B1B1A] dark:text-[#9BA5BE] dark:hover:text-[#F1EFEA]'
            }`}
          >
            <span>الصفحات</span>
            {viewMode === 'reader' && (
              <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#25788C] dark:bg-[#62C3D8]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setViewMode('probes')}
            className={`relative flex h-full items-center whitespace-nowrap text-xs transition-colors ${
              viewMode === 'probes'
                ? 'font-bold text-[#25788C] dark:text-[#62C3D8]'
                : 'font-medium text-[#4C4B47] hover:text-[#1B1B1A] dark:text-[#9BA5BE] dark:hover:text-[#F1EFEA]'
            }`}
          >
            <span>أؤكّد تعلّماتي</span>
            {viewMode === 'probes' && (
              <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#25788C] dark:bg-[#62C3D8]" />
            )}
          </button>
        </nav>

        {/* Left (RTL End): Reader Utilities | Theme Toggle (exact qv2-icon-btn) | Filled Teal Primary Action */}
        <div className="flex shrink-0 items-center justify-end gap-2.5">
          {viewMode === 'reader' && (
            <div className="hidden items-center gap-3 text-xs lg:flex">
              {hasDiagnosticScope && (
                <button
                  type="button"
                  onClick={() => setQedLayerOn((v) => !v)}
                  aria-pressed={qedLayerOn}
                  className={`whitespace-nowrap transition-colors ${
                    qedLayerOn
                      ? 'font-semibold text-[#25788C] underline decoration-[#25788C]/50 underline-offset-4 dark:text-[#62C3D8]'
                      : 'text-[#4C4B47] hover:text-[#1B1B1A] dark:text-[#9BA5BE] dark:hover:text-[#F1EFEA]'
                  }`}
                  title="إظهار أو إخفاء روابط التشخيص والتفكيك الذري داخل صفحات الكتاب"
                >
                  طبقة QED
                </button>
              )}

              <button
                type="button"
                onClick={() => setCompareOn((v) => !v)}
                aria-pressed={compareOn}
                className={`whitespace-nowrap transition-colors ${
                  compareOn
                    ? 'font-semibold text-[#25788C] underline decoration-[#25788C]/50 underline-offset-4 dark:text-[#62C3D8]'
                    : 'text-[#4C4B47] hover:text-[#1B1B1A] dark:text-[#9BA5BE] dark:hover:text-[#F1EFEA]'
                }`}
                title="مقارنة صفحة HTML بالنسخة الممسوحة الأصلية (متاحة للصفحات 75–174)"
              >
                مقارنة بالأصل
              </button>

              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center gap-1 whitespace-nowrap text-[#4C4B47] transition-colors hover:text-[#1B1B1A] dark:text-[#9BA5BE] dark:hover:text-[#F1EFEA]"
                title="طباعة الباب الحالي بصيغة A4"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>طباعة A4</span>
              </button>
            </div>
          )}

          {onToggleDark && !embeddedInStudio && (
            <button
              type="button"
              onClick={onToggleDark}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[3px] border border-[#B8B4A8] bg-white text-[#1B1B1A] transition-colors hover:border-[#25788C] hover:bg-[#E5F3F6] hover:text-[#25788C] dark:border-[#334155] dark:bg-[#11172A] dark:text-[#F1EFEA] dark:hover:border-[#62C3D8] dark:hover:bg-[#62C3D8]/15 dark:hover:text-[#62C3D8]"
              title={darkMode ? 'الوضع النهاري' : 'الوضع الليلي'}
              aria-label={darkMode ? 'الوضع النهاري' : 'الوضع الليلي'}
            >
              <Contrast className="h-[15px] w-[15px]" />
            </button>
          )}

          {hasDiagnosticScope && onStartDiagnostic && (
            <button
              type="button"
              onClick={() => onStartDiagnostic('4AM')}
              className="hidden h-8 items-center whitespace-nowrap rounded-[3px] bg-[#25788C] px-3.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-[#1B5E6F] sm:inline-flex dark:bg-[#62C3D8] dark:text-[#11172A] dark:hover:bg-[#8CC0CE]"
            >
              تشخيص 4AM
            </button>
          )}
        </div>
      </header>

      {/* Main Split Area: Flat Editorial TOC (Slide-Over Drawer on Mobile, Inline Sidebar on Desktop) + Shadow-DOM Textbook Stage */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {tocOpen && (
          <div
            className={
              isMobile
                ? 'no-print fixed inset-0 z-40 flex bg-[#1B1B1A]/45'
                : 'no-print flex shrink-0'
            }
            onClick={isMobile ? () => setTocOpen(false) : undefined}
          >
          <aside
            className={`no-print flex flex-col border-l border-[#D4D1C7] bg-[#FAF9F5] dark:border-[#232732] dark:bg-[#12151C] ${
              isMobile ? 'h-full w-[84vw] max-w-[300px] shadow-lg' : 'w-64 shrink-0'
            }`}
            onClick={isMobile ? (e) => e.stopPropagation() : undefined}
          >
            {isMobile && (
              <div className="flex h-11 shrink-0 items-center justify-between border-b border-[#D4D1C7] px-3 dark:border-[#232732]">
                <span className="text-xs font-bold text-[#1B1B1A] dark:text-[#F1EFEA]">
                  فهرس كتاب 4AM
                </span>
                <button
                  type="button"
                  onClick={() => setTocOpen(false)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-[3px] text-[#4C4B47] hover:bg-[#EAE6DC] hover:text-[#1B1B1A] dark:text-[#9BA5BE] dark:hover:bg-[#1E232E]"
                  aria-label="إغلاق الفهرس"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}
            {/* Minimal border-bottom search input */}
            <div className="border-b border-[#E5E2D9] px-3 py-2 dark:border-[#212530]">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 right-2 h-3.5 w-3.5 -translate-y-1/2 text-[#7C7970]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="بحث في الصفحات…"
                  className="h-7 w-full bg-transparent pr-7 pl-6 text-xs text-[#1B1B1A] placeholder:text-[#7C7970] focus:outline-none dark:text-[#F1EFEA] dark:placeholder:text-[#6E7482]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute top-1/2 left-1.5 -translate-y-1/2 text-[#75726A] hover:text-[#1B1B1A] dark:hover:text-[#F1EFEA]"
                    aria-label="مسح البحث"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Flat unboxed Table of Contents OR Search Results */}
            <nav className="flex-1 overflow-y-auto px-2 py-3" aria-label="فهرس أبواب الكتاب">
              {searchQuery.trim().length >= 2 ? (
                <div>
                  <div className="px-2.5 pb-2 text-[11px] font-medium text-[#75726A] dark:text-[#868B96]">
                    النتائج ({searchResults.length})
                  </div>
                  {searchResults.length === 0 ? (
                    <p className="px-2.5 py-4 text-xs text-[#75726A] dark:text-[#868B96]">
                      لا توجد نتائج مطابقة لـ «{searchQuery}».
                    </p>
                  ) : (
                    <ul className="divide-y divide-[#ECE9E0] dark:divide-[#1E232E]">
                      {searchResults.map((r) => (
                        <li key={r.pageId}>
                          <button
                            type="button"
                            onClick={() => jumpToPage(r.pageId, true)}
                            className="block w-full px-2.5 py-2.5 text-right transition-colors hover:bg-[#F1EEE6] dark:hover:bg-[#171B24]"
                          >
                            <div className="text-xs font-semibold text-[#25788C] dark:text-[#62C3D8]">
                              {r.label}
                            </div>
                            <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-[#5C5A54] dark:text-[#989DA8]">
                              {r.snippet}
                            </p>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : (
                <div className="space-y-5">
                  {/* Front Matter */}
                  <ul>
                    <li>
                      <button
                        type="button"
                        onClick={() => jumpToPage('page-cover', false)}
                        className={`flex w-full items-baseline justify-between border-r-2 px-2.5 py-1.5 text-right text-[13px] transition-colors ${
                          activeChapterNum === 0
                            ? 'border-[#25788C] bg-[#EAE6DC] font-bold text-[#1B1B1A] dark:border-[#62C3D8] dark:bg-[#1E232E] dark:text-[#F5F4F0]'
                            : 'border-transparent font-medium text-[#3A3833] hover:bg-[#F1EEE6] dark:text-[#B4B2AA] dark:hover:bg-[#171B24]'
                        }`}
                      >
                        <span>الغلاف والفهرس</span>
                        <span className="font-mono text-[11px] tabular-nums text-[#8A877E]">
                          1–6
                        </span>
                      </button>
                    </li>
                  </ul>

                  {/* Section 1: Numeric & Data */}
                  <div>
                    <div className="px-2.5 pb-1.5 text-[11px] font-semibold text-[#75726A] dark:text-[#7E8492]">
                      الأنشطة العددية وتنظيم المعطيات
                    </div>
                    <ul className="space-y-0.5">{numericChapters.map(renderChapterRow)}</ul>
                  </div>

                  {/* Section 2: Geometry */}
                  <div>
                    <div className="px-2.5 pb-1.5 text-[11px] font-semibold text-[#75726A] dark:text-[#7E8492]">
                      الأنشطة الهندسية
                    </div>
                    <ul className="space-y-0.5">{geometryChapters.map(renderChapterRow)}</ul>
                  </div>
                </div>
              )}
            </nav>

            {/* Quiet Teacher Session Footer in TOC */}
            {!embeddedInStudio && accessState.role === 'teacher' && (
              <div className="border-t border-[#D4D1C7] bg-[#F4F5F2] px-3 py-2.5 text-[11.5px] dark:border-[#232732] dark:bg-[#151923]">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate font-bold text-[#1B1B1A] dark:text-[#F1EFEA]">
                      {accessState.teacherName || 'أستاذ مصرّح له'}
                    </div>
                    <div className="text-[10.5px] text-[#75726A] dark:text-[#868B96]">
                      {accessState.allowedChapters
                        ? `${accessState.allowedChapters.length} أبواب متاحة`
                        : 'كل الأبواب (14)'}
                      {accessState.expiresAt
                        ? ` · حتى ${new Date(accessState.expiresAt).toLocaleDateString('ar-DZ')}`
                        : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleTeacherLock()}
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center text-[#4C4B47] hover:bg-[#EAE6DC] hover:text-[#C83E2B] dark:text-[#9BA5BE]"
                    title="تسجيل خروج الأستاذ"
                    aria-label="تسجيل خروج الأستاذ"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
            {/* Mobile Quick Diagnostic Action inside TOC */}
            {isMobile && hasDiagnosticScope && onStartDiagnostic && (
              <div className="border-t border-[#D4D1C7] p-2.5 dark:border-[#232732]">
                <button
                  type="button"
                  onClick={() => {
                    setTocOpen(false);
                    onStartDiagnostic('4AM');
                  }}
                  className="flex h-9 w-full items-center justify-center rounded-[3px] bg-[#25788C] text-xs font-semibold text-white transition-colors hover:bg-[#1B5E6F] dark:bg-[#62C3D8] dark:text-[#11172A]"
                >
                  بدء تشخيص 4AM
                </button>
              </div>
            )}
          </aside>
          </div>
        )}

        {/* Textbook Stage: Native Shadow DOM (Zero nested iframe — works reliably in AI Studio Preview) */}
        <div className="relative min-w-0 flex-1 bg-[#E5E3DC] dark:bg-[#14171F]">
          {viewMode === 'probes' && (
            <div className="no-print absolute inset-0 z-20">
              <Textbook4AMProbesPanel
                initialChapter={activeChapterNum > 0 ? activeChapterNum : 1}
                onJumpToPage={(pageId) => jumpToPage(pageId, true)}
                onStartDiagnostic={hasDiagnosticScope ? onStartDiagnostic : undefined}
              />
            </div>
          )}

          {loading && viewMode === 'reader' && (
            <div className="no-print pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-[#E5E3DC]/80 dark:bg-[#14171F]/80">
              <span className="text-xs font-medium text-[#4C4B47] dark:text-[#9CA1AC]">
                جاري فتح الباب…
              </span>
            </div>
          )}

          {loadError && viewMode === 'reader' && (
            <div className="no-print absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-[#E5E3DC] p-6 text-center dark:bg-[#14171F]">
              <p className="text-sm font-medium text-[#C83E2B] dark:text-[#FCA5A5]">{loadError}</p>
              <button
                type="button"
                onClick={() => {
                  renderedChapterRef.current = -1;
                  setTargetPageReq((prev) => ({ ...prev, seq: prev.seq + 1 }));
                }}
                className="border border-[#1B1B1A] px-4 py-1.5 text-xs font-semibold text-[#1B1B1A] hover:bg-[#1B1B1A] hover:text-[#FAF9F5] dark:border-[#F1EFEA] dark:text-[#F1EFEA]"
              >
                إعادة المحاولة
              </button>
            </div>
          )}

          <div
            ref={scrollContainerRef}
            className="h-full w-full overflow-auto"
          >
            <div ref={shadowHostRef} className="min-h-full w-full" />
          </div>

          {/* Compact Floating Archival Zoom & Chapter Bar (ideal for phones & tablets) */}
          {viewMode === 'reader' && (isMobile || fitScale < 0.98 || zoomMode !== 'fit') && (
            <div className="no-print pointer-events-none absolute inset-x-0 bottom-3 z-20 flex justify-center px-3">
              <div className="pointer-events-auto inline-flex items-center gap-1 rounded-[3px] border border-[#B8B4A8] bg-[#FAF9F5]/95 px-1.5 py-1 text-xs text-[#1B1B1A] backdrop-blur-sm dark:border-[#334155] dark:bg-[#12151C]/95 dark:text-[#F1EFEA]">
                <button
                  type="button"
                  disabled={activeChapterNum <= 0}
                  onClick={() => {
                    const prev = activeChapterNum - 1;
                    if (prev >= 0 && isChapterAllowed(prev)) jumpToChapter(prev);
                  }}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-[2px] text-[#4C4B47] hover:bg-[#EAE6DC] hover:text-[#1B1B1A] disabled:opacity-35 dark:text-[#9BA5BE] dark:hover:bg-[#1E232E]"
                  title="الباب السابق"
                  aria-label="الباب السابق"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>

                <span className="max-w-[110px] truncate px-1 text-[11px] font-semibold text-[#4C4B47] dark:text-[#9BA5BE]">
                  {currentPageLabel}
                </span>

                <button
                  type="button"
                  disabled={activeChapterNum >= 14}
                  onClick={() => {
                    const next = activeChapterNum + 1;
                    if (next <= 14 && isChapterAllowed(next)) jumpToChapter(next);
                  }}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-[2px] text-[#4C4B47] hover:bg-[#EAE6DC] hover:text-[#1B1B1A] disabled:opacity-35 dark:text-[#9BA5BE] dark:hover:bg-[#1E232E]"
                  title="الباب التالي"
                  aria-label="الباب التالي"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>

                <span className="mx-0.5 h-4 w-px bg-[#D4D1C7] dark:bg-[#232732]" aria-hidden="true" />

                <button
                  type="button"
                  onClick={() =>
                    setZoomMode(Math.max(0.36, Number((effectiveScale - 0.15).toFixed(2))))
                  }
                  className="inline-flex h-8 w-8 items-center justify-center rounded-[2px] text-[#4C4B47] hover:bg-[#EAE6DC] hover:text-[#1B1B1A] dark:text-[#9BA5BE] dark:hover:bg-[#1E232E]"
                  title="تصغير الصفحة"
                  aria-label="تصغير الصفحة"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => setZoomMode((prev) => (prev === 'fit' ? 1 : 'fit'))}
                  className="inline-flex h-8 min-w-[54px] items-center justify-center rounded-[2px] px-1.5 font-mono text-[11px] font-bold tabular-nums text-[#25788C] hover:bg-[#E5F3F6] dark:text-[#62C3D8] dark:hover:bg-[#62C3D8]/15"
                  title={zoomMode === 'fit' ? 'تكبير إلى الحجم الأصلي 100%' : 'ملاءمة عرض الشاشة'}
                >
                  {zoomMode === 'fit' ? 'ملاءمة' : `${Math.round(effectiveScale * 100)}%`}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setZoomMode(Math.min(1.6, Number((effectiveScale + 0.15).toFixed(2))))
                  }
                  className="inline-flex h-8 w-8 items-center justify-center rounded-[2px] text-[#4C4B47] hover:bg-[#EAE6DC] hover:text-[#1B1B1A] dark:text-[#9BA5BE] dark:hover:bg-[#1E232E]"
                  title="تكبير الصفحة"
                  aria-label="تكبير الصفحة"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

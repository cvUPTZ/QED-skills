import { Suspense, lazy, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { LandingPortalView } from './components/LandingPortalView';
import { StudentDiagnosticPortal } from './components/StudentDiagnosticPortal';
import { Textbook4AMActionPayload, Textbook4AMViewer } from './components/Textbook4AMViewer';
import { Textbook1ASViewer } from './components/Textbook1ASViewer';
import { Textbook2ASViewer } from './components/Textbook2ASViewer';
import { TeacherPortalView } from './components/TeacherPortalView';
import { Adaptive4amStudentFlow } from './components/Adaptive4amStudentFlow';
import { Adaptive4amTeacherView } from './components/Adaptive4amTeacherView';
import { PhoneWritingPadPage } from './components/PhoneWritingPadPage';
import { isAdaptive4amEnabled } from './lib/adaptive4am';
import { normalizeTextbookPageId } from './lib/textbook4amMap';
import { normalizeTextbook1ASPageId } from './lib/textbook1asMap';
import { normalizeTextbook2ASPageId } from './lib/textbook2asMap';

// Educator Studio (including curriculum graph, skill universe, décortiqueur, exam generator, QA)
// is strictly code-split and ONLY downloaded after server-verified educator sign-in.
const EducatorStudioShell = lazy(() => import('./components/EducatorStudioShell'));

const THEME_STORAGE_KEY = 'qed_studio_theme_v1';

type PortalMode =
  | 'landing'
  | 'student'
  | 'adaptive-4am'
  | 'adaptive-4am-teacher'
  | 'pad'
  | 'studio'
  | 'teacher'
  | 'textbook-4am'
  | 'textbook-1as'
  | 'textbook-2as';

function parsePortalFromHash(hasEducatorSession: boolean): {
  mode: PortalMode;
  track?: string;
  textbookPageId?: string;
  padRoomId?: string;
  padSecret?: string;
} {
  if (typeof window === 'undefined') return { mode: 'landing' };
  const raw = window.location.hash.replace(/^#\/?/, '').trim();
  if (!raw) return { mode: 'landing' };

  const qIdx = raw.indexOf('?');
  const routePart = (qIdx >= 0 ? raw.slice(0, qIdx) : raw).trim();
  const hashQuery = qIdx >= 0 ? new URLSearchParams(raw.slice(qIdx + 1)) : new URLSearchParams();
  const lower = routePart.toLowerCase();
  if (lower.startsWith('pad/')) {
    const padRoomId = decodeURIComponent(routePart.slice(4).trim());
    const padSecret = (
      hashQuery.get('k') ||
      new URLSearchParams(window.location.search).get('k') ||
      ''
    ).trim();
    return { mode: 'pad', padRoomId, padSecret };
  }
  if (lower === 'adaptive-4am' && isAdaptive4amEnabled()) {
    return { mode: 'adaptive-4am', track: '4AM' };
  }
  if (lower === 'adaptive-4am-teacher' && isAdaptive4amEnabled()) {
    return { mode: 'adaptive-4am-teacher', track: '4AM' };
  }
  if (lower === 'diagnostic' || lower === 'student') {
    return { mode: 'student' };
  }
  if (lower.startsWith('diagnostic/') || lower.startsWith('student/')) {
    const track = routePart.split('/')[1]?.trim();
    if (track?.toUpperCase() === '4AM' && isAdaptive4amEnabled()) {
      return { mode: 'adaptive-4am', track: '4AM' };
    }
    return { mode: 'student', track: track || undefined };
  }
  if (lower === 'textbook-4am' || lower.startsWith('textbook-4am/')) {
    const pageRaw = routePart.split('/')[1]?.trim();
    return {
      mode: 'textbook-4am',
      textbookPageId: pageRaw ? normalizeTextbookPageId(pageRaw) : 'page-cover',
    };
  }
  if (lower === 'textbook-1as' || lower.startsWith('textbook-1as/')) {
    const pageRaw = routePart.split('/')[1]?.trim();
    return {
      mode: 'textbook-1as',
      textbookPageId: pageRaw ? normalizeTextbook1ASPageId(pageRaw) : 'page-cover',
    };
  }
  if (lower === 'textbook-2as' || lower.startsWith('textbook-2as/')) {
    const pageRaw = routePart.split('/')[1]?.trim();
    return {
      mode: 'textbook-2as',
      textbookPageId: pageRaw ? normalizeTextbook2ASPageId(pageRaw) : 'page-cover',
    };
  }
  if (lower === 'teacher' || lower.startsWith('teacher/')) {
    return { mode: 'teacher' };
  }
  if (lower === 'studio' && hasEducatorSession) {
    return { mode: 'studio' };
  }
  return { mode: 'landing' };
}

export default function App() {
  // Educator session Bearer token stays strictly in React memory (never persisted in browser storage).
  const [educatorToken, setEducatorToken] = useState<string | null>(null);
  const initialRoute = parsePortalFromHash(false);
  const [portalMode, setPortalMode] = useState<PortalMode>(initialRoute.mode);
  const [studentInitialTrack, setStudentInitialTrack] = useState<string | undefined>(
    initialRoute.track
  );
  const [textbookPageId, setTextbookPageId] = useState<string>(
    initialRoute.textbookPageId ?? 'page-cover'
  );
  const [padCredentials, setPadCredentials] = useState<{ roomId: string; secret: string } | null>(
    initialRoute.mode === 'pad' && initialRoute.padRoomId && initialRoute.padSecret
      ? { roomId: initialRoute.padRoomId, secret: initialRoute.padSecret }
      : null
  );
  const [textbookReturnPortal, setTextbookReturnPortal] = useState<'landing' | 'student'>(
    'landing'
  );
  const [studioInitialIntent, setStudioInitialIntent] = useState<{
    tab: 'universe' | 'decomposition' | 'textbook-4am';
    skillId?: string;
    nonce: number;
  } | null>(null);

  // Unified design system (design/DESIGN.md): Light only (#FAF9F6 paper).
  const [darkMode] = useState<boolean>(false);

  useEffect(() => {
    document.documentElement.classList.remove('dark');
    try {
      localStorage.setItem(THEME_STORAGE_KEY, 'light');
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      const next = parsePortalFromHash(Boolean(educatorToken));
      setPortalMode(next.mode);
      if (next.track) {
        setStudentInitialTrack(next.track);
      }
      if (next.textbookPageId) {
        setTextbookPageId(next.textbookPageId);
      }
      if (next.mode === 'pad' && next.padRoomId && next.padSecret) {
        setPadCredentials({ roomId: next.padRoomId, secret: next.padSecret });
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [educatorToken]);

  const navigateToLanding = (logoutEducator = false) => {
    if (logoutEducator && educatorToken) {
      const tokenToRevoke = educatorToken;
      setEducatorToken(null);
      void fetch('/api/educator/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${tokenToRevoke}` },
      }).catch(() => {});
    }
    setPortalMode('landing');
    if (window.location.hash) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateToStudentDiagnostic = (trackId?: string) => {
    if (trackId) {
      setStudentInitialTrack(trackId);
    }
    if (trackId?.toUpperCase() === '4AM' && isAdaptive4amEnabled()) {
      setPortalMode('adaptive-4am');
      if (window.location.hash !== '#adaptive-4am') {
        window.history.pushState(null, '', '#adaptive-4am');
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setPortalMode('student');
    const targetHash = trackId ? `#diagnostic/${encodeURIComponent(trackId)}` : '#diagnostic';
    if (window.location.hash !== targetHash) {
      window.history.pushState(null, '', targetHash);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateToTextbook4AM = (pageId?: string, fromPortal: 'landing' | 'student' = 'landing') => {
    const normalized = normalizeTextbookPageId(pageId);
    setTextbookPageId(normalized);
    setTextbookReturnPortal(fromPortal);
    setPortalMode('textbook-4am');
    const targetHash =
      normalized && normalized !== 'page-cover'
        ? `#textbook-4am/${encodeURIComponent(normalized)}`
        : '#textbook-4am';
    if (window.location.hash !== targetHash) {
      window.history.pushState(null, '', targetHash);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateToTextbook1AS = (pageId?: string, fromPortal: 'landing' | 'student' = 'landing') => {
    const normalized = normalizeTextbook1ASPageId(pageId);
    setTextbookPageId(normalized);
    setTextbookReturnPortal(fromPortal);
    setPortalMode('textbook-1as');
    const targetHash =
      normalized && normalized !== 'page-cover'
        ? `#textbook-1as/${encodeURIComponent(normalized)}`
        : '#textbook-1as';
    if (window.location.hash !== targetHash) {
      window.history.pushState(null, '', targetHash);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateToTextbook2AS = (pageId?: string, fromPortal: 'landing' | 'student' = 'landing') => {
    const normalized = normalizeTextbook2ASPageId(pageId);
    setTextbookPageId(normalized);
    setTextbookReturnPortal(fromPortal);
    setPortalMode('textbook-2as');
    const targetHash =
      normalized && normalized !== 'page-cover'
        ? `#textbook-2as/${encodeURIComponent(normalized)}`
        : '#textbook-2as';
    if (window.location.hash !== targetHash) {
      window.history.pushState(null, '', targetHash);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateToTeacherPortal = () => {
    setPortalMode('teacher');
    if (window.location.hash !== '#teacher') {
      window.history.pushState(null, '', '#teacher');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateToStudio = (token: string) => {
    setEducatorToken(token);
    setPortalMode('studio');
    if (window.location.hash !== '#studio') {
      window.history.pushState(null, '', '#studio');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleTextbookAction = (payload: Textbook4AMActionPayload) => {
    if (payload.action === 'diagnostic') {
      navigateToStudentDiagnostic(payload.track || '4AM');
      return;
    }
    if (educatorToken) {
      setStudioInitialIntent({
        tab: payload.action === 'decortiqueur' ? 'decomposition' : 'universe',
        skillId: payload.skillId,
        nonce: Date.now(),
      });
      setPortalMode('studio');
      if (window.location.hash !== '#studio') {
        window.history.pushState(null, '', '#studio');
      }
      return;
    }
    // Student mode fallback: route directly to 4AM interactive diagnostic
    navigateToStudentDiagnostic('4AM');
  };

  // ============================================================================
  // PORTAL MODE 0: INSTANT ZERO-LOGIN PHONE WRITING PAD (#pad/<roomId>?k=...)
  // ============================================================================
  if (portalMode === 'pad') {
    return (
      <PhoneWritingPadPage
        roomId={padCredentials?.roomId ?? ''}
        writeSecret={padCredentials?.secret ?? ''}
      />
    );
  }

  // ============================================================================
  // PORTAL MODE 1: PUBLIC LANDING PAGE (DEFAULT ENTRY)
  // ============================================================================
  if (portalMode === 'landing') {
    return (
      <LandingPortalView
        onStartStudentDiagnostic={navigateToStudentDiagnostic}
        onEnterStudio={navigateToStudio}
        onOpenTextbook4AM={(pageId) => navigateToTextbook4AM(pageId, 'landing')}
        onOpenTextbook1AS={(pageId) => navigateToTextbook1AS(pageId, 'landing')}
        onOpenTextbook2AS={(pageId) => navigateToTextbook2AS(pageId, 'landing')}
        onEnterTeacherPortal={navigateToTeacherPortal}
        darkMode={darkMode}
        onToggleDark={() => {}}
      />
    );
  }

  // ============================================================================
  // PORTAL MODE 2B: EMBEDDED 1AS-ST DIGITAL TEXTBOOK READER (9 CHAPTERS · 279 PAGES)
  // ============================================================================
  if (portalMode === 'teacher') {
    return (
      <TeacherPortalView
        darkMode={darkMode}
        onToggleDark={() => {}}
        onBackLanding={() => navigateToLanding(true)}
        onOpenTextbook4AM={() => navigateToTextbook4AM(undefined, 'landing')}
        onOpenTextbook1AS={() => navigateToTextbook1AS(undefined, 'landing')}
        onOpenTextbook2AS={() => navigateToTextbook2AS(undefined, 'landing')}
        onOpenDiagnostic={(track) => navigateToStudentDiagnostic(track)}
      />
    );
  }

  if (portalMode === 'textbook-2as') {
    return (
      <Textbook2ASViewer
        initialPageId={textbookPageId}
        darkMode={darkMode}
        onToggleDark={() => {}}
        onBack={() => {
          if (textbookReturnPortal === 'student') {
            navigateToStudentDiagnostic('2AS-SCI');
          } else {
            navigateToLanding();
          }
        }}
        backLabel={textbookReturnPortal === 'student' ? 'العودة إلى التشخيص' : 'الصفحة الرئيسية'}
        onStartDiagnostic={(trackId) => navigateToStudentDiagnostic(trackId || '2AS-SCI')}
      />
    );
  }

  if (portalMode === 'textbook-1as') {
    return (
      <Textbook1ASViewer
        initialPageId={textbookPageId}
        darkMode={darkMode}
        onToggleDark={() => {}}
        onBack={() =>
          textbookReturnPortal === 'student'
            ? navigateToStudentDiagnostic('1AS-ST')
            : navigateToLanding(false)
        }
        backLabel={textbookReturnPortal === 'student' ? 'العودة إلى التشخيص' : 'الصفحة الرئيسية'}
        onStartDiagnostic={(track) => navigateToStudentDiagnostic(track || '1AS-ST')}
      />
    );
  }

  // ============================================================================
  // PORTAL MODE 2: EMBEDDED 4AM DIGITAL TEXTBOOK READER (14 CHAPTERS · 170 PAGES)
  // ============================================================================
  if (portalMode === 'textbook-4am') {
    return (
      <Textbook4AMViewer
        initialPageId={textbookPageId}
        darkMode={darkMode}
        onToggleDark={() => {}}
        onBack={() =>
          textbookReturnPortal === 'student'
            ? navigateToStudentDiagnostic('4AM')
            : navigateToLanding(false)
        }
        backLabel={textbookReturnPortal === 'student' ? 'العودة إلى التشخيص' : 'الصفحة الرئيسية'}
        onStartDiagnostic={(track) => navigateToStudentDiagnostic(track || '4AM')}
        onTextbookAction={handleTextbookAction}
      />
    );
  }

  // ============================================================================
  // PORTAL MODE 3B: ADAPTIVE 4AM PILOT STUDENT FLOW (OFF BY DEFAULT)
  // ============================================================================
  if (portalMode === 'adaptive-4am' && isAdaptive4amEnabled()) {
    return (
      <Adaptive4amStudentFlow
        onExit={() => navigateToLanding(false)}
        onOpenTextbook4AM={(pageId) => navigateToTextbook4AM(pageId, 'student')}
      />
    );
  }

  if (portalMode === 'adaptive-4am-teacher' && isAdaptive4amEnabled()) {
    return (
      <Adaptive4amTeacherView
        educatorToken={educatorToken}
        onEducatorAuthenticated={(token) => setEducatorToken(token)}
        onExit={() => navigateToLanding(false)}
      />
    );
  }

  // ============================================================================
  // PORTAL MODE 3: ISOLATED STUDENT DIAGNOSTIC PORTAL (QED v2.0 SPLIT-PANE)
  // ============================================================================
  if (portalMode === 'student') {
    return (
      <StudentDiagnosticPortal
        initialTrack={studentInitialTrack}
        darkMode={darkMode}
        onToggleDark={() => {}}
        onNavigateLanding={() => navigateToLanding(false)}
        onOpenTextbook4AM={(pageId) => navigateToTextbook4AM(pageId, 'student')}
        onOpenTextbook1AS={(pageId) => navigateToTextbook1AS(pageId, 'student')}
        onOpenTextbook2AS={(pageId) => navigateToTextbook2AS(pageId, 'student')}
        educatorToken={educatorToken}
        onEducatorAuthenticated={(token) => setEducatorToken(token)}
      />
    );
  }

  // ============================================================================
  // PORTAL MODE 4: SERVER-VERIFIED LAZY-LOADED EDUCATOR STUDIO
  // ============================================================================
  if (!educatorToken) {
    return (
      <LandingPortalView
        onStartStudentDiagnostic={navigateToStudentDiagnostic}
        onEnterStudio={navigateToStudio}
        onOpenTextbook4AM={(pageId) => navigateToTextbook4AM(pageId, 'landing')}
        onOpenTextbook1AS={(pageId) => navigateToTextbook1AS(pageId, 'landing')}
        onOpenTextbook2AS={(pageId) => navigateToTextbook2AS(pageId, 'landing')}
        onEnterTeacherPortal={navigateToTeacherPortal}
        darkMode={darkMode}
        onToggleDark={() => {}}
      />
    );
  }

  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center gap-3 bg-[#FAF9F6] text-[#14201A]">
          <Loader2 className="h-5 w-5 animate-spin" />
          <span>جاري فتح استوديو الأستاذ…</span>
        </div>
      }
    >
      <EducatorStudioShell
        educatorToken={educatorToken}
        darkMode={darkMode}
        onToggleDark={() => {}}
        onExitStudio={() => navigateToLanding(true)}
        onOpenStudentPortal={(trackId) => navigateToStudentDiagnostic(trackId)}
        initialIntent={studioInitialIntent}
      />
    </Suspense>
  );
}

import { Suspense, lazy, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { LandingPortalView } from './components/LandingPortalView';
import { StudentDiagnosticPortal } from './components/StudentDiagnosticPortal';

// Educator Studio (including curriculum graph, skill universe, décortiqueur, exam generator, QA)
// is strictly code-split and ONLY downloaded after server-verified educator sign-in.
const EducatorStudioShell = lazy(() => import('./components/EducatorStudioShell'));

const THEME_STORAGE_KEY = 'qed_studio_theme_v1';

type PortalMode = 'landing' | 'student' | 'studio';

function parsePortalFromHash(hasEducatorSession: boolean): { mode: PortalMode; track?: string } {
  if (typeof window === 'undefined') return { mode: 'landing' };
  const raw = window.location.hash.replace(/^#\/?/, '').trim();
  if (!raw) return { mode: 'landing' };

  const lower = raw.toLowerCase();
  if (lower === 'diagnostic' || lower === 'student') {
    return { mode: 'student' };
  }
  if (lower.startsWith('diagnostic/') || lower.startsWith('student/')) {
    const track = raw.split('/')[1]?.trim();
    return { mode: 'student', track: track || undefined };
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

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(THEME_STORAGE_KEY) === 'dark';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  useEffect(() => {
    const onHashChange = () => {
      const next = parsePortalFromHash(Boolean(educatorToken));
      setPortalMode(next.mode);
      if (next.track) {
        setStudentInitialTrack(next.track);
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
    setPortalMode('student');
    const targetHash = trackId ? `#diagnostic/${encodeURIComponent(trackId)}` : '#diagnostic';
    if (window.location.hash !== targetHash) {
      window.history.pushState(null, '', targetHash);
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

  // ============================================================================
  // PORTAL MODE 1: PUBLIC LANDING PAGE (DEFAULT ENTRY)
  // ============================================================================
  if (portalMode === 'landing') {
    return (
      <LandingPortalView
        onStartStudentDiagnostic={navigateToStudentDiagnostic}
        onEnterStudio={navigateToStudio}
        darkMode={darkMode}
        onToggleDark={() => setDarkMode((d) => !d)}
      />
    );
  }

  // ============================================================================
  // PORTAL MODE 2: ISOLATED STUDENT DIAGNOSTIC PORTAL (QED v2.0 SPLIT-PANE)
  // ============================================================================
  if (portalMode === 'student') {
    return (
      <StudentDiagnosticPortal
        initialTrack={studentInitialTrack}
        darkMode={darkMode}
        onToggleDark={() => setDarkMode((d) => !d)}
        onNavigateLanding={() => navigateToLanding(false)}
        educatorToken={educatorToken}
        onEducatorAuthenticated={(token) => setEducatorToken(token)}
      />
    );
  }

  // ============================================================================
  // PORTAL MODE 3: SERVER-VERIFIED LAZY-LOADED EDUCATOR STUDIO
  // ============================================================================
  if (!educatorToken) {
    return (
      <LandingPortalView
        onStartStudentDiagnostic={navigateToStudentDiagnostic}
        onEnterStudio={navigateToStudio}
        darkMode={darkMode}
        onToggleDark={() => setDarkMode((d) => !d)}
      />
    );
  }

  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center gap-3 bg-[#FAF8F3] text-[#17161B] dark:bg-[#0A0E1A] dark:text-[#F3F4F6]">
          <Loader2 className="h-5 w-5 animate-spin" />
          <span>جاري فتح استوديو الأستاذ…</span>
        </div>
      }
    >
      <EducatorStudioShell
        educatorToken={educatorToken}
        darkMode={darkMode}
        onToggleDark={() => setDarkMode((d) => !d)}
        onExitStudio={() => navigateToLanding(true)}
        onOpenStudentPortal={() => navigateToStudentDiagnostic()}
      />
    </Suspense>
  );
}

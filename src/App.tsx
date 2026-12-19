import { Suspense, lazy, useEffect, useState } from 'react';
import { ArrowRight, Contrast, Loader2 } from 'lucide-react';
import { LandingPortalView } from './components/LandingPortalView';
import { QEDSymbolSvg } from './components/QEDBrandMark';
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
  // PORTAL MODE 2: ISOLATED STUDENT DIAGNOSTIC PORTAL (SERVER-AUTHORITATIVE)
  // ============================================================================
  if (portalMode === 'student') {
    return (
      <div
        className="min-h-screen bg-[#FDFCF9] text-[#141C1A] transition-colors dark:bg-[#0D1316] dark:text-[#EEF2F0]"
        style={{ fontFamily: "'Tajawal', system-ui, sans-serif" }}
      >
        <header className="no-print sticky top-0 z-30 border-b border-[#D9E0DC] bg-[#FDFCF9]/95 backdrop-blur dark:border-[#25333A] dark:bg-[#0D1316]/95">
          <div className="mx-auto flex h-[64px] max-w-[1040px] items-center justify-between gap-4 px-5">
            <button
              type="button"
              onClick={() => navigateToLanding(false)}
              className="inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap text-[17px] font-bold text-[#141C1A] dark:text-[#EEF2F0]"
              style={{ fontFamily: "'Alexandria', sans-serif" }}
            >
              <QEDSymbolSvg size={28} tone="emerald-tile" className="shrink-0" />
              <span>QED للرياضيات</span>
            </button>

            <div className="hidden text-sm font-medium text-[#4D5D57] sm:block dark:text-[#9AA9A3]">
              فضاء التلميذ · من الأولى ابتدائي إلى البكالوريا
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setDarkMode((d) => !d)}
                title={darkMode ? 'الوضع النهاري' : 'الوضع الليلي'}
                aria-label={darkMode ? 'التبديل إلى الوضع النهاري' : 'التبديل إلى الوضع الليلي'}
                className="inline-flex h-9 w-9 items-center justify-center rounded-[3px] border border-[#B6C2BC] bg-transparent text-[#141C1A] transition-colors hover:border-[#0B5D4B] hover:text-[#0B5D4B] dark:border-[#3A4D56] dark:text-[#EEF2F0] dark:hover:border-[#2EC4A6] dark:hover:text-[#2EC4A6]"
              >
                <Contrast className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => navigateToLanding(false)}
                className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-[3px] border border-[#B6C2BC] bg-transparent px-3.5 text-xs font-semibold text-[#141C1A] transition-colors hover:border-[#0B5D4B] hover:bg-[#EAF3F0] hover:text-[#0B5D4B] dark:border-[#3A4D56] dark:text-[#EEF2F0] dark:hover:border-[#2EC4A6] dark:hover:bg-[#142A27] dark:hover:text-[#2EC4A6]"
                style={{ fontFamily: "'Alexandria', sans-serif" }}
              >
                <ArrowRight className="h-4 w-4" />
                <span>الصفحة الرئيسية</span>
              </button>
            </div>
          </div>
        </header>

        <main>
          <StudentDiagnosticPortal initialTrack={studentInitialTrack} />
        </main>
      </div>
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

import React, { useEffect, useState } from 'react';
import {
  AppSidebar,
  DecompositionSubTab,
  DiagnosticsSubTab,
  StudioTab,
  UniverseMode,
} from './AppSidebar';
import { SkillUniverseView } from './SkillUniverseView';
import { LearningPathView } from './LearningPathView';
import { StudentDiagnosticView } from './StudentDiagnosticView';
import { ExamGeneratorView } from './ExamGeneratorView';
import { DecortiqueurView } from './DecortiqueurView';
import { ExerciseDecompositionView } from './ExerciseDecompositionView';
import { DiagnosticsAuditView } from './DiagnosticsAuditView';
import { QAReviewView } from './QAReviewView';
import { GoogleDriveView } from './GoogleDriveView';
import { BrandSubTab, BrandSystemView } from './BrandSystemView';
import { Textbook4AMActionPayload, Textbook4AMViewer } from './Textbook4AMViewer';
import { Textbook1ASViewer } from './Textbook1ASViewer';
import { Textbook2ASViewer } from './Textbook2ASViewer';
import { WorkflowTrackerView } from './WorkflowTrackerView';
import { TextbookAccessManager } from './TextbookAccessManager';
import { QEDMonogramV2 } from './QEDBrandMark';
import { buildDefaultDemoMastery } from '../lib/curriculum';
import { normalizeTextbookPageId } from '../lib/textbook4amMap';

const MASTERY_STORAGE_KEY = 'qed_studio_mastery_v1';

interface StoredMastery {
  student: string;
  mastery: Record<string, number>;
}

function loadInitialMastery(): StoredMastery {
  try {
    const raw = localStorage.getItem(MASTERY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StoredMastery;
      if (parsed && parsed.mastery && typeof parsed.mastery === 'object') {
        return parsed;
      }
    }
  } catch {
    // fallback to realistic demo student
  }
  return buildDefaultDemoMastery();
}

export interface EducatorStudioShellProps {
  educatorToken: string;
  darkMode: boolean;
  onToggleDark: () => void;
  onExitStudio: () => void;
  onOpenStudentPortal: (trackId?: string) => void;
  initialIntent?: {
    tab: 'universe' | 'decomposition' | 'textbook-4am';
    skillId?: string;
    nonce: number;
  } | null;
}

const EducatorStudioShell: React.FC<EducatorStudioShellProps> = ({
  educatorToken,
  darkMode,
  onToggleDark,
  onExitStudio,
  onOpenStudentPortal,
  initialIntent,
}) => {
  const [activeTab, setActiveTab] = useState<StudioTab>('universe');
  const [qaInitialTrack, setQaInitialTrack] = useState<string | undefined>(undefined);
  const [universeMode, setUniverseMode] = useState<UniverseMode>('explore');
  const [decompositionSubTab, setDecompositionSubTab] = useState<DecompositionSubTab>('4am');
  const [diagnosticsSubTab, setDiagnosticsSubTab] = useState<DiagnosticsSubTab>('qcm');
  const [brandSubTab, setBrandSubTab] = useState<BrandSubTab>('strategy');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(true);
  const [textbookPageId, setTextbookPageId] = useState<string>('page-cover');
  const [canvasCommand, setCanvasCommand] = useState<{
    type:
      | 'search'
      | 'diagnostic'
      | 'explore_halmos'
      | 'mastery'
      | 'filter'
      | 'labels'
      | 'import'
      | 'reset';
    nonce: number;
  } | null>(null);

  const [targetSkillId, setTargetSkillId] = useState<string>('4AM-007');
  const [mapFocusRequest, setMapFocusRequest] = useState<{
    skillId?: string;
    traceExerciseId?: string;
    nonce: number;
  } | null>(null);
  const [decortiqueurJump, setDecortiqueurJump] = useState<{
    exerciseId: string;
    stepId?: string;
    nonce: number;
  } | null>(null);
  const [qaRevision, setQaRevision] = useState<number>(0);
  const [masteryState, setMasteryState] = useState<StoredMastery>(loadInitialMastery);

  useEffect(() => {
    if (!initialIntent) return;
    setActiveTab(initialIntent.tab);
    if (initialIntent.tab === 'universe' && initialIntent.skillId) {
      setUniverseMode('explore');
      setMapFocusRequest({ skillId: initialIntent.skillId, nonce: initialIntent.nonce });
    } else if (initialIntent.tab === 'decomposition') {
      setDecompositionSubTab('4am');
    }
  }, [initialIntent]);

  const handleUpdateMastery = (student: string, mastery: Record<string, number>) => {
    const next: StoredMastery = { student, mastery };
    setMasteryState(next);
    try {
      localStorage.setItem(MASTERY_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const handleUpdateSingleSkillMastery = (skillId: string, value: number) => {
    handleUpdateMastery(masteryState.student, {
      ...masteryState.mastery,
      [skillId]: value,
    });
  };

  const handleOpenLearningPath = (skillId: string) => {
    setTargetSkillId(skillId);
    setActiveTab('path');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenSkillOnMap = (skillId: string) => {
    setActiveTab('universe');
    setUniverseMode('explore');
    setMapFocusRequest({ skillId, nonce: Date.now() });
  };

  const handleTraceExerciseOnMap = (exerciseId: string) => {
    setActiveTab('universe');
    setUniverseMode('explore');
    setMapFocusRequest({ traceExerciseId: exerciseId, nonce: Date.now() });
  };

  const handleOpenExerciseInDecortiqueur = (exerciseId: string, stepId?: string) => {
    setActiveTab('decomposition');
    setDecompositionSubTab('4am');
    setDecortiqueurJump({ exerciseId, stepId, nonce: Date.now() });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenTextbook4AM = (pageId?: string) => {
    setTextbookPageId(normalizeTextbookPageId(pageId));
    setActiveTab('textbook-4am');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleTextbookAction = (payload: Textbook4AMActionPayload) => {
    if (payload.action === 'diagnostic') {
      onOpenStudentPortal(payload.track || '4AM');
      return;
    }
    if (payload.action === 'decortiqueur') {
      setActiveTab('decomposition');
      setDecompositionSubTab('4am');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (payload.action === 'skill-map') {
      if (payload.skillId) {
        handleOpenSkillOnMap(payload.skillId);
      } else {
        setActiveTab('universe');
        setUniverseMode('explore');
      }
    }
  };

  const isFullBleedCanvas =
    activeTab === 'textbook-4am' ||
    activeTab === 'textbook-1as' ||
    activeTab === 'textbook-2as' ||
    (activeTab === 'universe' && (universeMode === 'explore' || universeMode === 'tour'));

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#14201A] transition-colors lg:flex">
      <AppSidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        universeMode={universeMode}
        onSelectUniverseMode={setUniverseMode}
        decompositionSubTab={decompositionSubTab}
        onSelectDecompositionSubTab={setDecompositionSubTab}
        diagnosticsSubTab={diagnosticsSubTab}
        onSelectDiagnosticsSubTab={setDiagnosticsSubTab}
        brandSubTab={brandSubTab}
        onSelectBrandSubTab={setBrandSubTab}
        onDispatchCanvasCommand={(type) => setCanvasCommand({ type, nonce: Date.now() })}
        darkMode={darkMode}
        onToggleDark={onToggleDark}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        onOpenLanding={onExitStudio}
        onOpenStudentPortal={() => onOpenStudentPortal()}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Unified 56px Teacher Header (design/DESIGN.md & Quality.png) */}
        <header
          dir="rtl"
          className="no-print sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-4 border-b border-[#DDD9D0] bg-[#FAF9F6] px-4 sm:px-6"
        >
          <div className="flex h-full min-w-0 items-center gap-5 overflow-x-auto">
            <div className="flex shrink-0 items-center gap-3">
              <QEDMonogramV2 size={18} />
              <span className="text-[14px] font-bold text-[#14201A]">فضاء الأستاذ</span>
            </div>

            <nav className="flex h-full items-center gap-5" aria-label="تبويبات فضاء الأستاذ">
              {(
                [
                  { id: 'universe', label: 'خريطة المهارات' },
                  { id: 'workflow', label: 'متابعة الجودة' },
                  { id: 'qa', label: 'المراجعة والاعتماد' },
                  { id: 'decomposition', label: 'تفكيك التمارين' },
                  { id: 'textbook-access', label: 'صلاحيات الأساتذة' },
                ] as const
              ).map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`relative flex h-full shrink-0 items-center whitespace-nowrap text-[13.5px] transition-colors ${
                      isActive
                        ? 'font-bold text-[#14201A]'
                        : 'font-medium text-[#5C655F] hover:text-[#14201A]'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {isActive && (
                      <span className="absolute inset-x-0 bottom-0 h-[3px] bg-[#1F6F80]" />
                    )}
                  </button>
                );
              })}
            </nav>
          </div>
        </header>

        <main className={`min-w-0 flex-1 ${isFullBleedCanvas ? '' : 'pb-10'}`}>
        {activeTab === 'workflow' && (
          <WorkflowTrackerView
            educatorToken={educatorToken}
            qaRevision={qaRevision}
            onNavigateTab={(tab, opts) => {
              if (tab === 'qa' && opts?.track) {
                setQaInitialTrack(opts.track);
              }
              setActiveTab(tab);
            }}
            onOpenStudentDiagnostic={(track) => onOpenStudentPortal(track)}
          />
        )}

        {activeTab === 'universe' && (
          <SkillUniverseView
            mode={universeMode}
            onChangeMode={setUniverseMode}
            onOpenLearningPath={handleOpenLearningPath}
            onOpenExerciseInDecortiqueur={handleOpenExerciseInDecortiqueur}
            studentMastery={masteryState.mastery}
            studentName={masteryState.student}
            onUpdateMastery={handleUpdateMastery}
            canvasCommand={canvasCommand}
            focusRequest={mapFocusRequest}
          />
        )}

        {activeTab === 'path' && (
          <LearningPathView
            targetSkillId={targetSkillId}
            onChangeTargetSkill={setTargetSkillId}
            studentMastery={masteryState.mastery}
            studentName={masteryState.student}
            onUpdateMasterySkill={handleUpdateSingleSkillMastery}
            onReplaceMastery={handleUpdateMastery}
            onOpenSkillOnMap={handleOpenSkillOnMap}
          />
        )}

        {activeTab === 'student-diagnostic' && (
          <StudentDiagnosticView
            educatorToken={educatorToken}
            studentName={masteryState.student}
            studentMastery={masteryState.mastery}
            onApplyDiagnosticMastery={handleUpdateMastery}
            onOpenLearningPath={handleOpenLearningPath}
            onOpenSkillOnMap={handleOpenSkillOnMap}
            onOpenExerciseInDecortiqueur={handleOpenExerciseInDecortiqueur}
          />
        )}

        {activeTab === 'textbook-1as' && (
          <Textbook1ASViewer
            darkMode={darkMode}
            onStartDiagnostic={(track) => onOpenStudentPortal(track || '1AS-ST')}
            embeddedInStudio
          />
        )}

        {activeTab === 'textbook-2as' && (
          <Textbook2ASViewer
            darkMode={darkMode}
            onStartDiagnostic={(track) => onOpenStudentPortal(track || '2AS-SCI')}
            embeddedInStudio
          />
        )}

        {activeTab === 'textbook-4am' && (
          <Textbook4AMViewer
            initialPageId={textbookPageId}
            darkMode={darkMode}
            onStartDiagnostic={(track) => onOpenStudentPortal(track || '4AM')}
            onTextbookAction={handleTextbookAction}
            embeddedInStudio
          />
        )}

        {activeTab === 'textbook-access' && (
          <TextbookAccessManager educatorToken={educatorToken} />
        )}

        {activeTab === 'exam' && (
          <ExamGeneratorView
            qaRevision={qaRevision}
            studentMastery={masteryState.mastery}
            onApplyMasteryTemplate={(name, mastery) => {
              handleUpdateMastery(name, { ...masteryState.mastery, ...mastery });
            }}
          />
        )}

        {activeTab === 'decomposition' &&
          (decompositionSubTab === '4am' ? (
            <DecortiqueurView
              jumpRequest={decortiqueurJump}
              onTraceOnSkillMap={handleTraceExerciseOnMap}
              onOpenTextbook4AM={handleOpenTextbook4AM}
            />
          ) : (
            <ExerciseDecompositionView onOpenLearningPath={handleOpenLearningPath} />
          ))}

        {activeTab === 'diagnostics' && (
          <DiagnosticsAuditView
            subTab={diagnosticsSubTab}
            onOpenLearningPath={handleOpenLearningPath}
          />
        )}

        {activeTab === 'drive' && (
          <GoogleDriveView
            educatorToken={educatorToken}
            studentName={masteryState.student}
            studentMastery={masteryState.mastery}
            targetSkillId={targetSkillId}
            onApplyMastery={handleUpdateMastery}
            onSyncComplete={() => setQaRevision((r) => r + 1)}
            onOpenExerciseInDecortiqueur={handleOpenExerciseInDecortiqueur}
          />
        )}

        {activeTab === 'qa' && (
          <QAReviewView
            educatorToken={educatorToken}
            qaRevision={qaRevision}
            initialTrack={qaInitialTrack}
            onQAChanged={() => setQaRevision((r) => r + 1)}
          />
        )}

        {activeTab === 'brand' && <BrandSystemView subTab={brandSubTab} />}
        </main>
      </div>
    </div>
  );
};

export default EducatorStudioShell;

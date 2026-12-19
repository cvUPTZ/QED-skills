import React, { useState } from 'react';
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
import { buildDefaultDemoMastery } from '../lib/curriculum';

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
  onOpenStudentPortal: () => void;
}

const EducatorStudioShell: React.FC<EducatorStudioShellProps> = ({
  educatorToken,
  darkMode,
  onToggleDark,
  onExitStudio,
  onOpenStudentPortal,
}) => {
  const [activeTab, setActiveTab] = useState<StudioTab>('universe');
  const [universeMode, setUniverseMode] = useState<UniverseMode>('explore');
  const [decompositionSubTab, setDecompositionSubTab] = useState<DecompositionSubTab>('4am');
  const [diagnosticsSubTab, setDiagnosticsSubTab] = useState<DiagnosticsSubTab>('qcm');
  const [brandSubTab, setBrandSubTab] = useState<BrandSubTab>('strategy');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(true);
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

  const isFullBleedCanvas =
    activeTab === 'universe' && (universeMode === 'explore' || universeMode === 'tour');

  return (
    <div className="min-h-screen bg-[#FAF8F3] text-[#17161B] transition-colors lg:flex dark:bg-[#0A0E1A] dark:text-[#F3F4F6]">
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
        onOpenStudentPortal={onOpenStudentPortal}
      />

      <main className={`min-w-0 flex-1 ${isFullBleedCanvas ? '' : 'pb-10'}`}>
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
            qaRevision={qaRevision}
            onQAChanged={() => setQaRevision((r) => r + 1)}
          />
        )}

        {activeTab === 'brand' && <BrandSystemView subTab={brandSubTab} />}
      </main>
    </div>
  );
};

export default EducatorStudioShell;

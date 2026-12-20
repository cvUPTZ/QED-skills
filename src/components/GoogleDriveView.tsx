import React, { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Download,
  ExternalLink,
  FileCode2,
  FileText,
  Folder,
  FolderSearch,
  GitBranch,
  HardDrive,
  Loader2,
  LogOut,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  DriveAuthError,
  DriveFileItem,
  QedDriveFileKind,
  deleteDriveFile,
  findDriveFoldersByName,
  formatDriveDate,
  formatDriveSize,
  googleSignIn,
  initAuth,
  listDriveFiles,
  logoutGoogle,
  readDriveFileBase64,
  readDriveFileText,
  saveJsonToDrive,
} from '../lib/googleDrive';
import { buildLearningPath } from '../lib/pathPlanner';
import {
  DecortiqueurExercise,
  getNodeTypeForStep,
  loadMergedLibrary,
  parseImportedLibrary,
  parseStatementSegments,
  saveCustomImportedExercises,
} from '../lib/decortiqueur';
import {
  STEP_EVIDENCE_STORAGE_KEY,
  readStepEvidence,
} from '../lib/decortiqueurBridge';

const HALMOS_STAMPS_KEY = 'qed_halmos_stamps_v1';
const FOLDER_MIME = 'application/vnd.google-apps.folder';
const PDF_MIME = 'application/pdf';

const GRADE_HINT_OPTIONS = [
  { value: '', label: 'المستوى: تلقائي' },
  { value: '1AP', label: '1AP' },
  { value: '2AP', label: '2AP' },
  { value: '3AP', label: '3AP' },
  { value: '4AP', label: '4AP' },
  { value: '5AP', label: '5AP' },
  { value: '1AM', label: '1AM' },
  { value: '2AM', label: '2AM' },
  { value: '3AM', label: '3AM' },
  { value: '4AM', label: '4AM / BEM' },
  { value: '1AS', label: '1AS' },
  { value: '2AS', label: '2AS' },
  { value: '3AS', label: '3AS / BAC' },
];

type DriveScopeMode = 'all' | 'pdf' | 'qed';

interface GoogleDriveViewProps {
  studentName: string;
  studentMastery: Record<string, number>;
  targetSkillId: string;
  educatorToken?: string;
  onApplyMastery: (student: string, mastery: Record<string, number>) => void;
  onSyncComplete?: () => void;
  onOpenExerciseInDecortiqueur?: (exerciseId: string, stepId?: string) => void;
}

interface PendingConfirm {
  kind: 'delete' | 'overwrite';
  file: DriveFileItem;
  overwritePayload?: {
    data: unknown;
    qedKind: QedDriveFileKind;
    summaryLabel: string;
  };
}

interface DecorticationLogItem {
  fileId: string;
  fileName: string;
  status: 'pending' | 'downloading' | 'analyzing' | 'done' | 'error';
  extractedCount?: number;
  detectedGrade?: string;
  error?: string;
}

const KIND_LABELS: Record<string, string> = {
  mastery: 'ملف إتقان',
  path: 'مسار تعلّمي',
  exercises: 'مكتبة تمارين K–12',
  decorticated: 'تمارين dzexams مفكّكة',
  backup: 'نسخة شاملة',
};

const GoogleGIcon: React.FC = () => (
  <svg
    version="1.1"
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 48 48"
    className="h-4 w-4 shrink-0"
    aria-hidden="true"
  >
    <path
      fill="#EA4335"
      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
    />
    <path
      fill="#4285F4"
      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
    />
    <path
      fill="#FBBC05"
      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
    />
    <path
      fill="#34A853"
      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
    />
    <path fill="none" d="M0 0h48v48H0z" />
  </svg>
);

const SafeMathStatement: React.FC<{ html: string }> = ({ html }) => {
  const segments = parseStatementSegments(html);
  return (
    <>
      {segments.map((seg, idx) =>
        seg.isMath ? (
          <span
            key={idx}
            dir="ltr"
            className="font-mono-math mx-0.5 inline-block rounded-[3px] bg-[#EFEAE0]/70 px-1 py-0.5 text-[0.92em] font-semibold text-[#17161B] dark:bg-[#1A2133] dark:text-[#F3F4F6]"
          >
            {seg.text}
          </span>
        ) : (
          <React.Fragment key={idx}>{seg.text}</React.Fragment>
        )
      )}
    </>
  );
};

function isPdfFile(file: DriveFileItem): boolean {
  return file.mimeType === PDF_MIME || file.name.toLowerCase().endsWith('.pdf');
}

export const GoogleDriveView: React.FC<GoogleDriveViewProps> = ({
  studentName,
  studentMastery,
  targetSkillId,
  educatorToken,
  onApplyMastery,
  onSyncComplete,
  onOpenExerciseInDecortiqueur,
}) => {
  // Mandatory signed-out gate states
  const [isCheckingAuth, setIsCheckingAuth] = useState<boolean>(true);
  const [needsAuth, setNeedsAuth] = useState<boolean>(true);
  const [user, setUser] = useState<User | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState<boolean>(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  // Live Drive browser state
  const [files, setFiles] = useState<DriveFileItem[]>([]);
  const [nextPageToken, setNextPageToken] = useState<string | undefined>(undefined);
  const [loadingFiles, setLoadingFiles] = useState<boolean>(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const [scopeMode, setScopeMode] = useState<DriveScopeMode>('all');
  const [searchInput, setSearchInput] = useState<string>('');
  const [appliedSearch, setAppliedSearch] = useState<string>('');
  const [folderStack, setFolderStack] = useState<Array<{ id: string; name: string }>>([]);

  // DzExams PDF selection & Gemini decortication pipeline state
  const [selectedPdfMap, setSelectedPdfMap] = useState<Record<string, DriveFileItem>>({});
  const [gradeHint, setGradeHint] = useState<string>('');
  const [isDecorticating, setIsDecorticating] = useState<boolean>(false);
  const [decorticationLogs, setDecorticationLogs] = useState<DecorticationLogItem[]>([]);
  const [extractedExercises, setExtractedExercises] = useState<DecortiqueurExercise[]>([]);
  const [expandedExIds, setExpandedExIds] = useState<Record<string, boolean>>({});
  const [savedToQedIds, setSavedToQedIds] = useState<Record<string, boolean>>({});

  // Preview & mandatory confirmation dialog state
  const [previewFile, setPreviewFile] = useState<{ file: DriveFileItem; content: string } | null>(
    null
  );
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);

  const currentFolderId = folderStack.length > 0 ? folderStack[folderStack.length - 1].id : null;
  const currentFolderPath = folderStack.map((f) => f.name).join(' / ');
  const selectedPdfs = Object.values(selectedPdfMap);

  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser) => {
        setUser(signedInUser);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      () => {
        setUser(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, []);

  const fetchFiles = useCallback(
    async (opts?: { append?: boolean; pageToken?: string }) => {
      setLoadingFiles(true);
      setErrorMsg(null);
      try {
        const res = await listDriveFiles({
          search: appliedSearch,
          folderId: scopeMode === 'qed' ? null : currentFolderId,
          qedOnly: scopeMode === 'qed',
          pdfsOnly: scopeMode === 'pdf',
          pageToken: opts?.pageToken,
          pageSize: 50,
        });
        setFiles((prev) => (opts?.append ? [...prev, ...res.files] : res.files));
        setNextPageToken(res.nextPageToken);
      } catch (err) {
        if (err instanceof DriveAuthError) {
          setNeedsAuth(true);
          setAuthNotice(err.message);
        } else {
          setErrorMsg(err instanceof Error ? err.message : 'تعذّر جلب ملفات Google Drive.');
        }
      } finally {
        setLoadingFiles(false);
      }
    },
    [appliedSearch, currentFolderId, scopeMode]
  );

  useEffect(() => {
    if (!needsAuth && !isCheckingAuth) {
      void fetchFiles();
    }
  }, [needsAuth, isCheckingAuth, fetchFiles]);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    setErrorMsg(null);
    try {
      const result = await googleSignIn();
      setUser(result.user);
      setNeedsAuth(false);
    } catch {
      setAuthNotice('تم إلغاء تسجيل الدخول أو حظره. يُرجى السماح بالنوافذ المنبثقة والمحاولة مجدداً.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await logoutGoogle();
    setUser(null);
    setFiles([]);
    setNextPageToken(undefined);
    setPreviewFile(null);
    setFolderStack([]);
    setSelectedPdfMap({});
    setStatusNotice(null);
    setNeedsAuth(true);
  };

  // One-click jump to the user's `dzexams` folder on Google Drive
  const handleJumpToDzExams = async () => {
    setBusyAction('find-dzexams');
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const matches = await findDriveFoldersByName('dzexams');
      if (matches.length === 0) {
        setErrorMsg(
          'لم يُعثر على مجلد باسم «dzexams» في حساب Google Drive هذا. يمكنك تصفّح المجلدات يدوياً أو البحث بالاسم.'
        );
        return;
      }
      const target = matches[0];
      setScopeMode('pdf');
      setSearchInput('');
      setAppliedSearch('');
      setFolderStack([{ id: target.id, name: target.name }]);
      setStatusNotice(
        matches.length > 1
          ? `تم فتح مجلد «${target.name}» (وُجد ${matches.length} مجلدات مطابقة). اختر أي ملف PDF لتفكيك تمارينه.`
          : `تم فتح مجلد «${target.name}». اختر ملفاً أو عدة ملفات PDF لتفكيك تمارينها واستخراج خطواتها.`
      );
    } catch (err) {
      if (err instanceof DriveAuthError) {
        setNeedsAuth(true);
        setAuthNotice(err.message);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'تعذّر البحث عن مجلد dzexams.');
      }
    } finally {
      setBusyAction(null);
    }
  };

  const togglePdfSelected = (file: DriveFileItem) => {
    setSelectedPdfMap((prev) => {
      const next = { ...prev };
      if (next[file.id]) delete next[file.id];
      else next[file.id] = file;
      return next;
    });
  };

  const selectAllVisiblePdfs = () => {
    const visiblePdfs = files.filter(isPdfFile);
    if (visiblePdfs.length === 0) return;
    setSelectedPdfMap((prev) => {
      const next = { ...prev };
      for (const f of visiblePdfs) next[f.id] = f;
      return next;
    });
  };

  // Core Pipeline: Download PDF from Drive -> Server-side Gemini Interactions API -> Validated Decortiqueur Exercises
  const runDecorticationQueue = async (targets: DriveFileItem[]) => {
    if (targets.length === 0 || isDecorticating) return;
    setIsDecorticating(true);
    setErrorMsg(null);
    setStatusNotice(null);
    setPreviewFile(null);

    const initialLogs: DecorticationLogItem[] = targets.map((f) => ({
      fileId: f.id,
      fileName: f.name,
      status: 'pending',
    }));
    setDecorticationLogs(initialLogs);

    let totalExtracted = 0;

    for (const file of targets) {
      setDecorticationLogs((prev) =>
        prev.map((item) => (item.fileId === file.id ? { ...item, status: 'downloading' } : item))
      );

      try {
        const pdfBase64 = await readDriveFileBase64(file.id);

        setDecorticationLogs((prev) =>
          prev.map((item) => (item.fileId === file.id ? { ...item, status: 'analyzing' } : item))
        );

        const res = await fetch('/api/decorticate-pdf', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(educatorToken ? { Authorization: `Bearer ${educatorToken}` } : {}),
          },
          body: JSON.stringify({
            pdfBase64,
            fileName: file.name,
            driveFileId: file.id,
            gradeHint,
            folderPath: currentFolderPath,
          }),
        });

        const payload = (await res.json().catch(() => ({}))) as {
          error?: string;
          detectedGrade?: string;
          exercises?: unknown[];
        };

        if (!res.ok) {
          throw new Error(payload.error || `فشل التفكيك (${res.status}).`);
        }

        const parsed = parseImportedLibrary(payload.exercises ?? []);
        if (parsed.ok.length === 0) {
          throw new Error(
            parsed.bad.length > 0
              ? `تعذّر التحقق من التمارين المستخرجة: ${parsed.bad[0]}`
              : 'لم تُستخرج تمارين صالحة من هذا الملف.'
          );
        }

        totalExtracted += parsed.ok.length;
        setExtractedExercises((prev) => {
          const merged = [...prev];
          for (const ex of parsed.ok) {
            const idx = merged.findIndex((x) => x.id === ex.id);
            if (idx >= 0) merged[idx] = ex;
            else merged.push(ex);
          }
          return merged;
        });

        // Auto-expand the very first extracted exercise so the user immediately sees the steps
        setExpandedExIds((prev) => ({ ...prev, [parsed.ok[0].id]: true }));

        setDecorticationLogs((prev) =>
          prev.map((item) =>
            item.fileId === file.id
              ? {
                  ...item,
                  status: 'done',
                  extractedCount: parsed.ok.length,
                  detectedGrade: payload.detectedGrade,
                }
              : item
          )
        );
      } catch (err) {
        if (err instanceof DriveAuthError) {
          setNeedsAuth(true);
          setAuthNotice(err.message);
          setIsDecorticating(false);
          return;
        }
        const message = err instanceof Error ? err.message : 'تعذّر تفكيك ملف PDF.';
        setDecorticationLogs((prev) =>
          prev.map((item) =>
            item.fileId === file.id ? { ...item, status: 'error', error: message } : item
          )
        );
      }
    }

    setIsDecorticating(false);
    if (totalExtracted > 0) {
      setStatusNotice(
        `تم تفكيك ${totalExtracted} تمريناً بجميع خطواتها الذرّية ومهاراتها. يمكنك الآن إضافتها إلى مكتبة QED أو حفظها في Google Drive.`
      );
    }
  };

  const handleSaveExtractedToQed = (subset?: DecortiqueurExercise[], openFirst = false) => {
    const list = subset ?? extractedExercises;
    if (list.length === 0) return;
    saveCustomImportedExercises(list);
    setSavedToQedIds((prev) => {
      const next = { ...prev };
      for (const ex of list) next[ex.id] = true;
      return next;
    });
    onSyncComplete?.();
    setStatusNotice(
      `تمت إضافة ${list.length} تمريناً مفكّكاً إلى مكتبة التفكيك وربطها بخريطة المهارات الوطنية.`
    );
    if (openFirst && list[0] && onOpenExerciseInDecortiqueur) {
      onOpenExerciseInDecortiqueur(list[0].id);
    }
  };

  const handleSaveExtractedToDrive = async () => {
    if (extractedExercises.length === 0) return;
    setBusyAction('save-extracted-drive');
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const stamp = new Date().toISOString().slice(0, 10);
      const saved = await saveJsonToDrive({
        fileName: `qed-dzexams-decorticated-${stamp}.json`,
        kind: 'decorticated',
        folderId: scopeMode === 'qed' ? null : currentFolderId,
        data: {
          app: 'qed-studio',
          kind: 'decorticated',
          source: 'dzexams',
          folderPath: currentFolderPath || 'dzexams',
          exportedAt: new Date().toISOString(),
          count: extractedExercises.length,
          exercises: extractedExercises,
        },
      });
      setStatusNotice(
        `تم حفظ بيانات ${extractedExercises.length} تمريناً مفكّكاً في Google Drive باسم «${saved.name}».`
      );
      await fetchFiles();
    } catch (err) {
      if (err instanceof DriveAuthError) {
        setNeedsAuth(true);
        setAuthNotice(err.message);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'تعذّر حفظ ملف JSON في Google Drive.');
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadExtractedJson = () => {
    if (extractedExercises.length === 0) return;
    const stamp = new Date().toISOString().slice(0, 10);
    const blob = new Blob(
      [
        JSON.stringify(
          {
            app: 'qed-studio',
            kind: 'decorticated',
            source: 'dzexams',
            exportedAt: new Date().toISOString(),
            count: extractedExercises.length,
            exercises: extractedExercises,
          },
          null,
          2
        ),
      ],
      { type: 'application/json;charset=utf-8' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `qed-dzexams-decorticated-${stamp}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Build authentic QED payloads to save into Google Drive
  const buildQedPayload = (
    kind: QedDriveFileKind
  ): { fileName: string; data: unknown; label: string } => {
    const stamp = new Date().toISOString().slice(0, 10);
    if (kind === 'mastery') {
      return {
        fileName: `qed-mastery-${stamp}.json`,
        label: 'ملف إتقان التلميذ',
        data: {
          app: 'qed-studio',
          kind: 'mastery',
          exportedAt: new Date().toISOString(),
          student: studentName,
          mastery: studentMastery,
        },
      };
    }
    if (kind === 'path') {
      const plan = buildLearningPath(targetSkillId, studentMastery, true);
      return {
        fileName: `qed-learning-path-${targetSkillId}-${stamp}.json`,
        label: `خطة المسار التعلّمي (${targetSkillId})`,
        data: {
          app: 'qed-studio',
          kind: 'path',
          exportedAt: new Date().toISOString(),
          student: studentName,
          targetSkillId,
          plan: plan
            ? {
                target: plan.target.id,
                targetName: plan.target.name,
                totalMinutes: plan.totalMinutes,
                steps: plan.nodes.map((n) => ({
                  order: n.depth,
                  skill_id: n.skill.id,
                  skill_name: n.skill.name,
                  phase: n.phase,
                  skipped: n.skipped,
                  mastery: n.mastery,
                  minutes: n.estimatedMinutes,
                })),
              }
            : null,
        },
      };
    }
    if (kind === 'exercises' || kind === 'decorticated') {
      const merged = loadMergedLibrary();
      return {
        fileName: `qed-exercises-${stamp}.json`,
        label: `مكتبة التمارين المفكّكة (${merged.exercises.length} تمريناً)`,
        data: {
          app: 'qed-studio',
          kind,
          version: 1,
          exportedAt: new Date().toISOString(),
          exercises: merged.exercises,
        },
      };
    }

    let halmosStamps: string[] = [];
    try {
      const raw = localStorage.getItem(HALMOS_STAMPS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) halmosStamps = parsed.map(String);
      }
    } catch {
      // ignore
    }
    return {
      fileName: `qed-studio-backup-${stamp}.json`,
      label: 'نسخة احتياطية كاملة لاستوديو QED',
      data: {
        app: 'qed-studio',
        kind: 'backup',
        qedBackup: true,
        exportedAt: new Date().toISOString(),
        student: studentName,
        mastery: studentMastery,
        halmosStamps,
        stepEvidence: readStepEvidence(),
      },
    };
  };

  const handleSaveNewToDrive = async (kind: QedDriveFileKind) => {
    const payload = buildQedPayload(kind);
    setBusyAction(`save-${kind}`);
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const saved = await saveJsonToDrive({
        fileName: payload.fileName,
        data: payload.data,
        kind,
        folderId: scopeMode === 'qed' ? null : currentFolderId,
      });
      setStatusNotice(`تم حفظ «${saved.name}» بنجاح في Google Drive.`);
      await fetchFiles();
    } catch (err) {
      if (err instanceof DriveAuthError) {
        setNeedsAuth(true);
        setAuthNotice(err.message);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'تعذّر حفظ الملف في Google Drive.');
      }
    } finally {
      setBusyAction(null);
    }
  };

  // Explicit user confirmation modal trigger before overwriting an existing file
  const requestOverwriteFile = (file: DriveFileItem) => {
    const detectedKind = (file.appProperties?.kind as QedDriveFileKind) || 'backup';
    const payload = buildQedPayload(detectedKind);
    setPendingConfirm({
      kind: 'overwrite',
      file,
      overwritePayload: {
        data: payload.data,
        qedKind: detectedKind,
        summaryLabel: payload.label,
      },
    });
  };

  // Explicit user confirmation modal trigger before deleting a file
  const requestDeleteFile = (file: DriveFileItem) => {
    setPendingConfirm({ kind: 'delete', file });
  };

  const executeConfirmedAction = async () => {
    if (!pendingConfirm) return;
    const action = pendingConfirm;
    setPendingConfirm(null);
    setBusyAction(`${action.kind}-${action.file.id}`);
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      if (action.kind === 'delete') {
        await deleteDriveFile(action.file.id);
        setStatusNotice(`تم حذف الملف «${action.file.name}» من Google Drive.`);
        if (previewFile?.file.id === action.file.id) setPreviewFile(null);
      } else if (action.kind === 'overwrite' && action.overwritePayload) {
        await saveJsonToDrive({
          fileName: action.file.name,
          data: action.overwritePayload.data,
          kind: action.overwritePayload.qedKind,
          existingFileId: action.file.id,
        });
        setStatusNotice(`تم تحديث محتوى «${action.file.name}» في Google Drive.`);
      }
      await fetchFiles();
    } catch (err) {
      if (err instanceof DriveAuthError) {
        setNeedsAuth(true);
        setAuthNotice(err.message);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'تعذّر تنفيذ العملية على Google Drive.');
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleLoadIntoQed = async (file: DriveFileItem) => {
    setBusyAction(`load-${file.id}`);
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const text = await readDriveFileText(file.id);
      const parsed = JSON.parse(text);

      // Case 1: Full QED Studio Backup
      if (parsed && typeof parsed === 'object' && parsed.qedBackup) {
        const restoredParts: string[] = [];
        if (parsed.mastery && typeof parsed.mastery === 'object') {
          onApplyMastery(
            typeof parsed.student === 'string' ? parsed.student : studentName,
            parsed.mastery
          );
          restoredParts.push(`إتقان ${Object.keys(parsed.mastery).length} مهارة`);
        }
        if (Array.isArray(parsed.halmosStamps)) {
          try {
            localStorage.setItem(HALMOS_STAMPS_KEY, JSON.stringify(parsed.halmosStamps));
            restoredParts.push(`${parsed.halmosStamps.length} ختم هالموس`);
          } catch {
            // ignore
          }
        }
        if (parsed.stepEvidence && typeof parsed.stepEvidence === 'object') {
          try {
            localStorage.setItem(STEP_EVIDENCE_STORAGE_KEY, JSON.stringify(parsed.stepEvidence));
            window.dispatchEvent(new CustomEvent('qed-step-evidence-changed'));
            restoredParts.push('أدلة تفكيك التمارين');
          } catch {
            // ignore
          }
        }
        onSyncComplete?.();
        setStatusNotice(
          `تمت استعادة النسخة الاحتياطية من «${file.name}» (${restoredParts.join(' · ') || 'مكتمل'}).`
        );
        return;
      }

      // Case 2: Decomposed Exercises JSON (4AM or DzExams decorticated)
      if (
        (parsed && typeof parsed === 'object' && Array.isArray(parsed.exercises)) ||
        (Array.isArray(parsed) && parsed.length > 0 && parsed[0]?.steps)
      ) {
        const res = parseImportedLibrary(parsed);
        if (res.ok.length > 0) {
          saveCustomImportedExercises(res.ok);
          onSyncComplete?.();
          setStatusNotice(
            `تم استيراد ${res.ok.length} تمريناً مفكّكاً من «${file.name}» إلى مكتبة التفكيك وخريطة المهارات.`
          );
          return;
        }
      }

      // Case 3: Student Mastery JSON
      const candidateMastery: Record<string, unknown> | null =
        parsed && typeof parsed === 'object' && parsed.mastery && typeof parsed.mastery === 'object'
          ? parsed.mastery
          : parsed && typeof parsed === 'object' && !Array.isArray(parsed)
            ? parsed
            : null;
      if (candidateMastery) {
        const cleaned: Record<string, number> = {};
        for (const [k, v] of Object.entries(candidateMastery)) {
          if (/^[1-5]AP-|^[1-4]AM-|^[1-3]AS-/.test(k)) {
            const num = Number(v);
            if (!Number.isNaN(num)) cleaned[k] = num > 1 ? num / 100 : num;
          }
        }
        if (Object.keys(cleaned).length > 0) {
          onApplyMastery(
            typeof parsed.student === 'string' ? parsed.student : studentName,
            cleaned
          );
          onSyncComplete?.();
          setStatusNotice(
            `تم تحميل ملف الإتقان من «${file.name}» (${Object.keys(cleaned).length} مهارة).`
          );
          return;
        }
      }

      setPreviewFile({ file, content: text });
      setStatusNotice(`تم فتح معاينة الملف «${file.name}».`);
    } catch (err) {
      if (err instanceof DriveAuthError) {
        setNeedsAuth(true);
        setAuthNotice(err.message);
      } else {
        setErrorMsg(
          err instanceof Error
            ? `تعذّر قراءة «${file.name}»: ${err.message}`
            : 'تعذّر قراءة هذا الملف.'
        );
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handlePreviewFile = async (file: DriveFileItem) => {
    setBusyAction(`preview-${file.id}`);
    setErrorMsg(null);
    try {
      const text = await readDriveFileText(file.id);
      setPreviewFile({ file, content: text.slice(0, 40000) });
    } catch (err) {
      if (err instanceof DriveAuthError) {
        setNeedsAuth(true);
        setAuthNotice(err.message);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'تعذّرت معاينة الملف.');
      }
    } finally {
      setBusyAction(null);
    }
  };

  // 1. Checking Auth State
  if (isCheckingAuth) {
    return (
      <section className="mx-auto flex min-h-[60vh] max-w-xl items-center justify-center px-4">
        <div className="flex items-center gap-2.5 rounded-md border border-[#E2DDD2] bg-[#FFFFFF] px-5 py-4 text-xs font-semibold text-[#64606E] dark:border-[#242C40] dark:bg-[#111624] dark:text-[#94A3B8]">
          <RefreshCw className="h-4 w-4 animate-spin text-[#6C22A6]" />
          <span>جارٍ التحقق من حالة الاتصال بـ Google Drive…</span>
        </div>
      </section>
    );
  }

  // 2. Signed-Out Connect Screen (Zero fake/mock Drive data)
  if (needsAuth) {
    return (
      <section className="mx-auto flex min-h-[75vh] max-w-2xl items-center justify-center px-4 py-8">
        <div className="w-full rounded-lg border border-[#E2DDD2] bg-[#FFFFFF] p-6 sm:p-8 dark:border-[#242C40] dark:bg-[#111624]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-[#E2DDD2] bg-[#FAF8F3] text-[#6C22A6] dark:border-[#242C40] dark:bg-[#0D1322] dark:text-[#C084FC]">
              <HardDrive className="h-5 w-5" />
            </div>
            <div>
              <div className="text-[11px] font-bold text-[#6C22A6] dark:text-[#C084FC]">
                Google Drive · مجلد dzexams · استوديو QED
              </div>
              <h1 className="text-lg font-bold text-[#17161B] sm:text-xl dark:text-[#F3F4F6]">
                ربط Google Drive وتفكيك مواضيع dzexams PDF
              </h1>
            </div>
          </div>

          <p className="mt-3 text-xs leading-relaxed text-[#64606E] sm:text-sm dark:text-[#94A3B8]">
            سجّل الدخول بحسابك على Google للوصول المباشر إلى مجلد <strong>dzexams</strong> واستخراج
            التمارين وتفكيك خطواتها الذرّية داخل استوديو QED:
          </p>

          <ul className="mt-3 space-y-1.5 border-y border-[#EFEAE0] py-3 text-xs text-[#17161B] dark:border-[#1E2436] dark:text-[#E6E9F0]">
            <li>• انتقال فوري بنقرة واحدة إلى مجلد dzexams وتصفّح جميع ملفات PDF والمجلدات الفرعية.</li>
            <li>
              • تفكيك ملفات PDF (مفردة أو بالدفعة) لاستخراج التمارين، الخطوات الذرّية (DAG)، مهارات
              المنهاج الجزائري (1AP–3AS)، الفخاخ، المسابير الفارقة، والتلميحات الأربع.
            </li>
            <li>
              • إدراج التمارين المفكّكة مباشرة في مكتبة QED وخريطة المهارات، وحفظها كملف JSON منظم في
              Google Drive للاستعمال اللاحق.
            </li>
          </ul>

          {authNotice && (
            <div className="mt-4 flex items-center gap-2 rounded-md border border-[#B42318]/30 bg-[#B42318]/5 px-3 py-2 text-xs text-[#B42318] dark:border-[#F87171]/30 dark:text-[#F87171]">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{authNotice}</span>
            </div>
          )}

          {/* Official-style Sign in with Google button */}
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={isLoggingIn}
              onClick={handleLogin}
              className="inline-flex h-10 items-center justify-center gap-2.5 rounded-[4px] border border-[#747775] bg-[#FFFFFF] px-4 text-sm font-medium text-[#1F1F1F] transition-colors hover:bg-[#F8F9FA] disabled:opacity-60 dark:border-[#8E918F] dark:bg-[#131314] dark:text-[#E3E3E3] dark:hover:bg-[#1E1F20]"
            >
              <GoogleGIcon />
              <span>{isLoggingIn ? 'جارٍ تسجيل الدخول…' : 'Sign in with Google'}</span>
            </button>
            <span className="text-[11px] text-[#64606E] dark:text-[#94A3B8]">
              يُحفظ رمز الجلسة في الذاكرة فقط ولا يُخزَّن محلياً.
            </span>
          </div>
        </div>
      </section>
    );
  }

  const visiblePdfCount = files.filter(isPdfFile).length;
  const showSideWorkbench = Boolean(previewFile) || extractedExercises.length > 0 || decorticationLogs.length > 0;

  // 3. Authenticated Google Drive + DzExams PDF Decortication Workspace
  return (
    <section className="mx-auto max-w-[1440px] px-3 py-2.5 sm:px-5">
      {/* Compact Single-Row Top Toolbar */}
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-[#E2DDD2] pb-2.5 dark:border-[#242C40]">
        <div className="flex min-w-0 items-center gap-2">
          <HardDrive className="h-4 w-4 shrink-0 text-[#6C22A6] dark:text-[#C084FC]" />
          <span className="text-sm font-bold text-[#17161B] dark:text-[#F3F4F6]">Google Drive</span>
          {user?.email && (
            <span
              dir="ltr"
              className="font-mono-math hidden truncate rounded border border-[#E2DDD2] bg-[#FFFFFF] px-2 py-0.5 text-[11px] text-[#64606E] md:inline dark:border-[#242C40] dark:bg-[#111624] dark:text-[#94A3B8]"
            >
              {user.email}
            </span>
          )}
          <button
            type="button"
            disabled={busyAction !== null || isDecorticating}
            onClick={() => void handleJumpToDzExams()}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#6C22A6] bg-[#6C22A6] px-2.5 text-xs font-bold text-white transition-colors hover:bg-[#571989] disabled:opacity-50 dark:border-[#B779FF] dark:bg-[#B779FF] dark:text-[#0A0E1A]"
          >
            <FolderSearch className="h-3.5 w-3.5" />
            <span>{busyAction === 'find-dzexams' ? 'جارٍ البحث…' : 'فتح مجلد dzexams'}</span>
          </button>
        </div>

        <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
          {/* Search Drive */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setAppliedSearch(searchInput);
            }}
            className="relative flex min-w-[170px] max-w-xs flex-1 items-center"
          >
            <Search className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-[#64606E]" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="بحث في Drive أو dzexams…"
              className="h-8 w-full rounded-md border border-[#E2DDD2] bg-[#FFFFFF] pr-8 pl-2.5 text-xs text-[#17161B] placeholder:text-[#64606E] focus:border-[#6C22A6] focus:outline-none dark:border-[#242C40] dark:bg-[#111624] dark:text-[#F3F4F6]"
            />
          </form>

          {/* 3-Way Scope Filter */}
          <div className="inline-flex h-8 items-center rounded-md border border-[#E2DDD2] bg-[#FFFFFF] p-0.5 text-[11px] dark:border-[#242C40] dark:bg-[#111624]">
            {(
              [
                ['all', 'كل Drive'],
                ['pdf', 'PDF فقط'],
                ['qed', 'ملفات QED'],
              ] as Array<[DriveScopeMode, string]>
            ).map(([modeKey, label]) => (
              <button
                key={modeKey}
                type="button"
                onClick={() => {
                  setScopeMode(modeKey);
                  if (modeKey === 'qed') setFolderStack([]);
                }}
                className={`h-full rounded-[4px] px-2 font-bold transition-colors ${
                  scopeMode === modeKey
                    ? 'bg-[#17161B] text-white dark:bg-[#B779FF] dark:text-[#0A0E1A]'
                    : 'text-[#64606E] hover:text-[#17161B] dark:text-[#94A3B8]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={loadingFiles}
            onClick={() => void fetchFiles()}
            title="تحديث قائمة الملفات"
            className="inline-flex h-8 items-center gap-1 rounded-md border border-[#E2DDD2] bg-[#FFFFFF] px-2.5 text-xs font-semibold text-[#17161B] hover:border-[#6C22A6] disabled:opacity-50 dark:border-[#242C40] dark:bg-[#111624] dark:text-[#F3F4F6]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingFiles ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex h-8 items-center gap-1 rounded-md border border-[#E2DDD2] bg-[#FFFFFF] px-2.5 text-xs font-semibold text-[#64606E] hover:border-[#B42318] hover:text-[#B42318] dark:border-[#242C40] dark:bg-[#111624] dark:text-[#94A3B8]"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">فصل</span>
          </button>
        </div>
      </div>

      {/* Compact Strip: Grade Hint + Batch PDF Decortication + Direct QED Snapshots */}
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#E2DDD2] bg-[#FFFFFF] px-3 py-2 text-xs dark:border-[#242C40] dark:bg-[#111624]">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 font-bold text-[#17161B] dark:text-[#F3F4F6]">
            <GitBranch className="h-3.5 w-3.5 text-[#6C22A6] dark:text-[#C084FC]" />
            <span>تفكيك PDF:</span>
          </div>
          <select
            value={gradeHint}
            onChange={(e) => setGradeHint(e.target.value)}
            aria-label="تحديد المستوى الدراسي للملفات"
            className="h-7 rounded border border-[#E2DDD2] bg-[#FAF8F3] px-2 text-[11.5px] font-semibold text-[#17161B] focus:border-[#6C22A6] focus:outline-none dark:border-[#242C40] dark:bg-[#0D1322] dark:text-[#E6E9F0]"
          >
            {GRADE_HINT_OPTIONS.map((opt) => (
              <option key={opt.value || 'auto'} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          {visiblePdfCount > 0 && (
            <button
              type="button"
              disabled={isDecorticating}
              onClick={selectAllVisiblePdfs}
              className="h-7 rounded border border-[#E2DDD2] bg-[#FAF8F3] px-2 text-[11px] font-semibold text-[#17161B] hover:border-[#6C22A6] disabled:opacity-50 dark:border-[#242C40] dark:bg-[#0D1322] dark:text-[#E6E9F0]"
            >
              تحديد كل PDF ({visiblePdfCount})
            </button>
          )}

          {selectedPdfs.length > 0 && (
            <>
              <button
                type="button"
                disabled={isDecorticating}
                onClick={() => void runDecorticationQueue(selectedPdfs)}
                className="inline-flex h-7 items-center gap-1.5 rounded border border-[#7C3AED] bg-[#7C3AED] px-2.5 text-[11.5px] font-bold text-white hover:bg-[#0F5534] disabled:opacity-50"
              >
                {isDecorticating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <GitBranch className="h-3.5 w-3.5" />
                )}
                <span>تفكيك المحدد ({selectedPdfs.length} PDF)</span>
              </button>
              <button
                type="button"
                disabled={isDecorticating}
                onClick={() => setSelectedPdfMap({})}
                className="h-7 rounded border border-[#E2DDD2] px-2 text-[11px] font-semibold text-[#64606E] hover:text-[#17161B] dark:border-[#242C40] dark:text-[#94A3B8]"
              >
                مسح التحديد
              </button>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="hidden items-center gap-1 text-[11px] font-bold text-[#64606E] xl:inline-flex dark:text-[#94A3B8]">
            <Upload className="h-3 w-3" />
            حفظ سريع:
          </span>
          {(
            [
              ['mastery', 'الإتقان'],
              ['path', `المسار (${targetSkillId})`],
              ['exercises', 'مكتبة التمارين'],
              ['backup', 'نسخة شاملة'],
            ] as Array<[QedDriveFileKind, string]>
          ).map(([kind, label]) => (
            <button
              key={kind}
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleSaveNewToDrive(kind)}
              className="inline-flex h-7 items-center rounded border border-[#E2DDD2] bg-[#FAF8F3] px-2 text-[11px] font-semibold text-[#17161B] transition-colors hover:border-[#6C22A6] hover:text-[#6C22A6] disabled:opacity-50 dark:border-[#242C40] dark:bg-[#0D1322] dark:text-[#E6E9F0]"
            >
              {busyAction === `save-${kind}` ? 'جارٍ الحفظ…' : label}
            </button>
          ))}
        </div>
      </div>

      {/* Feedback Banners */}
      {statusNotice && (
        <div className="mb-2.5 flex items-center justify-between gap-2 rounded-md border border-[#7C3AED]/30 bg-[#7C3AED]/5 px-3 py-2 text-xs font-medium text-[#7C3AED] dark:border-[#C9A0F0]/30 dark:text-[#C9A0F0]">
          <div className="flex items-center gap-2">
            <Check className="h-4 w-4 shrink-0" />
            <span>{statusNotice}</span>
          </div>
          <button type="button" onClick={() => setStatusNotice(null)} aria-label="إغلاق">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#B42318]/30 bg-[#B42318]/5 px-3 py-2 text-xs text-[#B42318] dark:border-[#F87171]/30 dark:text-[#F87171]">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => void fetchFiles()}
            className="rounded border border-[#B42318]/40 px-2 py-0.5 font-bold hover:bg-[#B42318] hover:text-white"
          >
            إعادة المحاولة
          </button>
        </div>
      )}

      {/* Folder Breadcrumbs */}
      {scopeMode !== 'qed' && folderStack.length > 0 && (
        <div className="mb-2 flex flex-wrap items-center gap-1 text-xs text-[#64606E] dark:text-[#94A3B8]">
          <button
            type="button"
            onClick={() => setFolderStack([])}
            className="font-bold text-[#6C22A6] hover:underline dark:text-[#C084FC]"
          >
            ملفاتي (Drive)
          </button>
          {folderStack.map((folder, idx) => (
            <React.Fragment key={folder.id}>
              <ChevronLeft className="h-3.5 w-3.5" />
              <button
                type="button"
                onClick={() => setFolderStack((prev) => prev.slice(0, idx + 1))}
                className={
                  idx === folderStack.length - 1
                    ? 'font-bold text-[#17161B] dark:text-[#F3F4F6]'
                    : 'hover:underline'
                }
              >
                {folder.name}
              </button>
            </React.Fragment>
          ))}
        </div>
      )}

      {/* Main Split: Live Drive File Table + DzExams Decortication / Preview Workbench */}
      <div
        className={`grid gap-3 ${
          showSideWorkbench ? 'lg:grid-cols-[minmax(0,1fr)_480px]' : ''
        }`}
      >
        <div className="overflow-hidden rounded-lg border border-[#E2DDD2] bg-[#FFFFFF] dark:border-[#242C40] dark:bg-[#111624]">
          {loadingFiles && files.length === 0 ? (
            <div className="divide-y divide-[#EFEAE0] dark:divide-[#1E2436]">
              {[0, 1, 2, 3, 4].map((row) => (
                <div key={row} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="h-3.5 w-48 rounded bg-[#EFEAE0] dark:bg-[#1E2436]" />
                  <div className="h-3 w-24 rounded bg-[#EFEAE0] dark:bg-[#1E2436]" />
                </div>
              ))}
            </div>
          ) : files.length === 0 ? (
            <div className="px-6 py-12 text-center text-xs text-[#64606E] dark:text-[#94A3B8]">
              <p className="font-semibold text-[#17161B] dark:text-[#F3F4F6]">
                {scopeMode === 'qed'
                  ? 'لا توجد ملفات محفوظة من استوديو QED في Google Drive بعد.'
                  : 'لا توجد ملفات مطابقة في هذا المجلد.'}
              </p>
              <p className="mt-1">
                انقر «فتح مجلد dzexams» أعلاه للوصول مباشرة إلى مواضيع PDF، أو استعرض المجلدات.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#EFEAE0] dark:divide-[#1E2436]">
              {files.map((file) => {
                const isFolder = file.mimeType === FOLDER_MIME;
                const isPdf = isPdfFile(file);
                const isSelected = Boolean(selectedPdfMap[file.id]);
                const isQedManaged = file.appProperties?.app === 'qed-studio';
                const qedKindLabel = file.appProperties?.kind
                  ? KIND_LABELS[file.appProperties.kind]
                  : null;
                const isJson =
                  file.mimeType === 'application/json' || file.name.toLowerCase().endsWith('.json');
                const isTextLike =
                  isJson ||
                  file.mimeType.startsWith('text/') ||
                  file.name.toLowerCase().endsWith('.txt') ||
                  file.name.toLowerCase().endsWith('.csv');

                return (
                  <div
                    key={file.id}
                    className={`flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs transition-colors hover:bg-[#FAF8F3] dark:hover:bg-[#151C2E] ${
                      isSelected ? 'bg-[#6C22A6]/5 dark:bg-[#B779FF]/8' : ''
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      {isPdf && (
                        <input
                          type="checkbox"
                          checked={isSelected}
                          disabled={isDecorticating}
                          onChange={() => togglePdfSelected(file)}
                          aria-label={`تحديد ${file.name}`}
                          className="h-3.5 w-3.5 shrink-0 accent-[#6C22A6]"
                        />
                      )}
                      {isFolder ? (
                        <Folder className="h-4 w-4 shrink-0 text-[#B8860B]" />
                      ) : isPdf ? (
                        <FileText className="h-4 w-4 shrink-0 text-[#B42318] dark:text-[#F87171]" />
                      ) : isJson ? (
                        <FileCode2 className="h-4 w-4 shrink-0 text-[#6C22A6] dark:text-[#C084FC]" />
                      ) : (
                        <FileText className="h-4 w-4 shrink-0 text-[#64606E] dark:text-[#94A3B8]" />
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          {isFolder ? (
                            <button
                              type="button"
                              onClick={() => {
                                if (scopeMode === 'qed') setScopeMode('all');
                                setFolderStack((prev) => [...prev, { id: file.id, name: file.name }]);
                              }}
                              className="truncate font-bold text-[#17161B] hover:text-[#6C22A6] hover:underline dark:text-[#F3F4F6]"
                            >
                              {file.name}
                            </button>
                          ) : (
                            <span className="truncate font-semibold text-[#17161B] dark:text-[#F3F4F6]">
                              {file.name}
                            </span>
                          )}
                          {isPdf && (
                            <span className="font-mono-math shrink-0 rounded border border-[#B42318]/25 bg-[#B42318]/8 px-1 py-0.2 text-[10px] font-bold text-[#B42318] dark:border-[#F87171]/30 dark:text-[#F87171]">
                              PDF
                            </span>
                          )}
                          {qedKindLabel && (
                            <span className="shrink-0 rounded border border-[#6C22A6]/30 bg-[#6C22A6]/8 px-1.5 py-0.5 text-[10px] font-bold text-[#6C22A6] dark:border-[#B779FF]/30 dark:text-[#C084FC]">
                              QED · {qedKindLabel}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 text-[11px] text-[#64606E] dark:text-[#94A3B8]">
                          <span>{formatDriveDate(file.modifiedTime)}</span>
                          {!isFolder && (
                            <>
                              <span>·</span>
                              <span dir="ltr" className="font-mono-math">
                                {formatDriveSize(file.size)}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Row Actions */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {isPdf && (
                        <button
                          type="button"
                          disabled={isDecorticating || busyAction !== null}
                          onClick={() => void runDecorticationQueue([file])}
                          className="inline-flex h-7 items-center gap-1 rounded border border-[#6C22A6]/45 bg-[#6C22A6]/8 px-2 text-[11px] font-bold text-[#6C22A6] hover:bg-[#6C22A6] hover:text-white disabled:opacity-50 dark:border-[#B779FF]/45 dark:text-[#C084FC] dark:hover:bg-[#B779FF] dark:hover:text-[#0A0E1A]"
                        >
                          <GitBranch className="h-3 w-3" />
                          <span>تفكيك التمارين</span>
                        </button>
                      )}

                      {isJson && (
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => void handleLoadIntoQed(file)}
                          className="inline-flex h-7 items-center gap-1 rounded border border-[#7C3AED]/40 bg-[#7C3AED]/8 px-2 text-[11px] font-bold text-[#7C3AED] hover:bg-[#7C3AED] hover:text-white disabled:opacity-50 dark:border-[#C9A0F0]/40 dark:text-[#C9A0F0]"
                        >
                          <Download className="h-3 w-3" />
                          <span>
                            {busyAction === `load-${file.id}` ? 'جارٍ التحميل…' : 'استيراد إلى QED'}
                          </span>
                        </button>
                      )}

                      {isTextLike && (
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => void handlePreviewFile(file)}
                          className="inline-flex h-7 items-center rounded border border-[#E2DDD2] px-2 text-[11px] font-semibold text-[#64606E] hover:border-[#6C22A6] hover:text-[#17161B] dark:border-[#242C40] dark:text-[#94A3B8]"
                        >
                          معاينة
                        </button>
                      )}

                      {isQedManaged && (
                        <>
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={() => requestOverwriteFile(file)}
                            className="inline-flex h-7 items-center rounded border border-[#E2DDD2] px-2 text-[11px] font-semibold text-[#64606E] hover:border-[#6C22A6] hover:text-[#6C22A6] dark:border-[#242C40] dark:text-[#94A3B8]"
                            title="تحديث محتوى هذا الملف بأحدث بيانات QED"
                          >
                            تحديث
                          </button>
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={() => requestDeleteFile(file)}
                            className="inline-flex h-7 w-7 items-center justify-center rounded border border-[#E2DDD2] text-[#64606E] hover:border-[#B42318] hover:text-[#B42318] dark:border-[#242C40] dark:text-[#94A3B8]"
                            title="حذف الملف من Google Drive"
                            aria-label={`حذف ${file.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}

                      {file.webViewLink && (
                        <a
                          href={file.webViewLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex h-7 w-7 items-center justify-center rounded border border-[#E2DDD2] text-[#64606E] hover:border-[#6C22A6] hover:text-[#6C22A6] dark:border-[#242C40] dark:text-[#94A3B8]"
                          title="فتح في Google Drive"
                          aria-label={`فتح ${file.name} في Google Drive`}
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}

              {nextPageToken && (
                <div className="p-3 text-center">
                  <button
                    type="button"
                    disabled={loadingFiles}
                    onClick={() => void fetchFiles({ append: true, pageToken: nextPageToken })}
                    className="rounded-md border border-[#E2DDD2] bg-[#FAF8F3] px-4 py-1.5 text-xs font-semibold text-[#17161B] hover:border-[#6C22A6] disabled:opacity-50 dark:border-[#242C40] dark:bg-[#0D1322] dark:text-[#E6E9F0]"
                  >
                    {loadingFiles ? 'جارٍ التحميل…' : 'تحميل المزيد من الملفات'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Workbench: DzExams Decorticated Exercises Pipeline OR Raw JSON Preview */}
        {showSideWorkbench && (
          <aside className="flex flex-col overflow-hidden rounded-lg border border-[#E2DDD2] bg-[#FFFFFF] dark:border-[#242C40] dark:bg-[#111624]">
            {previewFile ? (
              <>
                <div className="flex items-center justify-between gap-2 border-b border-[#E2DDD2] bg-[#FAF8F3] px-3 py-2 text-xs dark:border-[#242C40] dark:bg-[#0D1322]">
                  <span className="truncate font-bold text-[#17161B] dark:text-[#F3F4F6]">
                    {previewFile.file.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPreviewFile(null)}
                    className="rounded p-1 text-[#64606E] hover:text-[#17161B] dark:text-[#94A3B8]"
                    aria-label="إغلاق المعاينة"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <pre
                  dir="ltr"
                  className="font-mono-math max-h-[600px] flex-1 overflow-auto p-3 text-[11px] leading-relaxed text-[#17161B] dark:text-[#E6E9F0]"
                >
                  {previewFile.content}
                </pre>
              </>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2 border-b border-[#E2DDD2] bg-[#FAF8F3] px-3 py-2 text-xs dark:border-[#242C40] dark:bg-[#0D1322]">
                  <div className="flex items-center gap-1.5 font-bold text-[#17161B] dark:text-[#F3F4F6]">
                    <GitBranch className="h-3.5 w-3.5 text-[#6C22A6] dark:text-[#C084FC]" />
                    <span>مخرجات تفكيك dzexams ({extractedExercises.length} تمريناً)</span>
                  </div>
                  {!isDecorticating && (
                    <button
                      type="button"
                      onClick={() => {
                        setDecorticationLogs([]);
                        setExtractedExercises([]);
                      }}
                      className="rounded p-1 text-[#64606E] hover:text-[#17161B] dark:text-[#94A3B8]"
                      title="تفريغ القائمة"
                      aria-label="إغلاق لوحة التفكيك"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {/* Live Queue Progress */}
                {decorticationLogs.length > 0 && (
                  <div className="divide-y divide-[#EFEAE0] border-b border-[#E2DDD2] px-3 py-1.5 text-[11px] dark:divide-[#1E2436] dark:border-[#242C40]">
                    {decorticationLogs.map((log) => (
                      <div key={log.fileId} className="flex items-center justify-between gap-2 py-1.5">
                        <span className="truncate font-semibold text-[#17161B] dark:text-[#F3F4F6]">
                          {log.fileName}
                        </span>
                        <span className="shrink-0 font-bold">
                          {log.status === 'pending' && (
                            <span className="text-[#64606E]">في الانتظار…</span>
                          )}
                          {log.status === 'downloading' && (
                            <span className="inline-flex items-center gap-1 text-[#4F46E5]">
                              <Loader2 className="h-3 w-3 animate-spin" />
                              تحميل PDF
                            </span>
                          )}
                          {log.status === 'analyzing' && (
                            <span className="inline-flex items-center gap-1 text-[#6C22A6] dark:text-[#C084FC]">
                              <Loader2 className="h-3 w-3 animate-spin" />
                              تفكيك الخطوات…
                            </span>
                          )}
                          {log.status === 'done' && (
                            <span className="text-[#7C3AED] dark:text-[#C9A0F0]">
                              ✓ {log.extractedCount} تمارين
                              {log.detectedGrade ? ` (${log.detectedGrade})` : ''}
                            </span>
                          )}
                          {log.status === 'error' && (
                            <span className="text-[#B42318] dark:text-[#F87171]" title={log.error}>
                              ✕ خطأ
                            </span>
                          )}
                        </span>
                      </div>
                    ))}
                    {decorticationLogs.some((l) => l.status === 'error' && l.error) && (
                      <div className="py-1.5 text-[11px] text-[#B42318] dark:text-[#F87171]">
                        {decorticationLogs
                          .filter((l) => l.status === 'error' && l.error)
                          .map((l) => `${l.fileName}: ${l.error}`)
                          .join(' | ')}
                      </div>
                    )}
                  </div>
                )}

                {/* Dataset Persistence Bar */}
                {extractedExercises.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 border-b border-[#E2DDD2] bg-[#FAF8F3]/60 px-3 py-2 dark:border-[#242C40] dark:bg-[#0D1322]/60">
                    <button
                      type="button"
                      onClick={() => handleSaveExtractedToQed(extractedExercises, false)}
                      className="inline-flex h-7 items-center gap-1 rounded border border-[#7C3AED] bg-[#7C3AED] px-2.5 text-[11px] font-bold text-white hover:bg-[#0F5534]"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>إدراج الكل في QED ({extractedExercises.length})</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => void handleSaveExtractedToDrive()}
                      className="inline-flex h-7 items-center gap-1 rounded border border-[#6C22A6] bg-[#6C22A6] px-2.5 text-[11px] font-bold text-white hover:bg-[#571989] disabled:opacity-50 dark:border-[#B779FF] dark:bg-[#B779FF] dark:text-[#0A0E1A]"
                    >
                      <Upload className="h-3 w-3" />
                      <span>
                        {busyAction === 'save-extracted-drive'
                          ? 'جارٍ الحفظ…'
                          : 'حفظ JSON في Drive'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadExtractedJson}
                      className="inline-flex h-7 items-center gap-1 rounded border border-[#E2DDD2] bg-[#FFFFFF] px-2 text-[11px] font-semibold text-[#17161B] hover:border-[#6C22A6] dark:border-[#242C40] dark:bg-[#111624] dark:text-[#E6E9F0]"
                    >
                      <Download className="h-3 w-3" />
                      <span>JSON</span>
                    </button>
                  </div>
                )}

                {/* Extracted Exercises Accordion List */}
                <div className="max-h-[560px] divide-y divide-[#EFEAE0] overflow-y-auto dark:divide-[#1E2436]">
                  {extractedExercises.map((ex) => {
                    const isOpen = Boolean(expandedExIds[ex.id]);
                    const isSaved = Boolean(savedToQedIds[ex.id]);
                    return (
                      <div key={ex.id} className="px-3 py-2.5 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedExIds((prev) => ({ ...prev, [ex.id]: !prev[ex.id] }))
                            }
                            className="flex min-w-0 flex-1 items-start gap-1.5 text-right"
                          >
                            {isOpen ? (
                              <ChevronUp className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#6C22A6]" />
                            ) : (
                              <ChevronDown className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#64606E]" />
                            )}
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-mono-math rounded bg-[#EFEAE0] px-1.5 py-0.5 text-[10px] font-bold text-[#17161B] dark:bg-[#1E2436] dark:text-[#E6E9F0]">
                                  {ex.id}
                                </span>
                                <span className="font-bold text-[#17161B] dark:text-[#F3F4F6]">
                                  {ex.title}
                                </span>
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#64606E] dark:text-[#94A3B8]">
                                <span>{ex.level}</span>
                                <span>·</span>
                                <span>{ex.steps.length} خطوات</span>
                                <span>·</span>
                                <span>{ex.points} ن</span>
                                {isSaved && (
                                  <span className="font-bold text-[#7C3AED] dark:text-[#C9A0F0]">
                                    · محفوظ في QED
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>

                          <div className="flex shrink-0 items-center gap-1">
                            {onOpenExerciseInDecortiqueur && (
                              <button
                                type="button"
                                onClick={() => handleSaveExtractedToQed([ex], true)}
                                className="h-6 rounded border border-[#6C22A6]/40 bg-[#6C22A6]/8 px-2 text-[10.5px] font-bold text-[#6C22A6] hover:bg-[#6C22A6] hover:text-white dark:border-[#B779FF]/40 dark:text-[#C084FC]"
                              >
                                فتح في المفكّك
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setExtractedExercises((prev) => prev.filter((x) => x.id !== ex.id))
                              }
                              className="inline-flex h-6 w-6 items-center justify-center rounded text-[#64606E] hover:text-[#B42318]"
                              title="استبعاد التمرين"
                              aria-label={`استبعاد ${ex.title}`}
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        {isOpen && (
                          <div className="mt-2 space-y-2 border-t border-[#EFEAE0] pt-2 dark:border-[#1E2436]">
                            <div className="rounded border border-[#E2DDD2] bg-[#FAF8F3] p-2 text-[11.5px] leading-relaxed text-[#17161B] dark:border-[#242C40] dark:bg-[#0D1322] dark:text-[#E6E9F0]">
                              <SafeMathStatement html={ex.statement} />
                            </div>

                            <div className="space-y-1.5">
                              {ex.steps.map((st) => {
                                const nodeMeta = getNodeTypeForStep(st);
                                return (
                                  <div
                                    key={st.id}
                                    className="rounded border border-[#E2DDD2] bg-[#FFFFFF] px-2.5 py-2 dark:border-[#242C40] dark:bg-[#111624]"
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-1">
                                      <div className="flex items-center gap-1.5">
                                        <span
                                          className="font-mono-math rounded px-1 py-0.5 text-[10px] font-bold text-white"
                                          style={{ backgroundColor: nodeMeta.accent }}
                                        >
                                          {st.id} · {st.verb}
                                        </span>
                                        <span className="font-bold text-[#17161B] dark:text-[#F3F4F6]">
                                          {st.title}
                                        </span>
                                      </div>
                                      <div className="flex items-center gap-1">
                                        {st.skillId && (
                                          <span
                                            dir="ltr"
                                            className="font-mono-math rounded border border-[#6C22A6]/35 bg-[#6C22A6]/8 px-1.5 py-0.5 text-[10px] font-bold text-[#6C22A6] dark:border-[#B779FF]/40 dark:text-[#C084FC]"
                                          >
                                            {st.skillId}
                                          </span>
                                        )}
                                        <span className="text-[10.5px] text-[#64606E] dark:text-[#94A3B8]">
                                          {st.pts}
                                        </span>
                                      </div>
                                    </div>
                                    {st.result && (
                                      <div
                                        dir="ltr"
                                        className="font-mono-math mt-1 text-[11px] font-semibold text-[#7C3AED] dark:text-[#C9A0F0]"
                                      >
                                        ⇒ {st.result}
                                      </div>
                                    )}
                                    {st.trap && (
                                      <div className="mt-1 text-[10.5px] text-[#B42318] dark:text-[#F87171]">
                                        فخ شائع: {st.trap}
                                      </div>
                                    )}
                                    {st.deps.length > 0 && (
                                      <div className="mt-0.5 text-[10px] text-[#64606E] dark:text-[#94A3B8]">
                                        يعتمد على: {st.deps.join('، ')}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </aside>
        )}
      </div>

      {/* MANDATORY Explicit Confirmation Dialog for Mutating / Destructive Drive Operations */}
      {pendingConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#17161B]/55 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="تأكيد العملية على Google Drive"
        >
          <div className="w-full max-w-md rounded-lg border border-[#D5CFC2] bg-[#FFFFFF] p-5 dark:border-[#2A3348] dark:bg-[#111624]">
            <div className="flex items-start gap-3">
              <AlertTriangle
                className={`mt-0.5 h-5 w-5 shrink-0 ${
                  pendingConfirm.kind === 'delete' ? 'text-[#B42318]' : 'text-[#6C22A6]'
                }`}
              />
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-[#17161B] dark:text-[#F3F4F6]">
                  {pendingConfirm.kind === 'delete'
                    ? 'تأكيد حذف ملف من Google Drive'
                    : 'تأكيد تحديث محتوى ملف في Google Drive'}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[#64606E] dark:text-[#94A3B8]">
                  {pendingConfirm.kind === 'delete' ? (
                    <>
                      هل أنت متأكد من حذف الملف{' '}
                      <strong className="text-[#17161B] dark:text-[#F3F4F6]">
                        «{pendingConfirm.file.name}»
                      </strong>{' '}
                      نهائياً من حسابك في Google Drive؟ لا يمكن التراجع عن هذا الإجراء.
                    </>
                  ) : (
                    <>
                      سيتم استبدال محتوى الملف{' '}
                      <strong className="text-[#17161B] dark:text-[#F3F4F6]">
                        «{pendingConfirm.file.name}»
                      </strong>{' '}
                      بأحدث نسخة من ({pendingConfirm.overwritePayload?.summaryLabel}). هل تريد
                      المتابعة؟
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingConfirm(null)}
                className="h-8 rounded-md border border-[#E2DDD2] bg-[#FFFFFF] px-3 text-xs font-semibold text-[#17161B] hover:border-[#17161B] dark:border-[#242C40] dark:bg-[#0D1322] dark:text-[#E6E9F0]"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={() => void executeConfirmedAction()}
                className={`h-8 rounded-md px-3.5 text-xs font-bold text-white ${
                  pendingConfirm.kind === 'delete'
                    ? 'bg-[#B42318] hover:bg-[#911B12]'
                    : 'bg-[#6C22A6] hover:bg-[#571989]'
                }`}
              >
                {pendingConfirm.kind === 'delete' ? 'تأكيد الحذف' : 'تأكيد التحديث'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

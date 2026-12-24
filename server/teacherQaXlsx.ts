// ============================================================================
// QED — Relational Teacher QA Excel Export / Decision-Only Import Engine
// Single Source of Truth: server/data/diagnostic_runner.json
//
// Relational Sheets (Review-Only):
//   1. Exercises          (unique exercises — read-only reference)
//   2. Steps              (exam steps — read-only reference)
//   3. QMatrix            (skills, topoDepth, prereqs, linked steps — read-only)
//   4. Distractor_Routing (traps, probes, misconceptions, hints, transfer — read-only)
//   5. Teacher_QA_Signoff (ONLY sheet read on import: qaGate, math_ok, mapping_ok,
//                          rubric_ok, language_ok, reject_reason, reviewer, reviewer_notes)
//
// Invariant: Import NEVER modifies statementAr, expectedAnswerAr, formulas, figures,
// IDs, prereqSkillIds, hints, or discriminatingProbe in diagnostic_runner.json.
// ============================================================================

import ExcelJS from 'exceljs';
import fs from 'node:fs';
import path from 'node:path';
import {
  isPublishedQAGate,
  VALID_QA_GATE_STATUSES,
  type PublicationGateStatus,
  type TeacherQAChecklist,
} from './diagnosticEngine.js';
import {
  runDatasetPreflightAudit,
  validateSkillPreflight,
  validateStepPreflight,
} from './preflightQa.js';

export interface TeacherQaImportResult {
  datasetPath: string;
  xlsxPath: string;
  totalSignoffRows: number;
  updatedSteps: number;
  updatedSkills: number;
  unchangedRows: number;
  blockedByPreflight: Array<{ recordType: string; recordId: string; reasons: string[] }>;
  invalidRows: Array<{ rowNumber: number; reason: string }>;
}

const READONLY_HEADER_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FF1E2235' },
};

const EDITABLE_HEADER_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FF6C22A6' },
};

const HEADER_FONT: Partial<ExcelJS.Font> = {
  name: 'Calibri',
  size: 11,
  bold: true,
  color: { argb: 'FFFFFFFF' },
};

function styleHeaderRow(
  sheet: ExcelJS.Worksheet,
  editableColumns: ReadonlySet<string> = new Set()
): void {
  sheet.views = [{ state: 'frozen', ySplit: 1, rightToLeft: true }];
  const headerRow = sheet.getRow(1);
  headerRow.height = 24;
  headerRow.eachCell((cell, colNum) => {
    const key = sheet.getColumn(colNum).key || '';
    cell.fill = editableColumns.has(key) ? EDITABLE_HEADER_FILL : READONLY_HEADER_FILL;
    cell.font = HEADER_FONT;
    cell.alignment = { vertical: 'middle', horizontal: 'right', wrapText: true };
    cell.border = {
      bottom: { style: 'medium', color: { argb: 'FF0A0E1A' } },
    };
  });
}

function parseExcelBool(val: unknown): boolean | null {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'number') return val !== 0;
  const s = String(val ?? '').trim().toLowerCase();
  if (!s) return null;
  if (['true', '1', 'yes', 'y', 'ok', 'نعم', '✓', 'صح'].includes(s)) return true;
  if (['false', '0', 'no', 'n', 'لا', '✗', 'خطأ'].includes(s)) return false;
  return null;
}

function cellToString(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'object' && val !== null) {
    if ('richText' in val && Array.isArray((val as { richText: Array<{ text: string }> }).richText)) {
      return (val as { richText: Array<{ text: string }> }).richText.map((r) => r.text).join('');
    }
    if ('result' in val) {
      return String((val as { result: unknown }).result ?? '');
    }
    if ('text' in val) {
      return String((val as { text: unknown }).text ?? '');
    }
  }
  return String(val);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function buildTeacherQaWorkbook(dataset: any): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'QED Academic QA Studio';
  wb.created = new Date();
  wb.modified = new Date();

  const audit = runDatasetPreflightAudit(dataset);
  const steps = Array.isArray(dataset.realExamDiagnosticBank) ? dataset.realExamDiagnosticBank : [];
  const skills = Array.isArray(dataset.diagnosticMaster) ? dataset.diagnosticMaster : [];
  const misconceptions = Array.isArray(dataset.misconceptionsBank) ? dataset.misconceptionsBank : [];
  const backtracks = Array.isArray(dataset.dagBacktrackRoutes) ? dataset.dagBacktrackRoutes : [];

  const miscBySkill = new Map<string, string>();
  for (const m of misconceptions) {
    if (m.skillId && !miscBySkill.has(m.skillId)) {
      miscBySkill.set(m.skillId, m.misconceptionId);
    }
  }

  const backtrackBySkill = new Map<string, string[]>();
  for (const b of backtracks) {
    if (!b.targetSkillId) continue;
    const arr = backtrackBySkill.get(b.targetSkillId) ?? [];
    arr.push(b.sourcePrereqSkillId);
    backtrackBySkill.set(b.targetSkillId, arr);
  }

  // ==========================================================================
  // Sheet 1: Exercises (unique exercise records — review-only reference)
  // ==========================================================================
  const wsExercises = wb.addWorksheet('Exercises');
  wsExercises.columns = [
    { header: 'exerciseId', key: 'exerciseId', width: 26 },
    { header: 'track', key: 'track', width: 12 },
    { header: 'grade', key: 'grade', width: 10 },
    { header: 'unit', key: 'unit', width: 8 },
    { header: 'titleAr', key: 'titleAr', width: 34 },
    { header: 'statementAr', key: 'statementAr', width: 64 },
    { header: 'hasFigure', key: 'hasFigure', width: 12 },
    { header: 'points', key: 'points', width: 10 },
    { header: 'sourceAr', key: 'sourceAr', width: 38 },
    { header: 'stepCount', key: 'stepCount', width: 11 },
    { header: 'qaGate', key: 'qaGate', width: 16 },
  ];

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const exercisesMap = new Map<string, { first: any; stepCount: number }>();
  for (const st of steps) {
    const exId = st.exerciseId || st.stepId;
    const existing = exercisesMap.get(exId);
    if (existing) {
      existing.stepCount += 1;
    } else {
      exercisesMap.set(exId, { first: st, stepCount: 1 });
    }
  }
  for (const [exId, entry] of exercisesMap.entries()) {
    const st = entry.first;
    wsExercises.addRow({
      exerciseId: exId,
      track: st.track,
      grade: st.grade,
      unit: st.unit,
      titleAr: st.titleAr,
      statementAr: st.statementAr,
      hasFigure: Boolean(st.hasFigure),
      points: st.points ?? '',
      sourceAr: st.sourceAr || '',
      stepCount: entry.stepCount,
      qaGate: st.qaGate || 'draft',
    });
  }
  styleHeaderRow(wsExercises);

  // ==========================================================================
  // Sheet 2: Steps (atomic exam steps — review-only reference)
  // ==========================================================================
  const wsSteps = wb.addWorksheet('Steps');
  wsSteps.columns = [
    { header: 'stepId', key: 'stepId', width: 28 },
    { header: 'exerciseId', key: 'exerciseId', width: 24 },
    { header: 'skillId', key: 'skillId', width: 14 },
    { header: 'track', key: 'track', width: 12 },
    { header: 'unit', key: 'unit', width: 8 },
    { header: 'subQuestion', key: 'subQuestion', width: 12 },
    { header: 'actionVerbAr', key: 'actionVerbAr', width: 14 },
    { header: 'points', key: 'points', width: 9 },
    { header: 'statementAr', key: 'statementAr', width: 60 },
    { header: 'isolatedEntryGivensAr', key: 'isolatedEntryGivensAr', width: 32 },
    { header: 'expectedAnswerAr', key: 'expectedAnswerAr', width: 46 },
    { header: 'acceptedAlternativesAr', key: 'acceptedAlternativesAr', width: 32 },
    { header: 'sympyVerified', key: 'sympyVerified', width: 14 },
    { header: 'qaGate', key: 'qaGate', width: 16 },
  ];

  for (const st of steps) {
    wsSteps.addRow({
      stepId: st.stepId,
      exerciseId: st.exerciseId,
      skillId: st.skillId,
      track: st.track,
      unit: st.unit,
      subQuestion: st.subQuestion || '',
      actionVerbAr: st.actionVerbAr || '',
      points: st.points ?? '',
      statementAr: st.statementAr || '',
      isolatedEntryGivensAr: st.isolatedEntryGivensAr || '',
      expectedAnswerAr: st.expectedAnswerAr || '',
      acceptedAlternativesAr: st.acceptedAlternativesAr || '',
      sympyVerified: Boolean(st.sympyVerified),
      qaGate: st.qaGate || 'draft',
    });
  }
  styleHeaderRow(wsSteps);

  // ==========================================================================
  // Sheet 3: QMatrix (skill graph & mapping — review-only reference)
  // ==========================================================================
  const wsQMatrix = wb.addWorksheet('QMatrix');
  wsQMatrix.columns = [
    { header: 'skillId', key: 'skillId', width: 14 },
    { header: 'track', key: 'track', width: 12 },
    { header: 'grade', key: 'grade', width: 10 },
    { header: 'unit', key: 'unit', width: 8 },
    { header: 'order', key: 'order', width: 8 },
    { header: 'domainCode', key: 'domainCode', width: 12 },
    { header: 'domainAr', key: 'domainAr', width: 24 },
    { header: 'skillNameAr', key: 'skillNameAr', width: 40 },
    { header: 'topoDepth', key: 'topoDepth', width: 11 },
    { header: 'primaryDiagnosticSource', key: 'primaryDiagnosticSource', width: 20 },
    { header: 'prereqSkillIds', key: 'prereqSkillIds', width: 28 },
    { header: 'dependentSkillIds', key: 'dependentSkillIds', width: 28 },
    { header: 'linkedExamStepIds', key: 'linkedExamStepIds', width: 42 },
    { header: 'onpsReferenceAr', key: 'onpsReferenceAr', width: 42 },
    { header: 'workedExampleTitleAr', key: 'workedExampleTitleAr', width: 34 },
    { header: 'delayedRetentionWindow', key: 'delayedRetentionWindow', width: 18 },
    { header: 'slipCandidateOutcome', key: 'slipCandidateOutcome', width: 18 },
    { header: 'qaGate', key: 'qaGate', width: 16 },
  ];

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const skillByIdRef = new Map<string, any>();
  for (const sk of skills) {
    skillByIdRef.set(sk.skillId, sk);
    const retention = sk.phase3RemediationAndTransfer?.delayedRetentionCheck;
    const retentionStr = retention
      ? `${retention.delayDaysMin ?? 5}-${retention.delayDaysMax ?? 7}d (0 hints)`
      : '';
    wsQMatrix.addRow({
      skillId: sk.skillId,
      track: sk.track,
      grade: sk.grade,
      unit: sk.unit,
      order: sk.order,
      domainCode: sk.domainCode || '',
      domainAr: sk.domainAr || '',
      skillNameAr: sk.skillNameAr || '',
      topoDepth: sk.topoDepth ?? 0,
      primaryDiagnosticSource: sk.primaryDiagnosticSource || '',
      prereqSkillIds: (sk.prereqSkillIds || []).join(', '),
      dependentSkillIds: (sk.dependentSkillIds || []).join(', '),
      linkedExamStepIds: (sk.linkedExamStepIds || []).join(', '),
      onpsReferenceAr: sk.onpsReferenceAr || '',
      workedExampleTitleAr: sk.phase3RemediationAndTransfer?.workedExample?.titleAr || '',
      delayedRetentionWindow: retentionStr,
      slipCandidateOutcome: sk.phase2DiscriminatingProbe?.slipCandidateRoute?.outcomeIfCorrect || '',
      qaGate: sk.qaGate || 'draft',
    });
  }
  styleHeaderRow(wsQMatrix);

  // ==========================================================================
  // Sheet 4: Distractor_Routing (traps, probes, backtracks, hints, transfer)
  // ==========================================================================
  const wsRouting = wb.addWorksheet('Distractor_Routing');
  wsRouting.columns = [
    { header: 'stepId', key: 'stepId', width: 28 },
    { header: 'skillId', key: 'skillId', width: 14 },
    { header: 'track', key: 'track', width: 12 },
    { header: 'commonTrapAr', key: 'commonTrapAr', width: 42 },
    { header: 'errorCategory', key: 'errorCategory', width: 18 },
    { header: 'probePromptAr', key: 'probePromptAr', width: 44 },
    { header: 'probeAnswerAr', key: 'probeAnswerAr', width: 32 },
    { header: 'slipCandidateRuleAr', key: 'slipCandidateRuleAr', width: 42 },
    { header: 'misconceptionId', key: 'misconceptionId', width: 22 },
    { header: 'backtrackPrereqIds', key: 'backtrackPrereqIds', width: 26 },
    { header: 'hintsCount', key: 'hintsCount', width: 12 },
    { header: 'transferVariantAr', key: 'transferVariantAr', width: 44 },
  ];

  for (const st of steps) {
    const linkedSk = skillByIdRef.get(st.skillId);
    wsRouting.addRow({
      stepId: st.stepId,
      skillId: st.skillId,
      track: st.track,
      commonTrapAr: st.commonTrapAr || '',
      errorCategory: st.errorCategory || '',
      probePromptAr: st.discriminatingProbe?.promptAr || '',
      probeAnswerAr: st.discriminatingProbe?.answerAr || '',
      slipCandidateRuleAr:
        linkedSk?.phase2DiscriminatingProbe?.slipCandidateRoute?.ifCorrectAr || '',
      misconceptionId: st.misconceptionId || miscBySkill.get(st.skillId) || '',
      backtrackPrereqIds: (backtrackBySkill.get(st.skillId) || st.prereqSkillIds || []).join(', '),
      hintsCount: Array.isArray(st.hints) ? st.hints.length : 0,
      transferVariantAr: st.transferVariantAr || '',
    });
  }
  styleHeaderRow(wsRouting);

  // ==========================================================================
  // Sheet 5: Teacher_QA_Signoff (ONLY sheet imported back — decision columns only)
  // ==========================================================================
  const wsSignoff = wb.addWorksheet('Teacher_QA_Signoff');
  wsSignoff.columns = [
    { header: 'recordType', key: 'recordType', width: 12 },
    { header: 'recordId', key: 'recordId', width: 28 },
    { header: 'exerciseId', key: 'exerciseId', width: 24 },
    { header: 'skillId', key: 'skillId', width: 14 },
    { header: 'track', key: 'track', width: 12 },
    { header: 'unit', key: 'unit', width: 8 },
    { header: 'qaGate', key: 'qaGate', width: 20 },
    { header: 'math_ok', key: 'math_ok', width: 11 },
    { header: 'mapping_ok', key: 'mapping_ok', width: 13 },
    { header: 'rubric_ok', key: 'rubric_ok', width: 12 },
    { header: 'language_ok', key: 'language_ok', width: 14 },
    { header: 'reject_reason', key: 'reject_reason', width: 22 },
    { header: 'reviewer', key: 'reviewer', width: 20 },
    { header: 'reviewer_notes', key: 'reviewer_notes', width: 40 },
    { header: 'preflight_status', key: 'preflight_status', width: 16 },
    { header: 'preflight_issues', key: 'preflight_issues', width: 38 },
  ];

  for (const st of steps) {
    const pf = audit.stepResults[st.stepId];
    const checklist: TeacherQAChecklist = st.qaReview?.checklist ?? {
      math_ok: isPublishedQAGate(st.qaGate) && Boolean(st.sympyVerified),
      mapping_ok: isPublishedQAGate(st.qaGate),
      rubric_ok: isPublishedQAGate(st.qaGate),
      language_ok: isPublishedQAGate(st.qaGate),
    };
    wsSignoff.addRow({
      recordType: 'step',
      recordId: st.stepId,
      exerciseId: st.exerciseId || '',
      skillId: st.skillId,
      track: st.track,
      unit: st.unit,
      qaGate: st.qaGate || 'draft',
      math_ok: checklist.math_ok,
      mapping_ok: checklist.mapping_ok,
      rubric_ok: checklist.rubric_ok,
      language_ok: checklist.language_ok,
      reject_reason: st.qaReview?.rejectReason || '',
      reviewer: st.qaReview?.reviewer || '',
      reviewer_notes: st.qaReview?.reviewerNotes || '',
      preflight_status: pf?.ok ? 'PASS' : 'BLOCKER',
      preflight_issues: pf?.blockers?.map((b) => b.messageAr).join(' | ') || '',
    });
  }

  for (const sk of skills) {
    const pf = audit.skillResults[sk.skillId];
    const checklist: TeacherQAChecklist = sk.qaReview?.checklist ?? {
      math_ok: isPublishedQAGate(sk.qaGate) && Boolean(sk.phase1InitialDiagnostic?.sympyVerified),
      mapping_ok: isPublishedQAGate(sk.qaGate),
      rubric_ok: isPublishedQAGate(sk.qaGate),
      language_ok: isPublishedQAGate(sk.qaGate),
    };
    wsSignoff.addRow({
      recordType: 'skill',
      recordId: sk.skillId,
      exerciseId: sk.phase1InitialDiagnostic?.exerciseId || '',
      skillId: sk.skillId,
      track: sk.track,
      unit: sk.unit,
      qaGate: sk.qaGate || 'draft',
      math_ok: checklist.math_ok,
      mapping_ok: checklist.mapping_ok,
      rubric_ok: checklist.rubric_ok,
      language_ok: checklist.language_ok,
      reject_reason: sk.qaReview?.rejectReason || '',
      reviewer: sk.qaReview?.reviewer || '',
      reviewer_notes: sk.qaReview?.reviewerNotes || '',
      preflight_status: pf?.ok ? 'PASS' : 'BLOCKER',
      preflight_issues: pf?.blockers?.map((b) => b.messageAr).join(' | ') || '',
    });
  }

  const editableCols = new Set([
    'qaGate',
    'math_ok',
    'mapping_ok',
    'rubric_ok',
    'language_ok',
    'reject_reason',
    'reviewer',
    'reviewer_notes',
  ]);
  styleHeaderRow(wsSignoff, editableCols);

  return wb;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function exportTeacherQaWorkbookToBuffer(dataset: any): Promise<Buffer> {
  const wb = await buildTeacherQaWorkbook(dataset);
  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export async function exportTeacherQaWorkbookToFile(
  datasetPath: string,
  outPath: string
): Promise<{ outPath: string; exercises: number; steps: number; skills: number; signoffRows: number }> {
  const absDataset = path.resolve(datasetPath);
  const absOut = path.resolve(outPath);
  const dataset = JSON.parse(fs.readFileSync(absDataset, 'utf8'));
  const wb = await buildTeacherQaWorkbook(dataset);
  fs.mkdirSync(path.dirname(absOut), { recursive: true });
  await wb.xlsx.writeFile(absOut);
  return {
    outPath: absOut,
    exercises: (wb.getWorksheet('Exercises')?.rowCount ?? 1) - 1,
    steps: (wb.getWorksheet('Steps')?.rowCount ?? 1) - 1,
    skills: (wb.getWorksheet('QMatrix')?.rowCount ?? 1) - 1,
    signoffRows: (wb.getWorksheet('Teacher_QA_Signoff')?.rowCount ?? 1) - 1,
  };
}

/**
 * Decision-only import: reads ONLY `Teacher_QA_Signoff` decision columns
 * (`qaGate`, `math_ok`, `mapping_ok`, `rubric_ok`, `language_ok`, `reviewer_notes`,
 * plus optional `reject_reason`, `reviewer`) and injects them back into
 * `diagnostic_runner.json` without touching formulas, statements, expected answers,
 * figures, IDs, prereqs, hints, or probes!
 */
export async function importTeacherQaDecisionsFromXlsx(
  xlsxPath: string,
  datasetPath: string
): Promise<TeacherQaImportResult> {
  const absXlsx = path.resolve(xlsxPath);
  const absDataset = path.resolve(datasetPath);

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(absXlsx);

  const wsSignoff = wb.getWorksheet('Teacher_QA_Signoff');
  if (!wsSignoff) {
    throw new Error('الورقة Teacher_QA_Signoff غير موجودة في ملف Excel.');
  }

  // Map header names -> column index dynamically (safe against column reordering)
  const colByHeader = new Map<string, number>();
  wsSignoff.getRow(1).eachCell((cell, colNum) => {
    const key = cellToString(cell.value).trim();
    if (key) colByHeader.set(key, colNum);
  });

  const requiredCols = ['recordType', 'recordId', 'qaGate', 'math_ok', 'mapping_ok', 'rubric_ok', 'language_ok', 'reviewer_notes'];
  for (const col of requiredCols) {
    if (!colByHeader.has(col)) {
      throw new Error(`العمود الإلزامي ${col} مفقود من ورقة Teacher_QA_Signoff.`);
    }
  }

  const dataset = JSON.parse(fs.readFileSync(absDataset, 'utf8'));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const stepMap = new Map<string, any>();
  for (const st of dataset.realExamDiagnosticBank || []) {
    stepMap.set(st.stepId, st);
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const skillMap = new Map<string, any>();
  for (const sk of dataset.diagnosticMaster || []) {
    skillMap.set(sk.skillId, sk);
  }

  const validSkillIds = new Set<string>(Array.from(skillMap.keys()));
  const validStepIds = new Set<string>(Array.from(stepMap.keys()));
  const validMisconceptionIds = new Set<string>(
    (dataset.misconceptionsBank || []).map((m: { misconceptionId: string }) => m.misconceptionId)
  );

  let totalSignoffRows = 0;
  let updatedSteps = 0;
  let updatedSkills = 0;
  let unchangedRows = 0;
  const blockedByPreflight: Array<{ recordType: string; recordId: string; reasons: string[] }> = [];
  const invalidRows: Array<{ rowNumber: number; reason: string }> = [];

  const getCell = (row: ExcelJS.Row, header: string): unknown => {
    const idx = colByHeader.get(header);
    return idx ? row.getCell(idx).value : undefined;
  };

  for (let r = 2; r <= wsSignoff.rowCount; r += 1) {
    const row = wsSignoff.getRow(r);
    const recordType = cellToString(getCell(row, 'recordType')).trim().toLowerCase();
    const recordId = cellToString(getCell(row, 'recordId')).trim();
    if (!recordType && !recordId) continue;
    totalSignoffRows += 1;

    if (recordType !== 'step' && recordType !== 'skill') {
      invalidRows.push({ rowNumber: r, reason: `نوع سجل غير صالح: ${recordType}` });
      continue;
    }

    const qaGateRaw = cellToString(getCell(row, 'qaGate')).trim().toLowerCase();
    if (!VALID_QA_GATE_STATUSES.has(qaGateRaw)) {
      invalidRows.push({ rowNumber: r, reason: `حالة qaGate غير صالحة (${qaGateRaw}) للصف ${recordId}` });
      continue;
    }
    const qaGate = qaGateRaw as PublicationGateStatus;

    const target = recordType === 'step' ? stepMap.get(recordId) : skillMap.get(recordId);
    if (!target) {
      invalidRows.push({ rowNumber: r, reason: `المعرّف غير موجود في المصدر الموحد: ${recordId}` });
      continue;
    }

    // Enforce Pre-Flight QA Check before allowing publish/approve from Excel!
    if (isPublishedQAGate(qaGate)) {
      const pf =
        recordType === 'step'
          ? validateStepPreflight(target, validSkillIds, validMisconceptionIds)
          : validateSkillPreflight(target, validSkillIds, validStepIds, validMisconceptionIds);
      if (!pf.ok) {
        blockedByPreflight.push({
          recordType,
          recordId,
          reasons: pf.blockers.map((b) => b.messageAr),
        });
        continue;
      }
    }

    const defaultSympyOk =
      recordType === 'step'
        ? Boolean(target.sympyVerified)
        : Boolean(target.phase1InitialDiagnostic?.sympyVerified);
    const prevChecklist: TeacherQAChecklist = target.qaReview?.checklist ?? {
      math_ok: isPublishedQAGate(target.qaGate) && defaultSympyOk,
      mapping_ok: isPublishedQAGate(target.qaGate),
      rubric_ok: isPublishedQAGate(target.qaGate),
      language_ok: isPublishedQAGate(target.qaGate),
    };

    const nextChecklist: TeacherQAChecklist = {
      math_ok: parseExcelBool(getCell(row, 'math_ok')) ?? prevChecklist.math_ok,
      mapping_ok: parseExcelBool(getCell(row, 'mapping_ok')) ?? prevChecklist.mapping_ok,
      rubric_ok: parseExcelBool(getCell(row, 'rubric_ok')) ?? prevChecklist.rubric_ok,
      language_ok: parseExcelBool(getCell(row, 'language_ok')) ?? prevChecklist.language_ok,
    };

    const reviewerNotes = cellToString(getCell(row, 'reviewer_notes')).trim().slice(0, 800);
    const rejectReason =
      qaGate === 'rejected'
        ? cellToString(getCell(row, 'reject_reason')).trim().slice(0, 200)
        : '';
    const reviewer = cellToString(getCell(row, 'reviewer')).trim().slice(0, 100);

    const changed =
      target.qaGate !== qaGate ||
      prevChecklist.math_ok !== nextChecklist.math_ok ||
      prevChecklist.mapping_ok !== nextChecklist.mapping_ok ||
      prevChecklist.rubric_ok !== nextChecklist.rubric_ok ||
      prevChecklist.language_ok !== nextChecklist.language_ok ||
      (target.qaReview?.reviewerNotes || '') !== reviewerNotes ||
      (target.qaReview?.rejectReason || '') !== rejectReason ||
      (target.qaReview?.reviewer || '') !== reviewer;

    if (!changed) {
      unchangedRows += 1;
      continue;
    }

    // Mutate ONLY teacher QA decision fields — zero formula/statement/figure/ID writes!
    target.qaGate = qaGate;
    target.qaReview = {
      checklist: nextChecklist,
      reviewer,
      reviewerNotes,
      rejectReason,
      updatedAt: new Date().toISOString(),
    };

    if (recordType === 'step') updatedSteps += 1;
    else updatedSkills += 1;
  }

  if (updatedSteps > 0 || updatedSkills > 0) {
    const tmpPath = `${absDataset}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(dataset, null, 2), 'utf8');
    fs.renameSync(tmpPath, absDataset);
  }

  return {
    datasetPath: absDataset,
    xlsxPath: absXlsx,
    totalSignoffRows,
    updatedSteps,
    updatedSkills,
    unchangedRows,
    blockedByPreflight,
    invalidRows,
  };
}

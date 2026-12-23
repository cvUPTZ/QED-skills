#!/usr/bin/env tsx
// ============================================================================
// QED — Relational Teacher QA Excel Sync CLI
//
// Usage:
//   Export review-only relational workbook from single source of truth:
//     npx tsx scripts/sync_teacher_qa_xlsx.ts --export [outPath]
//
//   Import ONLY Teacher_QA_Signoff decision columns back into diagnostic_runner.json:
//     npx tsx scripts/sync_teacher_qa_xlsx.ts --import <inPath> [--dataset <jsonPath>]
//
// Single Source of Truth: server/data/diagnostic_runner.json
// ============================================================================

import path from 'node:path';
import {
  exportTeacherQaWorkbookToFile,
  importTeacherQaDecisionsFromXlsx,
} from '../server/teacherQaXlsx';

const WORKSPACE_ROOT = path.resolve(process.cwd());
const DEFAULT_DATASET = path.resolve(WORKSPACE_ROOT, 'server/data/diagnostic_runner.json');
const DEFAULT_OUT = path.resolve(WORKSPACE_ROOT, 'server/exports/teacher_qa_review.xlsx');

function ensureConfinedPath(candidate: string, label: string): string {
  const resolved = path.resolve(candidate);
  const allowedRoots = [WORKSPACE_ROOT, '/tmp'];
  const ok = allowedRoots.some(
    (root) => resolved === root || resolved.startsWith(root.endsWith(path.sep) ? root : `${root}${path.sep}`)
  );
  if (!ok) {
    throw new Error(`Refused ${label} outside allowed workspace/tmp roots: ${resolved}`);
  }
  return resolved;
}

function getArgValue(args: string[], flag: string): string | null {
  const idx = args.indexOf(flag);
  if (idx === -1) return null;
  const next = args[idx + 1];
  if (!next || next.startsWith('--')) return null;
  return next;
}

async function main() {
  const args = process.argv.slice(2);
  const isExport = args.includes('--export');
  const isImport = args.includes('--import');

  if (isExport === isImport) {
    console.error(
      [
        'Usage:',
        '  npx tsx scripts/sync_teacher_qa_xlsx.ts --export [outPath] [--dataset <jsonPath>]',
        '  npx tsx scripts/sync_teacher_qa_xlsx.ts --import <inPath> [--dataset <jsonPath>]',
      ].join('\n')
    );
    process.exit(1);
  }

  const datasetArg = getArgValue(args, '--dataset') || DEFAULT_DATASET;
  const datasetPath = ensureConfinedPath(datasetArg, 'dataset path');

  if (isExport) {
    const outArg = getArgValue(args, '--export') || DEFAULT_OUT;
    const outPath = ensureConfinedPath(outArg, 'export output path');
    const summary = await exportTeacherQaWorkbookToFile(datasetPath, outPath);
    console.log(JSON.stringify({ mode: 'export', ...summary }, null, 2));
    return;
  }

  const inArg = getArgValue(args, '--import');
  if (!inArg) {
    console.error('Error: --import requires a path to an .xlsx workbook.');
    process.exit(1);
  }
  const inPath = ensureConfinedPath(inArg, 'import input path');
  const result = await importTeacherQaDecisionsFromXlsx(inPath, datasetPath);
  console.log(JSON.stringify({ mode: 'import', ...result }, null, 2));
}

main().catch((err) => {
  console.error('[sync_teacher_qa_xlsx] Failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});

#!/usr/bin/env tsx
/**
 * QED Selective Page Structural & Visual-Digest Diff Gate (Step 5)
 *
 * Computes 100% deterministic per-track rendering digests across ALL published
 * diagnostic items in all 20 tracks (1AP–3AS): math BiDi segments, sub-question
 * response primitives, canonical prompt & solution SVG hashes, LaTeX fields,
 * and trimester metadata. Reports ONLY changed track pages and exact modified
 * item IDs against `.qed-baselines/paper_snapshots.json`.
 *
 * Usage:
 *   npx tsx scripts/verify_paper_diff.ts --update      # Save/refresh baseline
 *   npx tsx scripts/verify_paper_diff.ts               # Diff changed pages only
 *   npx tsx scripts/verify_paper_diff.ts --track=1AS-ST
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  getEducatorRawDiagnosticDataset,
  isPublishedQAGate,
} from '../server/diagnosticEngine.js';
import { getCanonical4amFigure } from '../src/lib/textbook4amFigures.ts';
import { segmentMathLine } from '../src/lib/mathSegment.ts';
import { classifySubQuestion } from '../src/lib/subQuestionClassifier.ts';
import { parseExamStatement } from '../src/lib/examLineFormatter.ts';

const ROOT = path.resolve(process.cwd());
const BASELINE_PATH = path.resolve(ROOT, '.qed-baselines/paper_snapshots.json');

interface ItemDigestEntry {
  itemId: string;
  digest: string;
  primitives: string[];
  hasSvg: boolean;
  hasSolutionSvg: boolean;
}

interface PageSnapshotEntry {
  track: string;
  pageKey: string;
  itemCount: number;
  digest: string;
  svgCount: number;
  items: ItemDigestEntry[];
}

interface SnapshotBaseline {
  version: 1;
  generatedAt: string;
  pages: Record<string, PageSnapshotEntry>;
}

function sha256(input: string): string {
  return crypto.createHash('sha256').update(input, 'utf8').digest('hex').slice(0, 16);
}

function buildDeterministicTrackSnapshots(trackArg?: string): Record<string, PageSnapshotEntry> {
  const dataset = getEducatorRawDiagnosticDataset();
  const domainBySkill = new Map(
    dataset.diagnosticMaster.map((s) => [s.skillId, s.domainAr])
  );

  const stepsByTrack = new Map<string, typeof dataset.realExamDiagnosticBank>();
  for (const t of dataset.tracks) {
    if (trackArg && t.track !== trackArg) continue;
    stepsByTrack.set(t.track, []);
  }

  for (const st of dataset.realExamDiagnosticBank) {
    if (trackArg && st.track !== trackArg) continue;
    if (!isPublishedQAGate(st.qaGate)) continue;
    const list = stepsByTrack.get(st.track) ?? [];
    list.push(st);
    stepsByTrack.set(st.track, list);
  }

  const pages: Record<string, PageSnapshotEntry> = {};

  for (const [track, steps] of stepsByTrack.entries()) {
    const sorted = [...steps].sort((a, b) => a.stepId.localeCompare(b.stepId));
    const itemDigests: ItemDigestEntry[] = sorted.map((st) => {
      const stmt = st.statementAr || '';
      const domainAr = domainBySkill.get(st.skillId) || '';
      const parsed = parseExamStatement(stmt);
      const sharedIntro = parsed
        .filter((l) => l.kind === 'context')
        .map((l) => l.text)
        .join(' ');
      const subLines = parsed.filter((l) => l.kind === 'question' || l.kind === 'subquestion');
      const targets = subLines.length > 0 ? subLines.map((l) => l.text) : [stmt];

      const primitives = targets.map((subText) => {
        const cls = classifySubQuestion({
          subText,
          sharedIntro,
          fullExerciseText: stmt,
          domainAr,
          track,
        });
        return cls.primitive;
      });

      const segments = stmt
        .split(/\n+/)
        .map((line) => segmentMathLine(line).map((s) => `${s.t}:${s.v}`).join('|'))
        .join('\n');

      const canonicalFig =
        track === '4AM' ? getCanonical4amFigure(st.exerciseId, stmt) : null;
      const promptSvg = canonicalFig?.svg || st.canonicalFigureSvg || null;
      const solutionSvg = st.solutionFigureSvg || null;

      const payload = JSON.stringify({
        stepId: st.stepId,
        skillId: st.skillId,
        term: st.term || null,
        unit: st.unit,
        segments,
        primitives,
        promptLatex: st.promptLatex || null,
        expectedLatex: st.expectedLatex || null,
        svg: promptSvg ? sha256(promptSvg) : null,
        solSvg: solutionSvg ? sha256(solutionSvg) : null,
      });

      return {
        itemId: st.stepId,
        digest: sha256(payload),
        primitives,
        hasSvg: Boolean(promptSvg),
        hasSolutionSvg: Boolean(solutionSvg),
      };
    });

    const pageKey = `${track}:published-bank`;
    pages[pageKey] = {
      track,
      pageKey,
      itemCount: itemDigests.length,
      svgCount: itemDigests.filter((i) => i.hasSvg).length,
      digest: sha256(JSON.stringify(itemDigests)),
      items: itemDigests,
    };
  }

  return pages;
}

function main(): void {
  const args = process.argv.slice(2);
  const updateMode = args.includes('--update');
  const strictMode = args.includes('--strict');
  const trackArg = args.find((a) => a.startsWith('--track='))?.split('=')[1];

  const currentPages = buildDeterministicTrackSnapshots(trackArg);

  if (updateMode || !fs.existsSync(BASELINE_PATH)) {
    let mergedPages = currentPages;
    if (trackArg && fs.existsSync(BASELINE_PATH)) {
      const existing = JSON.parse(fs.readFileSync(BASELINE_PATH, 'utf8')) as SnapshotBaseline;
      mergedPages = { ...existing.pages, ...currentPages };
    }
    fs.mkdirSync(path.dirname(BASELINE_PATH), { recursive: true });
    const snapshot: SnapshotBaseline = {
      version: 1,
      generatedAt: new Date().toISOString(),
      pages: mergedPages,
    };
    fs.writeFileSync(BASELINE_PATH, JSON.stringify(snapshot, null, 2) + '\n', 'utf8');
    console.log(
      `QED Selective Page Diff — Baseline updated (${Object.keys(mergedPages).length} deterministic track page(s) saved to .qed-baselines/paper_snapshots.json).`
    );
    process.exit(0);
  }

  const baseline = JSON.parse(fs.readFileSync(BASELINE_PATH, 'utf8')) as SnapshotBaseline;
  const changedPages: Array<{
    pageKey: string;
    status: 'CHANGED' | 'ADDED';
    changedItems: string[];
  }> = [];

  for (const [pageKey, curr] of Object.entries(currentPages)) {
    const prev = baseline.pages[pageKey];
    if (!prev) {
      changedPages.push({
        pageKey,
        status: 'ADDED',
        changedItems: curr.items.map((i) => i.itemId),
      });
      continue;
    }
    if (prev.digest !== curr.digest) {
      const prevMap = new Map(prev.items.map((i) => [i.itemId, i.digest]));
      const currIds = new Set(curr.items.map((i) => i.itemId));
      const changedItems = curr.items
        .filter((i) => prevMap.get(i.itemId) !== i.digest)
        .map((i) => i.itemId);
      const removedItems = prev.items
        .filter((i) => !currIds.has(i.itemId))
        .map((i) => `-${i.itemId}`);
      changedPages.push({
        pageKey,
        status: 'CHANGED',
        changedItems: [...changedItems, ...removedItems],
      });
    }
  }

  console.log(
    `\nQED Selective Page Diff — Scanned ${Object.keys(currentPages).length} track page(s) against baseline (${baseline.generatedAt}).`
  );
  if (changedPages.length === 0) {
    console.log('PASS: 0 pages changed — no visual re-review required.\n');
    process.exit(0);
  }

  console.log(`DIFF DETECTED on ${changedPages.length} page(s) only (unchanged pages skipped):`);
  for (const ch of changedPages) {
    console.log(`  [${ch.status}] ${ch.pageKey} -> modified items: ${ch.changedItems.join(', ')}`);
  }
  console.log('Run `npm run verify:diff:update` after visually approving the changed page(s).\n');
  if (strictMode) process.exit(1);
}

main();

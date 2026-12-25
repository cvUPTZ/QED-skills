#!/usr/bin/env tsx
// ============================================================================
// QED Diagnostic Charter — Automated Authoring & Publication Preflight CLI
//
// Usage:
//   npx tsx scripts/verify_charter_gate.ts [--track=4AM] [--strict] [--limit=20] [--dataset=<path>]
//
// Report mode (default): prints Markdown summary table by track + top blockers, exits 0.
// Strict mode (--strict): exits 1 if blockers > 0, else 0.
// ============================================================================

import fs from 'node:fs';
import path from 'node:path';
import { auditDiagnosticCharter, type CharterViolation } from '../server/charterGate.js';

const WORKSPACE_ROOT = path.resolve(process.cwd());
const DEFAULT_DATASET = path.resolve(WORKSPACE_ROOT, 'server/data/diagnostic_runner.json');

interface CliOptions {
  track?: string;
  strict: boolean;
  limit: number;
  datasetPath: string;
}

function parseArgs(argv: string[]): CliOptions {
  let track: string | undefined;
  let strict = false;
  let limit = 15;
  let datasetPath = DEFAULT_DATASET;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--strict') {
      strict = true;
    } else if (arg.startsWith('--track=')) {
      track = arg.slice('--track='.length).trim() || undefined;
    } else if (arg === '--track' && argv[i + 1] && !argv[i + 1].startsWith('--')) {
      track = argv[i + 1].trim() || undefined;
      i += 1;
    } else if (arg.startsWith('--limit=')) {
      const parsed = Number.parseInt(arg.slice('--limit='.length), 10);
      if (Number.isFinite(parsed) && parsed > 0) limit = parsed;
    } else if (arg.startsWith('--dataset=')) {
      datasetPath = path.resolve(arg.slice('--dataset='.length).trim());
    } else if (arg === '--dataset' && argv[i + 1] && !argv[i + 1].startsWith('--')) {
      datasetPath = path.resolve(argv[i + 1].trim());
      i += 1;
    }
  }

  return { track, strict, limit, datasetPath };
}

function escapeCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim();
}

function formatBlockerCodeBreakdown(blockers: CharterViolation[]): string {
  const counts = new Map<string, number>();
  for (const b of blockers) {
    const key = `Rule ${b.ruleNumber} (${b.code})`;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  const rows = Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([label, count]) => `| ${escapeCell(label)} | ${count} |`);

  return [
    '### Blocker Breakdown by Rule',
    '',
    '| Rule / Code | Count |',
    '| --- | ---: |',
    ...rows,
  ].join('\n');
}

function main(): void {
  const opts = parseArgs(process.argv.slice(2));
  const raw = fs.readFileSync(opts.datasetPath, 'utf8');
  const dataset: unknown = JSON.parse(raw);

  const report = auditDiagnosticCharter(dataset, { track: opts.track });
  const trackEntries = Object.entries(report.summaryByTrack);

  let totalSkills = 0;
  let totalPublishedSteps = 0;
  let totalBlockers = 0;
  let totalWarnings = 0;

  for (const [, summary] of trackEntries) {
    totalSkills += summary.skills;
    totalPublishedSteps += summary.publishedSteps;
    totalBlockers += summary.blockers;
    totalWarnings += summary.warnings;
  }

  const lines: string[] = [
    `## QED Diagnostic Charter Preflight Report${opts.track ? ` (${opts.track})` : ' (All Tracks)'}`,
    '',
    `- **Status**: ${report.ok ? 'PASS' : 'FAIL'} (${totalBlockers} blockers, ${totalWarnings} warnings)`,
    `- **Mode**: ${opts.strict ? 'strict (exit 1 on blockers)' : 'report (exit 0)'}`,
    `- **Dataset**: \`${path.relative(WORKSPACE_ROOT, opts.datasetPath).replace(/\\/g, '/')}\``,
    '',
    '### Summary by Track',
    '',
    '| Track | Skills | Published Steps | Blockers | Warnings | Status |',
    '| --- | ---: | ---: | ---: | ---: | --- |',
  ];

  for (const [track, summary] of trackEntries) {
    const status = summary.blockers === 0 ? 'PASS' : 'BLOCKED';
    lines.push(
      `| ${escapeCell(track)} | ${summary.skills} | ${summary.publishedSteps} | ${summary.blockers} | ${summary.warnings} | ${status} |`
    );
  }

  if (trackEntries.length > 1) {
    lines.push(
      `| **TOTAL** | **${totalSkills}** | **${totalPublishedSteps}** | **${totalBlockers}** | **${totalWarnings}** | **${report.ok ? 'PASS' : 'BLOCKED'}** |`
    );
  }

  if (report.blockers.length > 0) {
    lines.push('', formatBlockerCodeBreakdown(report.blockers));
    const shown = report.blockers.slice(0, opts.limit);
    lines.push(
      '',
      `### Top Blockers (showing ${shown.length} of ${report.blockers.length})`,
      '',
      '| # | Track | Rule | Record | Skill | Code | Message |',
      '| ---: | --- | ---: | --- | --- | --- | --- |'
    );
    shown.forEach((b, idx) => {
      lines.push(
        `| ${idx + 1} | ${escapeCell(b.track)} | R${b.ruleNumber} | \`${escapeCell(b.recordId)}\` | \`${escapeCell(b.skillId || '-')}\` | \`${escapeCell(b.code)}\` | ${escapeCell(b.message)} |`
      );
    });
  } else {
    lines.push('', 'No Charter blockers detected.');
  }

  console.log(lines.join('\n'));

  if (opts.strict && report.blockers.length > 0) {
    process.exit(1);
  }
}

main();

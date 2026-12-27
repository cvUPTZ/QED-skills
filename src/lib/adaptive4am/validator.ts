import type {
  Adaptive4amBank,
  Item,
  ItemFormat,
  MisconceptionEntry,
  PrerequisiteGraph,
  Role,
  ValidationError,
  ValidationResult,
  WorkedExample,
} from './types.js';

export const REQUIRED_COUNTS_BY_ROLE: Readonly<Record<Role, number>> = {
  screening: 2,
  confirm: 1,
  transfer: 1,
  retention: 1,
};

export const ALLOWED_FORMATS_BY_ROLE: Readonly<Record<Role, readonly ItemFormat[]>> = {
  screening: ['qcm'],
  confirm: ['qcm', 'numeric'],
  transfer: ['open'],
  retention: ['open', 'numeric'],
};

const PLACEHOLDER_PATTERNS: readonly RegExp[] = [
  /مثال\s+موازٍ\s+بدون\s+كشف\s+الحل/i,
  /مهمة\s+تحويل\s+مستقلة\s*\(0\s*تلميحات\)\s*بأرقام\s+جديدة\s+تقيس/i,
  /أعِد\s+إنجاز\s+مهمة\s+انتقال\s+مماثلة\s+بسياق\s+مختلف/i,
  /أعد\s+المحاولة\s+بأرقام\s+أبسط/i,
  /اقرأ\s+المطلوب\s+بدقة\s+وحدّد\s+المعطيات\s+الأساسية\s+المتعلقة\s+بـ/i,
  /تحقق\s+مستقل\s*\(0\s*تلميحات\)\s*من\s+المعيار\s+الأدائي/i,
  /\b(?:TODO|TBD|FIXME|PLACEHOLDER|LOREM\s+IPSUM|COMING\s+SOON)\b/i,
  /\[\s*(?:قريباً|مثال|نص|إجابة|placeholder|todo)\s*\]/i,
];

function normalizeText(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().toLowerCase();
}

export function detectPlaceholderText(text: string): string | null {
  if (!text) return null;
  for (const rx of PLACEHOLDER_PATTERNS) {
    const m = text.match(rx);
    if (m) return m[0];
  }
  return null;
}

/**
 * Detects directed prerequisite cycles (including self-loops) in the skill graph.
 * Returns one list of skill IDs per discovered cycle (e.g. ['4AM-001', '4AM-002', '4AM-001']).
 */
export function findPrerequisiteCycles(graph: PrerequisiteGraph): string[][] {
  const nodeMap = new Map<string, string[]>();
  for (const node of graph.nodes) {
    nodeMap.set(node.skillId, node.prereqSkillIds ?? []);
  }

  // 0 = unvisited, 1 = visiting (on stack), 2 = visited
  const state = new Map<string, 0 | 1 | 2>();
  const stack: string[] = [];
  const cycles: string[][] = [];

  const dfs = (u: string): void => {
    state.set(u, 1);
    stack.push(u);
    const prereqs = nodeMap.get(u) ?? [];
    for (const v of prereqs) {
      if (!nodeMap.has(v)) continue; // external (e.g. 3AM) prereq outside local graph
      const vState = state.get(v) ?? 0;
      if (vState === 1) {
        const idx = stack.indexOf(v);
        if (idx !== -1) {
          cycles.push([...stack.slice(idx), v]);
        }
      } else if (vState === 0) {
        dfs(v);
      }
    }
    stack.pop();
    state.set(u, 2);
  };

  for (const node of graph.nodes) {
    if ((state.get(node.skillId) ?? 0) === 0) {
      dfs(node.skillId);
    }
  }

  return cycles;
}

export interface ValidateItemOptions {
  knownSkillIds?: ReadonlySet<string>;
  knownMisconceptionIds?: ReadonlySet<string>;
  requireReviewed?: boolean;
}

export function validateItem(item: Item, opts: ValidateItemOptions = {}): ValidationError[] {
  const errors: ValidationError[] = [];
  const requireReviewed = opts.requireReviewed ?? true;

  if (!item.id?.trim()) {
    errors.push({ code: 'EMPTY_FIELD', message: 'Item id is required.', skillId: item.skillId });
  }
  if (!item.skillId?.trim()) {
    errors.push({ code: 'EMPTY_FIELD', message: 'Item skillId is required.', itemId: item.id });
  } else if (opts.knownSkillIds && !opts.knownSkillIds.has(item.skillId)) {
    errors.push({
      code: 'UNKNOWN_SKILL_ID',
      itemId: item.id,
      skillId: item.skillId,
      message: `Item ${item.id} references unknown skillId "${item.skillId}".`,
    });
  }

  if (item.trimester !== 1 && item.trimester !== 2 && item.trimester !== 3) {
    errors.push({
      code: 'INVALID_TRIMESTER',
      itemId: item.id,
      skillId: item.skillId,
      message: `Item ${item.id} has invalid trimester "${String(item.trimester)}".`,
    });
  }

  const allowedFormats = ALLOWED_FORMATS_BY_ROLE[item.role];
  if (!allowedFormats || !allowedFormats.includes(item.format)) {
    errors.push({
      code: 'INVALID_ROLE_FORMAT',
      itemId: item.id,
      skillId: item.skillId,
      message: `Item ${item.id} has format "${item.format}" which is not allowed for role "${item.role}".`,
    });
  }

  if (!item.stem?.trim()) {
    errors.push({
      code: 'EMPTY_FIELD',
      itemId: item.id,
      skillId: item.skillId,
      message: `Item ${item.id} stem is empty.`,
    });
  } else {
    const ph = detectPlaceholderText(item.stem);
    if (ph) {
      errors.push({
        code: 'PLACEHOLDER_TEXT',
        itemId: item.id,
        skillId: item.skillId,
        message: `Item ${item.id} stem contains placeholder text: "${ph}".`,
      });
    }
  }

  if (!item.answer?.trim()) {
    errors.push({
      code: 'EMPTY_FIELD',
      itemId: item.id,
      skillId: item.skillId,
      message: `Item ${item.id} answer is empty.`,
    });
  } else {
    const ph = detectPlaceholderText(item.answer);
    if (ph) {
      errors.push({
        code: 'PLACEHOLDER_TEXT',
        itemId: item.id,
        skillId: item.skillId,
        message: `Item ${item.id} answer contains placeholder text: "${ph}".`,
      });
    }
  }

  if (requireReviewed && !item.reviewedBy?.trim()) {
    errors.push({
      code: 'UNREVIEWED_ITEM',
      itemId: item.id,
      skillId: item.skillId,
      message: `Item ${item.id} has no teacher review (reviewedBy is missing).`,
    });
  }

  if (item.format === 'qcm') {
    const choices = item.choices ?? [];
    if (choices.length < 2) {
      errors.push({
        code: 'QCM_MISSING_CHOICES',
        itemId: item.id,
        skillId: item.skillId,
        message: `QCM item ${item.id} must have at least 2 choices (found ${choices.length}).`,
      });
    }

    const seenIds = new Set<string>();
    const seenTexts = new Set<string>();
    let answerMatchedChoice = false;

    for (const ch of choices) {
      const cid = (ch.id ?? '').trim();
      const ctext = (ch.text ?? '').trim();

      if (!cid || !ctext) {
        errors.push({
          code: 'EMPTY_FIELD',
          itemId: item.id,
          skillId: item.skillId,
          choiceId: ch.id,
          message: `Choice in item ${item.id} has empty id or text.`,
        });
        continue;
      }

      if (seenIds.has(cid)) {
        errors.push({
          code: 'DUPLICATE_CHOICE',
          itemId: item.id,
          skillId: item.skillId,
          choiceId: cid,
          message: `Item ${item.id} has duplicate choice id "${cid}".`,
        });
      }
      seenIds.add(cid);

      const normText = normalizeText(ctext);
      if (seenTexts.has(normText)) {
        errors.push({
          code: 'DUPLICATE_CHOICE',
          itemId: item.id,
          skillId: item.skillId,
          choiceId: cid,
          message: `Item ${item.id} has duplicate choice text "${ctext}".`,
        });
      }
      seenTexts.add(normText);

      const ph = detectPlaceholderText(ctext);
      if (ph) {
        errors.push({
          code: 'PLACEHOLDER_TEXT',
          itemId: item.id,
          skillId: item.skillId,
          choiceId: cid,
          message: `Choice "${cid}" in item ${item.id} contains placeholder text: "${ph}".`,
        });
      }

      const isCorrect = cid === item.answer;
      if (isCorrect) {
        answerMatchedChoice = true;
        if (ch.misconceptionId?.trim()) {
          errors.push({
            code: 'CORRECT_CHOICE_HAS_MISCONCEPTION',
            itemId: item.id,
            skillId: item.skillId,
            choiceId: cid,
            message: `Correct choice "${cid}" in item ${item.id} must not carry a misconceptionId.`,
          });
        }
      } else {
        const mid = ch.misconceptionId?.trim();
        if (!mid) {
          errors.push({
            code: 'WRONG_CHOICE_NO_MISCONCEPTION',
            itemId: item.id,
            skillId: item.skillId,
            choiceId: cid,
            message: `Wrong choice "${cid}" in item ${item.id} is missing a misconceptionId.`,
          });
        } else if (opts.knownMisconceptionIds && !opts.knownMisconceptionIds.has(mid)) {
          errors.push({
            code: 'UNKNOWN_MISCONCEPTION_ID',
            itemId: item.id,
            skillId: item.skillId,
            choiceId: cid,
            message: `Wrong choice "${cid}" in item ${item.id} references unknown misconceptionId "${mid}".`,
          });
        }
      }
    }

    if (choices.length >= 2 && !answerMatchedChoice) {
      errors.push({
        code: 'ANSWER_NOT_IN_CHOICES',
        itemId: item.id,
        skillId: item.skillId,
        message: `Item ${item.id} answer "${item.answer}" does not match any choice id.`,
      });
    }
  }

  return errors;
}

export function validateWorkedExample(
  example: WorkedExample,
  requireReviewed = true
): ValidationError[] {
  const errors: ValidationError[] = [];
  const fields: Array<[string, string]> = [
    ['problemAr', example.problemAr ?? ''],
    ['finalAnswerAr', example.finalAnswerAr ?? ''],
    ...(example.stepsAr ?? []).map((s, i): [string, string] => [`stepsAr[${i}]`, s]),
  ];

  if (!example.problemAr?.trim() || !example.finalAnswerAr?.trim() || !example.stepsAr?.length) {
    errors.push({
      code: 'EMPTY_FIELD',
      skillId: example.skillId,
      message: `Worked example for ${example.skillId} is missing problemAr, stepsAr, or finalAnswerAr.`,
    });
  }

  for (const [label, val] of fields) {
    const ph = detectPlaceholderText(val);
    if (ph) {
      errors.push({
        code: 'PLACEHOLDER_TEXT',
        skillId: example.skillId,
        message: `Worked example for ${example.skillId} (${label}) contains placeholder text: "${ph}".`,
      });
    }
  }

  if (requireReviewed && !example.reviewedBy?.trim()) {
    errors.push({
      code: 'UNREVIEWED_ITEM',
      skillId: example.skillId,
      message: `Worked example for ${example.skillId} has no teacher review (reviewedBy is missing).`,
    });
  }

  return errors;
}

export interface ValidateBankOptions {
  /** Reject items without reviewedBy (default true — student safety gate). */
  requireReviewed?: boolean;
  /** Enforce the 5-item set (2 screening, 1 confirm, 1 transfer, 1 retention) per skill (default true). */
  requireFiveItemSet?: boolean;
}

/**
 * Validates an entire Adaptive 4AM item bank against all structural, pedagogical,
 * misconception-mapping, placeholder, DAG acyclicity, completeness, and review rules.
 */
export function validateAdaptive4amBank(
  bank: Adaptive4amBank,
  opts: ValidateBankOptions = {}
): ValidationResult {
  const requireReviewed = opts.requireReviewed ?? true;
  const requireFiveItemSet = opts.requireFiveItemSet ?? true;
  const errors: ValidationError[] = [];

  // 1. Prerequisite graph acyclicity
  const cycles = findPrerequisiteCycles(bank.graph);
  for (const cycle of cycles) {
    errors.push({
      code: 'PREREQ_CYCLE',
      skillId: cycle[0],
      message: `Prerequisite cycle detected: ${cycle.join(' -> ')}.`,
    });
  }

  const knownSkillIds = new Set(bank.graph.nodes.map((n) => n.skillId));
  const knownMisconceptionIds =
    bank.misconceptions && bank.misconceptions.length > 0
      ? new Set(bank.misconceptions.map((m: MisconceptionEntry) => m.id))
      : undefined;

  // 2. Validate every item & check unique IDs
  const seenItemIds = new Set<string>();
  const countsBySkill = new Map<string, Record<Role, number>>();
  for (const skillId of knownSkillIds) {
    countsBySkill.set(skillId, { screening: 0, confirm: 0, transfer: 0, retention: 0 });
  }

  for (const item of bank.items) {
    if (item.id && seenItemIds.has(item.id)) {
      errors.push({
        code: 'DUPLICATE_ITEM_ID',
        itemId: item.id,
        skillId: item.skillId,
        message: `Duplicate item id "${item.id}".`,
      });
    }
    seenItemIds.add(item.id);

    const itemErrors = validateItem(item, {
      knownSkillIds,
      knownMisconceptionIds,
      requireReviewed,
    });
    errors.push(...itemErrors);

    const bucket = countsBySkill.get(item.skillId);
    if (bucket && item.role in bucket) {
      bucket[item.role] += 1;
    }
  }

  // 3. Validate worked examples if present
  for (const ex of bank.workedExamples ?? []) {
    errors.push(...validateWorkedExample(ex, requireReviewed));
  }

  // 4. Enforce the five-item set per skill
  if (requireFiveItemSet) {
    for (const [skillId, counts] of countsBySkill.entries()) {
      const missing: string[] = [];
      for (const role of Object.keys(REQUIRED_COUNTS_BY_ROLE) as Role[]) {
        const needed = REQUIRED_COUNTS_BY_ROLE[role];
        const have = counts[role];
        if (have < needed) {
          missing.push(`${role}: ${have}/${needed}`);
        }
      }
      if (missing.length > 0) {
        errors.push({
          code: 'MISSING_FIVE_ITEM_SET',
          skillId,
          message: `Skill ${skillId} is missing required items (${missing.join(', ')}).`,
        });
      }
    }
  }

  return { ok: errors.length === 0, errors };
}

/**
 * Runtime student safety barrier: strips any unreviewed or structurally invalid items
 * so unreviewed items can never reach a student session.
 */
export function filterStudentReadyItems(
  items: readonly Item[],
  opts?: {
    graph?: PrerequisiteGraph;
    misconceptions?: readonly MisconceptionEntry[];
  }
): Item[] {
  const knownSkillIds = opts?.graph
    ? new Set(opts.graph.nodes.map((n) => n.skillId))
    : undefined;
  const knownMisconceptionIds =
    opts?.misconceptions && opts.misconceptions.length > 0
      ? new Set(opts.misconceptions.map((m) => m.id))
      : undefined;

  return items.filter(
    (item) =>
      validateItem(item, {
        knownSkillIds,
        knownMisconceptionIds,
        requireReviewed: true,
      }).length === 0
  );
}

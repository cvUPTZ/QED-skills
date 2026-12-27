import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  ADAPTIVE_ENGINE_VERSION,
  appendSessionResponse,
  createAdaptiveSessionRecord,
  createLocalStorageAdapter,
  deriveAllStatuses,
  generatePseudonymousStudentId,
  isValidPseudonymousStudentId,
  nextStep,
  resumeAdaptiveSession,
  type Item,
  type MinimalKeyValueStorage,
  type PrerequisiteGraph,
  type Response,
} from '../src/lib/adaptive4am/index.ts';
import { createAdaptive4amServerStore } from '../server/adaptive4amStore.ts';

function makeMiniGraph(): PrerequisiteGraph {
  return {
    track: '4AM',
    nodes: [
      { skillId: '4AM-001', nameAr: 'PGCD', trimester: 1, prereqSkillIds: [] },
      { skillId: '4AM-002', nameAr: 'x^2 = a', trimester: 1, prereqSkillIds: ['4AM-001'] },
      { skillId: '4AM-003', nameAr: 'الجذور التربيعية', trimester: 1, prereqSkillIds: ['4AM-002'] },
      { skillId: '4AM-006', nameAr: 'المتطابقات', trimester: 2, prereqSkillIds: ['4AM-003'] },
      { skillId: '4AM-007', nameAr: 'الجداء المعدوم', trimester: 2, prereqSkillIds: ['4AM-006'] },
    ],
  };
}

function makeMiniItems(graph: PrerequisiteGraph): Item[] {
  const items: Item[] = [];
  for (const n of graph.nodes) {
    items.push(
      {
        id: `${n.skillId}-SCR-1`,
        skillId: n.skillId,
        role: 'screening',
        format: 'qcm',
        stem: `فرز أ — ${n.nameAr}`,
        choices: [
          { id: 'a', text: `صحيح ${n.skillId}` },
          { id: 'b', text: `خطأ 1 ${n.skillId}`, misconceptionId: `M-${n.skillId}-1` },
          { id: 'c', text: `خطأ 2 ${n.skillId}`, misconceptionId: `M-${n.skillId}-2` },
        ],
        answer: 'a',
        trimester: n.trimester,
        reviewedBy: 'Prof. Reviewer',
      },
      {
        id: `${n.skillId}-SCR-2`,
        skillId: n.skillId,
        role: 'screening',
        format: 'qcm',
        stem: `فرز ب — ${n.nameAr}`,
        choices: [
          { id: 'a', text: `خطأ 1 ${n.skillId}`, misconceptionId: `M-${n.skillId}-1` },
          { id: 'b', text: `صحيح ${n.skillId}` },
          { id: 'c', text: `خطأ 2 ${n.skillId}`, misconceptionId: `M-${n.skillId}-2` },
        ],
        answer: 'b',
        trimester: n.trimester,
        reviewedBy: 'Prof. Reviewer',
      },
      {
        id: `${n.skillId}-CONF-1`,
        skillId: n.skillId,
        role: 'confirm',
        format: 'qcm',
        stem: `تأكيد — ${n.nameAr}`,
        choices: [
          { id: 'a', text: `خطأ 1 ${n.skillId}`, misconceptionId: `M-${n.skillId}-1` },
          { id: 'b', text: `صحيح ${n.skillId}` },
        ],
        answer: 'b',
        trimester: n.trimester,
        reviewedBy: 'Prof. Reviewer',
      },
      {
        id: `${n.skillId}-TRF-1`,
        skillId: n.skillId,
        role: 'transfer',
        format: 'open',
        stem: `تحويل — ${n.nameAr}`,
        answer: `جواب ${n.skillId}`,
        trimester: n.trimester,
        reviewedBy: 'Prof. Reviewer',
      },
      {
        id: `${n.skillId}-RET-1`,
        skillId: n.skillId,
        role: 'retention',
        format: 'numeric',
        stem: `احتفاظ — ${n.nameAr}`,
        answer: '12',
        trimester: n.trimester,
        reviewedBy: 'Prof. Reviewer',
      }
    );
  }
  return items;
}

function createFakeLocalStorage(): MinimalKeyValueStorage {
  const backing = new Map<string, string>();
  return {
    getItem: (k) => backing.get(k) ?? null,
    setItem: (k, v) => {
      backing.set(k, v);
    },
    removeItem: (k) => {
      backing.delete(k);
    },
    get length() {
      return backing.size;
    },
    key: (idx) => Array.from(backing.keys())[idx] ?? null,
  };
}

test('generates valid opaque pseudonymous student IDs and rejects real names / invalid formats', () => {
  const id1 = generatePseudonymousStudentId('4AM');
  const id2 = generatePseudonymousStudentId('4AM');
  assert.ok(isValidPseudonymousStudentId(id1), `Unexpected format: ${id1}`);
  assert.ok(isValidPseudonymousStudentId(id2), `Unexpected format: ${id2}`);
  assert.notEqual(id1, id2);
  assert.equal(isValidPseudonymousStudentId('Ahmed Benali'), false);
  assert.equal(isValidPseudonymousStudentId('student@school.dz'), false);

  assert.throws(() =>
    createAdaptiveSessionRecord({
      itemBankVersion: '2026.12.1',
      studentPseudoId: 'Ahmed Benali',
    })
  );
});

test('append-only response log stamps itemBankVersion & engineVersion and never mutates prior responses', () => {
  const t0 = Date.UTC(2026, 11, 27, 8, 0, 0);
  const rec0 = createAdaptiveSessionRecord({
    track: '4AM',
    itemBankVersion: '4am-bank-v2',
    now: t0,
  });
  assert.equal(rec0.itemBankVersion, '4am-bank-v2');
  assert.equal(rec0.engineVersion, ADAPTIVE_ENGINE_VERSION);
  assert.equal(rec0.responses.length, 0);

  const r1: Response = {
    itemId: '4AM-003-SCR-1',
    choiceId: 'b',
    correct: false,
    confidence: 'unsure',
    ms: 14_000,
    at: new Date(t0 + 14_000).toISOString(),
  };
  const rec1 = appendSessionResponse(rec0, r1, t0 + 14_000);
  assert.equal(rec0.responses.length, 0, 'Original record must remain immutable');
  assert.equal(rec1.responses.length, 1);

  const r2: Response = {
    itemId: '4AM-003-CONF-1',
    choiceId: 'a',
    correct: false,
    confidence: 'sure',
    ms: 11_000,
    at: new Date(t0 + 25_000).toISOString(),
  };
  const rec2 = appendSessionResponse(rec1, r2, t0 + 25_000);
  assert.equal(rec2.responses.length, 2);
  assert.deepEqual(rec2.responses[0], rec1.responses[0]);

  // Rejects malformed negative ms
  assert.throws(() =>
    appendSessionResponse(rec2, { ...r2, ms: -5 })
  );
});

test('browser localStorage reload mid-session returns the exact same next item and preserves status derivation', async () => {
  const graph = makeMiniGraph();
  const items = makeMiniItems(graph);
  const fakeStorage = createFakeLocalStorage();
  const adapterBeforeReload = createLocalStorageAdapter(fakeStorage);

  const startMs = Date.UTC(2026, 11, 27, 9, 0, 0);
  let now = startMs;
  let record = createAdaptiveSessionRecord({
    track: '4AM',
    itemBankVersion: '4am-pilot-v1',
    now: startMs,
  });
  await adapterBeforeReload.save(record);

  // Answer 3 items mid-session (first fails -> triggers confirm -> fails -> backtracks)
  for (let i = 0; i < 3; i++) {
    const step = nextStep(graph, items, record.responses, now, { startedAtMs: startMs });
    assert.ok('item' in step);
    const wrongChoice = step.item.choices!.find((c) => c.id !== step.item.answer)!;
    now += 15_000;
    record = appendSessionResponse(
      record,
      {
        itemId: step.item.id,
        choiceId: i < 2 ? wrongChoice.id : step.item.answer,
        correct: i >= 2,
        confidence: i < 2 ? 'unsure' : 'sure',
        ms: 15_000,
        at: new Date(now).toISOString(),
      },
      now
    );
    await adapterBeforeReload.save(record);
  }

  // Compute expected next item BEFORE reload
  const expectedBeforeReload = nextStep(graph, items, record.responses, now + 1_000, {
    startedAtMs: startMs,
  });
  assert.ok('item' in expectedBeforeReload);

  // Simulate full browser reload: brand-new adapter instance reading serialized localStorage
  const adapterAfterReload = createLocalStorageAdapter(fakeStorage);
  const resumed = await resumeAdaptiveSession(
    adapterAfterReload,
    record.sessionId,
    graph,
    items,
    now + 1_000
  );
  assert.ok(resumed);
  assert.equal(resumed.record.itemBankVersion, '4am-pilot-v1');
  assert.equal(resumed.record.engineVersion, ADAPTIVE_ENGINE_VERSION);
  assert.equal(resumed.record.studentPseudoId, record.studentPseudoId);
  assert.equal(resumed.record.responses.length, 3);
  assert.ok('item' in resumed.next);
  assert.equal(
    resumed.next.item.id,
    expectedBeforeReload.item.id,
    'Reloading mid-session MUST return the exact same next item'
  );
  assert.deepEqual(resumed.statuses, deriveAllStatuses(graph, items, record.responses));
});

test('server file-backed append-only store survives full restart and returns the exact same next item', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qed-adaptive4am-store-'));
  const storeFile = path.join(tmpDir, 'sessions.json');
  try {
    const graph = makeMiniGraph();
    const items = makeMiniItems(graph);
    const startMs = Date.UTC(2026, 11, 27, 10, 0, 0);

    // Instance 1 (before server restart)
    const store1 = createAdaptive4amServerStore({ localStorePath: storeFile, disableRedis: true });
    const created = await store1.createSession({
      track: '4AM',
      itemBankVersion: '4am-pilot-v1',
      classId: 'CLS-4AM-A',
      now: startMs,
    });

    // Step 1: student answers 'dont_know' -> suspected -> confirm probe next
    const s1 = nextStep(graph, items, [], startMs, { startedAtMs: startMs });
    assert.ok('item' in s1);
    const after1 = await store1.appendResponse(
      created.sessionId,
      {
        itemId: s1.item.id,
        choiceId: 'dont_know',
        correct: false,
        ms: 12_000,
        at: new Date(startMs + 12_000).toISOString(),
      },
      startMs + 12_000
    );

    const expectedNext = nextStep(graph, items, after1.responses, startMs + 15_000, {
      startedAtMs: startMs,
    });
    assert.ok('item' in expectedNext);
    assert.equal(expectedNext.item.role, 'confirm');

    // Instance 2 (fresh instance reading from disk — simulates process restart)
    const store2 = createAdaptive4amServerStore({ localStorePath: storeFile, disableRedis: true });
    const reloaded = await store2.getSession(created.sessionId);
    assert.ok(reloaded);
    assert.equal(reloaded.studentPseudoId, created.studentPseudoId);
    assert.equal(reloaded.classId, 'CLS-4AM-A');
    assert.equal(reloaded.itemBankVersion, '4am-pilot-v1');
    assert.equal(reloaded.engineVersion, ADAPTIVE_ENGINE_VERSION);
    assert.equal(reloaded.responses.length, 1);

    const resumedNext = nextStep(graph, items, reloaded.responses, startMs + 15_000, {
      startedAtMs: Date.parse(reloaded.startedAt),
    });
    assert.ok('item' in resumedNext);
    assert.equal(resumedNext.item.id, expectedNext.item.id);

    // Verify class-scoped listing works without storing real names
    const classSessions = await store2.listSessions({ classId: 'CLS-4AM-A' });
    assert.equal(classSessions.length, 1);
    assert.equal(classSessions[0].sessionId, created.sessionId);
    assert.equal((classSessions[0] as unknown as Record<string, unknown>).studentName, undefined);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

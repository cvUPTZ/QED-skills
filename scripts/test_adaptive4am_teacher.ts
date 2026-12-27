import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import test from 'node:test';
import {
  ADAPTIVE_ENGINE_VERSION,
  DAY_MS,
  PILOT_BANK_4AM,
  PILOT_CSV_HEADERS,
  appendSessionResponse,
  buildClassTeacherOverview,
  buildPilotLogsCsv,
  computeRetentionFollowUps,
  createAdaptiveSessionRecord,
  deriveAllStatuses,
  escapeCsvCell,
  markOpenAnswerAppendOnly,
  nextStep,
  type AdaptiveSessionRecord,
  type Item,
} from '../src/lib/adaptive4am/index.ts';
import { createApiApp } from '../server/app.ts';

function getItem(skillId: string, role: Item['role']): Item {
  const found = PILOT_BANK_4AM.items.find((it) => it.skillId === skillId && it.role === role);
  assert.ok(found, `Expected ${role} item for ${skillId}`);
  return found;
}

function runCompleteDiagnosticWithGap(
  classId: string | undefined,
  gapSkillId: string,
  baseTime: number
): AdaptiveSessionRecord {
  let rec = createAdaptiveSessionRecord({
    track: '4AM',
    itemBankVersion: PILOT_BANK_4AM.version,
    engineVersion: ADAPTIVE_ENGINE_VERSION,
    classId,
    now: baseTime,
  });

  let now = baseTime;
  for (let i = 0; i < 25; i++) {
    const step = nextStep(PILOT_BANK_4AM.graph, PILOT_BANK_4AM.items, rec.responses, now, {
      startedAtMs: baseTime,
    });
    if ('done' in step) break;
    now += 15_000;
    const item = step.item;
    const isGap = item.skillId === gapSkillId;

    let choiceId: string;
    let correct: boolean;
    if (isGap) {
      if (item.format === 'qcm' && item.choices) {
        const wrong = item.choices.find((c) => c.id !== item.answer)!;
        choiceId = wrong.id;
      } else {
        choiceId = '99999';
      }
      correct = false;
    } else {
      choiceId = item.answer;
      correct = true;
    }

    rec = appendSessionResponse(
      rec,
      {
        itemId: item.id,
        choiceId,
        correct,
        confidence: 'sure',
        ms: 15_000,
        at: new Date(now).toISOString(),
      },
      now
    );
  }
  return rec;
}

test('class scoping: teacher overview returns ONLY sessions, common gaps, and pending open answers for the selected class', () => {
  const base = Date.parse('2026-12-27T08:00:00.000Z');
  const sA1 = runCompleteDiagnosticWithGap('4AM-A', '4AM-001', base);
  const sA2 = runCompleteDiagnosticWithGap('4AM-A', '4AM-001', base + 60_000);
  const sB1 = runCompleteDiagnosticWithGap('4AM-B', '4AM-003', base + 120_000);
  const sUnscoped = runCompleteDiagnosticWithGap(undefined, '4AM-006', base + 180_000);

  // Add a drop-off (incomplete) session in 4AM-A with 1 response
  let sA3DropOff = createAdaptiveSessionRecord({
    track: '4AM',
    itemBankVersion: PILOT_BANK_4AM.version,
    classId: '4AM-A',
    now: base + 240_000,
  });
  const firstStep = nextStep(PILOT_BANK_4AM.graph, PILOT_BANK_4AM.items, [], base + 240_000, {
    startedAtMs: base + 240_000,
  });
  assert.ok('item' in firstStep);
  sA3DropOff = appendSessionResponse(
    sA3DropOff,
    {
      itemId: firstStep.item.id,
      choiceId: 'dont_know',
      correct: false,
      ms: 12_000,
      at: new Date(base + 252_000).toISOString(),
    },
    base + 252_000
  );

  // Add open transfer submissions to sA1 (in 4AM-A) and sB1 (in 4AM-B)
  const transfer001 = getItem('4AM-001', 'transfer');
  const transfer003 = getItem('4AM-003', 'transfer');
  const sA1WithTransfer = appendSessionResponse(
    sA1,
    {
      itemId: transfer001.id,
      choiceId: 'PGCD(180, 126) = 18',
      correct: null,
      ms: 45_000,
      at: new Date(base + 500_000).toISOString(),
    },
    base + 500_000
  );
  const sB1WithTransfer = appendSessionResponse(
    sB1,
    {
      itemId: transfer003.id,
      choiceId: 'جواب من قسم آخر',
      correct: null,
      ms: 45_000,
      at: new Date(base + 500_000).toISOString(),
    },
    base + 500_000
  );

  const allSessions = [sA1WithTransfer, sA2, sA3DropOff, sB1WithTransfer, sUnscoped];
  const overviewA = buildClassTeacherOverview(allSessions, PILOT_BANK_4AM, '4AM-A', base + 600_000);

  assert.equal(overviewA.classId, '4AM-A');
  assert.equal(overviewA.totalSessions, 3);
  assert.equal(overviewA.completedSessions, 2);
  assert.equal(overviewA.completionRatePct, 67);
  assert.ok(overviewA.medianElapsedMs > 0);

  // Verify zero leakage from 4AM-B or unscoped sessions
  assert.ok(overviewA.sessions.every((s) => s.classId === '4AM-A'));
  assert.equal(overviewA.pendingOpenAnswers.length, 1);
  assert.equal(overviewA.pendingOpenAnswers[0].sessionId, sA1WithTransfer.sessionId);
  assert.equal(overviewA.pendingOpenAnswers[0].skillId, '4AM-001');

  // Most common gap in 4AM-A must be 4AM-001 with 2 confirmed students & observed misconceptions
  assert.equal(overviewA.commonGaps[0].skillId, '4AM-001');
  assert.equal(overviewA.commonGaps[0].confirmedCount, 2);
  assert.ok(overviewA.commonGaps[0].topMisconceptions.length >= 1);

  // Drop-off session must record exact drop-off point
  const dropOffSummary = overviewA.sessions.find((s) => s.sessionId === sA3DropOff.sessionId);
  assert.ok(dropOffSummary);
  assert.equal(dropOffSummary.completed, false);
  assert.equal(dropOffSummary.stopReason, 'in_progress');
  assert.equal(dropOffSummary.dropOffItemIndex, 2);
  assert.ok(dropOffSummary.dropOffSkillId);
});

test('teacher open-answer marking preserves append-only log, enforces class scope, and drives retention scheduling', () => {
  const base = Date.parse('2026-12-27T08:00:00.000Z');
  const transfer001 = getItem('4AM-001', 'transfer');
  const retention001 = getItem('4AM-001', 'retention');

  let rec = runCompleteDiagnosticWithGap('4AM-A', '4AM-001', base);
  rec = appendSessionResponse(
    rec,
    {
      itemId: transfer001.id,
      choiceId: '18 باقة متماثلة',
      correct: null,
      ms: 40_000,
      at: new Date(base + 400_000).toISOString(),
    },
    base + 400_000
  );

  const countBefore = rec.responses.length;

  // Cross-class marking MUST be rejected
  assert.throws(
    () =>
      markOpenAnswerAppendOnly(rec, PILOT_BANK_4AM, {
        itemId: transfer001.id,
        correct: true,
        expectedClassId: '4AM-B',
        now: base + 500_000,
      }),
    /Class scope mismatch/
  );

  // Mark as FALSE first on a branch: skill stays confirmed and follow-up returns to needs_transfer
  const markedFalse = markOpenAnswerAppendOnly(rec, PILOT_BANK_4AM, {
    itemId: transfer001.id,
    correct: false,
    expectedClassId: '4AM-A',
    now: base + 500_000,
  });
  assert.equal(markedFalse.responses.length, countBefore + 1);
  assert.equal(markedFalse.responses[countBefore - 1].correct, null); // prior entry unmutated
  const falseFollowUps = computeRetentionFollowUps(
    PILOT_BANK_4AM.graph,
    PILOT_BANK_4AM.items,
    markedFalse.responses,
    base + 600_000
  );
  const fuFalse = falseFollowUps.find((f) => f.skillId === '4AM-001');
  assert.equal(fuFalse?.status, 'confirmed');
  assert.equal(fuFalse?.action, 'needs_transfer');

  // Mark as TRUE: skill promotes to pending_retention & leaves pending queue
  const markedTrue = markOpenAnswerAppendOnly(rec, PILOT_BANK_4AM, {
    itemId: transfer001.id,
    correct: true,
    expectedClassId: '4AM-A',
    now: base + 500_000,
  });
  assert.equal(markedTrue.responses.length, countBefore + 1);
  assert.equal(markedTrue.responses[countBefore - 1].correct, null); // append-only preserved

  const statusesAfterTrue = deriveAllStatuses(
    PILOT_BANK_4AM.graph,
    PILOT_BANK_4AM.items,
    markedTrue.responses
  );
  assert.equal(statusesAfterTrue['4AM-001'], 'pending_retention');

  const overviewAfter = buildClassTeacherOverview([markedTrue], PILOT_BANK_4AM, '4AM-A');
  assert.equal(overviewAfter.pendingOpenAnswers.length, 0);

  // Duplicate mark MUST be rejected
  assert.throws(
    () =>
      markOpenAnswerAppendOnly(markedTrue, PILOT_BANK_4AM, {
        itemId: transfer001.id,
        correct: false,
        expectedClassId: '4AM-A',
      }),
    /already marked/
  );

  // Passed retention 6 days later -> mastered & reflected in retention stats
  const day6 = base + 500_000 + 6 * DAY_MS;
  const withRetentionPass = appendSessionResponse(
    markedTrue,
    {
      itemId: retention001.id,
      choiceId: retention001.answer,
      correct: true,
      ms: 25_000,
      at: new Date(day6).toISOString(),
    },
    day6
  );
  const overviewFinal = buildClassTeacherOverview([withRetentionPass], PILOT_BANK_4AM, '4AM-A', day6);
  assert.equal(overviewFinal.retentionCheckedTotal, 1);
  assert.equal(overviewFinal.retentionPassedTotal, 1);
  assert.equal(overviewFinal.retentionPassRatePct, 100);
});

test('pilot CSV export captures time, drop-off, choices, misconceptions, retention results, omits names, and neutralizes formula injection', () => {
  const base = Date.parse('2026-12-27T08:00:00.000Z');
  const transfer001 = getItem('4AM-001', 'transfer');
  const retention001 = getItem('4AM-001', 'retention');

  let sA = runCompleteDiagnosticWithGap('4AM-A', '4AM-001', base);
  // Student enters a formula-like string in open answer
  sA = appendSessionResponse(
    sA,
    {
      itemId: transfer001.id,
      choiceId: '=CMD|" /C calc"!A0',
      correct: null,
      ms: 30_000,
      at: new Date(base + 400_000).toISOString(),
    },
    base + 400_000
  );
  sA = markOpenAnswerAppendOnly(sA, PILOT_BANK_4AM, {
    itemId: transfer001.id,
    correct: true,
    expectedClassId: '4AM-A',
    now: base + 420_000,
  });
  sA = appendSessionResponse(
    sA,
    {
      itemId: retention001.id,
      choiceId: retention001.answer,
      correct: true,
      ms: 20_000,
      at: new Date(base + 6 * DAY_MS).toISOString(),
    },
    base + 6 * DAY_MS
  );

  const sB = runCompleteDiagnosticWithGap('4AM-B', '4AM-002', base + 1000);

  const csv = buildPilotLogsCsv([sA, sB], PILOT_BANK_4AM, '4AM-A', base + 6 * DAY_MS);
  const lines = csv.trim().split('\n');
  assert.equal(lines[0], PILOT_CSV_HEADERS.join(','));

  // Must NEVER include student names or email headers
  assert.ok(!/student_name|full_name|email/i.test(lines[0]));
  // Must NOT contain any 4AM-B session
  assert.ok(!csv.includes(sB.sessionId));
  assert.ok(csv.includes(sA.studentPseudoId));
  // Must contain retention outcome
  assert.ok(csv.includes(',passed'));
  // Must neutralize spreadsheet formula injection
  assert.ok(csv.includes("'=CMD|"));
  assert.equal(escapeCsvCell('=1+1'), "'=1+1");
  assert.equal(escapeCsvCell('+SUM(A1:A2)'), "'+SUM(A1:A2)");
  assert.equal(escapeCsvCell('-1+1'), "'-1+1");
  assert.equal(escapeCsvCell('-3'), '-3'); // plain negative number preserved
});

test('server teacher routes enforce adaptive4am flag, teacher auth, class scoping, marking, and CSV download', async () => {
  const storeFile = path.resolve(process.cwd(), 'server/data/adaptive4am_sessions.json');
  const hadStoreFile = fs.existsSync(storeFile);
  const originalStoreBytes = hadStoreFile ? fs.readFileSync(storeFile) : null;
  const prevPasscode = process.env.EDUCATOR_PASSCODE;
  const prevFlag = process.env.ADAPTIVE_4AM;

  process.env.EDUCATOR_PASSCODE = 'test-teacher-pass-2026';
  delete process.env.ADAPTIVE_4AM;

  const app = createApiApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    // 1. Flag OFF -> 404
    const flagOffRes = await fetch(`${baseUrl}/api/adaptive4am/teacher/overview?classId=4AM-T7`);
    assert.equal(flagOffRes.status, 404);

    // 2. Flag ON without auth -> 403
    const unauthOverview = await fetch(
      `${baseUrl}/api/adaptive4am/teacher/overview?adaptive4am=1&classId=4AM-T7`
    );
    assert.equal(unauthOverview.status, 403);

    const unauthCsv = await fetch(
      `${baseUrl}/api/adaptive4am/teacher/pilot-logs.csv?adaptive4am=1&classId=4AM-T7`
    );
    assert.equal(unauthCsv.status, 403);

    // 3. Sign in as verified educator
    const loginRes = await fetch(`${baseUrl}/api/educator/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode: 'test-teacher-pass-2026' }),
    });
    assert.equal(loginRes.status, 200);
    const { token } = (await loginRes.json()) as { token: string };
    assert.ok(token);

    // 4. Missing classId -> 400 (prevents unscoped dump)
    const missingClassRes = await fetch(`${baseUrl}/api/adaptive4am/teacher/overview?adaptive4am=1`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(missingClassRes.status, 400);

    // 5. Create a student session in 4AM-T7 with an unmarked transfer answer
    const createRes = await fetch(`${baseUrl}/api/adaptive4am/sessions?adaptive4am=1`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        itemBankVersion: PILOT_BANK_4AM.version,
        classId: '4AM-T7',
      }),
    });
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as AdaptiveSessionRecord;

    const transfer001 = getItem('4AM-001', 'transfer');
    const appendRes = await fetch(
      `${baseUrl}/api/adaptive4am/sessions/${created.sessionId}/responses?adaptive4am=1`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          itemId: transfer001.id,
          choiceId: 'PGCD = 18',
          correct: null,
          ms: 25_000,
          at: new Date().toISOString(),
        }),
      }
    );
    assert.equal(appendRes.status, 200);

    // 6. Cross-class mark attempt -> 403
    const crossClassMark = await fetch(`${baseUrl}/api/adaptive4am/teacher/mark?adaptive4am=1`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        classId: '4AM-OTHER',
        sessionId: created.sessionId,
        itemId: transfer001.id,
        correct: true,
      }),
    });
    assert.equal(crossClassMark.status, 403);

    // 7. Authorized same-class mark -> 200
    const validMark = await fetch(`${baseUrl}/api/adaptive4am/teacher/mark?adaptive4am=1`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        classId: '4AM-T7',
        sessionId: created.sessionId,
        itemId: transfer001.id,
        correct: true,
      }),
    });
    assert.equal(validMark.status, 200);

    // 8. Overview shows 0 pending open answers after mark
    const ovRes = await fetch(
      `${baseUrl}/api/adaptive4am/teacher/overview?adaptive4am=1&classId=4AM-T7`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    assert.equal(ovRes.status, 200);
    const ov = (await ovRes.json()) as { pendingOpenAnswers: unknown[]; totalSessions: number };
    assert.equal(ov.totalSessions, 1);
    assert.equal(ov.pendingOpenAnswers.length, 0);

    // 9. CSV download returns RFC-4180 CSV with pseudonymous ID & zero names
    const csvRes = await fetch(
      `${baseUrl}/api/adaptive4am/teacher/pilot-logs.csv?adaptive4am=1&classId=4AM-T7`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    assert.equal(csvRes.status, 200);
    assert.ok((csvRes.headers.get('content-type') || '').includes('text/csv'));
    assert.ok((csvRes.headers.get('content-disposition') || '').includes('qed-4am-pilot-4AM-T7.csv'));
    const csvText = await csvRes.text();
    assert.ok(csvText.includes(created.studentPseudoId));
    assert.ok(csvText.includes('PGCD = 18'));
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    if (prevPasscode === undefined) delete process.env.EDUCATOR_PASSCODE;
    else process.env.EDUCATOR_PASSCODE = prevPasscode;
    if (prevFlag === undefined) delete process.env.ADAPTIVE_4AM;
    else process.env.ADAPTIVE_4AM = prevFlag;

    // Restore clean local store state
    if (hadStoreFile && originalStoreBytes) {
      fs.writeFileSync(storeFile, originalStoreBytes);
    } else if (!hadStoreFile && fs.existsSync(storeFile)) {
      fs.unlinkSync(storeFile);
    }
  }
});

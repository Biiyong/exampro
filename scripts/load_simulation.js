#!/usr/bin/env node
// ==============================================================================
// CBT 46 — 150+ Concurrent Student Load, Concurrency Race & Recovery Simulation
// SMK NEGERI 46 JAKARTA (Zero Demo Accounts)
// ==============================================================================

import crypto from 'crypto';

const BASE_URL = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';
const STUDENT_COUNT = Number(process.env.LOAD_STUDENTS || 150);
const OFFICIAL_CLASSES = ['XII DKV 1', 'XII MP 1', 'XII RPL 1', 'XII BR 1', 'XII AKL 1'];

let passedChecks = 0;
let failedChecks = 0;

function assert(condition, label, details = '') {
  if (condition) {
    passedChecks++;
    console.log(`  \x1b[32m✔ PASS:\x1b[0m ${label}${details ? ` (${details})` : ''}`);
  } else {
    failedChecks++;
    console.error(`  \x1b[31m✖ FAIL:\x1b[0m ${label}${details ? ` (${details})` : ''}`);
  }
}

async function apiRequest(path, options = {}) {
  const t0 = performance.now();
  const res = await fetch(`${BASE_URL}${path}`, options);
  const latencyMs = performance.now() - t0;
  let data = null;
  const ct = res.headers.get('content-type') || '';
  if (ct.includes('application/json')) {
    try {
      data = await res.json();
    } catch {
      data = null;
    }
  }
  return { status: res.status, data, latencyMs, headers: res.headers };
}

async function runInBatches(items, concurrency, worker) {
  const results = new Array(items.length);
  let cursor = 0;

  async function next() {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await worker(items[idx], idx);
    }
  }

  const runners = Array.from({ length: Math.min(concurrency, items.length) }, () => next());
  await Promise.all(runners);
  return results;
}

function percentile(values, p) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return Number(sorted[idx].toFixed(1));
}

async function main() {
  console.log('\n====================================================================');
  console.log(`  CBT 46 — CONCURRENCY & LOAD SIMULATION (${STUDENT_COUNT} STUDENTS)`);
  console.log('====================================================================\n');

  let adminToken = '';
  let safetyBackupFilename = '';

  const adminUser = process.env.CBT_ADMIN_USER || `load_adm_${Date.now().toString().slice(-5)}`;
  const adminPass = process.env.CBT_ADMIN_PASS || `Load!${crypto.randomBytes(6).toString('hex')}`;

  try {
    console.log('\x1b[36m▶ STEP 1: Ensure Admin Account & Safety Backup\x1b[0m');
    const setupStatus = await apiRequest('/api/auth/setup-status');
    if (setupStatus.data?.needsInitialSetup) {
      await apiRequest('/api/auth/initial-setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: 'Administrator Load Test',
          username: adminUser,
          email: `${adminUser}@smkn46.sch.id`,
          password: adminPass,
          confirmPassword: adminPass,
        }),
      });
    }

    const adminLogin = await apiRequest('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: adminUser, password: adminPass }),
    });
    assert(adminLogin.status === 200 && adminLogin.data?.accessToken, 'Admin authenticated');
    adminToken = adminLogin.data?.accessToken;

    const teacherUser = `load_guru_${Date.now().toString().slice(-5)}`;
    const teacherPass = `Guru!${crypto.randomBytes(6).toString('hex')}`;
    await apiRequest('/api/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        username: teacherUser,
        email: `${teacherUser}@smkn46.sch.id`,
        fullName: 'Guru Simulasi Beban',
        role: 'teacher',
        status: 'active',
        password: teacherPass,
      }),
    });

    const teacherLogin = await apiRequest('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: teacherUser, password: teacherPass }),
    });
    assert(teacherLogin.status === 200 && teacherLogin.data?.accessToken, 'Teacher authenticated');
    const teacherToken = teacherLogin.data?.accessToken;

    const backupRes = await apiRequest('/api/admin/backups', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ label: 'pre_load_sim' }),
    });
    assert(backupRes.status === 201 && backupRes.data?.backup?.filename, 'Pre-simulation hot SQLite backup created');
    safetyBackupFilename = backupRes.data?.backup?.filename;

    console.log('\n\x1b[36m▶ STEP 2: Seed 150 Students & Active Multi-Class Schedule\x1b[0m');
    const runTag = Date.now().toString().slice(-5);
    const studentsPayload = Array.from({ length: STUDENT_COUNT }, (_, i) => {
      const className = OFFICIAL_CLASSES[i % OFFICIAL_CLASSES.length];
      const num = String(i + 1).padStart(3, '0');
      return {
        nis: `9${runTag}${num}`,
        username: `sim_${runTag}_${num}`,
        email: `sim.${runTag}.${num}@smkn46.sch.id`,
        fullName: `Peserta Simulasi ${num}`,
        className,
        password: `SimPass!${num}`,
      };
    });

    const createUserResults = await runInBatches(studentsPayload, 20, (s) =>
      apiRequest('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          username: s.username,
          email: s.email,
          fullName: s.fullName,
          role: 'student',
          status: 'active',
          schoolId: s.nis,
          className: s.className,
          password: s.password,
        }),
      })
    );
    const createdCount = createUserResults.filter((r) => r.status === 201).length;
    assert(createdCount === STUDENT_COUNT, `Created ${createdCount}/${STUDENT_COUNT} students`);

    const subjectsRes = await apiRequest('/api/subjects', { headers: { Authorization: `Bearer ${teacherToken}` } });
    const subjectId = subjectsRes.data?.subjects?.[0]?.id;

    const createdQuestions = [];
    for (let qIdx = 0; qIdx < 5; qIdx++) {
      const qRes = await apiRequest('/api/questions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${teacherToken}` },
        body: JSON.stringify({
          subjectId,
          gradeLevel: 'XII',
          major: 'Umum',
          topic: `Simulasi #${qIdx + 1}`,
          type: 'single_choice',
          questionText: `Pertanyaan simulasi ke-${qIdx + 1}`,
          options: [
            { id: `opt_${qIdx}_a`, label: 'A', text: 'Jawaban Benar' },
            { id: `opt_${qIdx}_b`, label: 'B', text: 'Pengecoh' },
          ],
          weight: 20,
          difficulty: 'medium',
          status: 'active',
          correctOptionIds: [`opt_${qIdx}_a`],
        }),
      });
      if (qRes.status === 201 && qRes.data?.question?.id) createdQuestions.push(qRes.data.question);
    }
    assert(createdQuestions.length === 5, `Created ${createdQuestions.length}/5 objective questions`);

    const examPassword = `LOAD${runTag}`;
    const examRes = await apiRequest('/api/exams', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${teacherToken}` },
      body: JSON.stringify({
        title: `Simulasi Ujian ${runTag}`,
        description: 'Uji beban 150 siswa',
        subjectId,
        targetGrade: 'XII',
        targetClasses: OFFICIAL_CLASSES,
        durationMinutes: 90,
        passingScore: 75,
        examPassword,
        questionIds: createdQuestions.map((q) => q.id),
        status: 'published',
      }),
    });
    const examId = examRes.data?.exam?.id;

    const schedRes = await apiRequest('/api/schedules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        examId,
        sessionName: `Sesi Load ${runTag}`,
        targetClasses: OFFICIAL_CLASSES,
        startTime: new Date(Date.now() - 120000).toISOString(),
        endTime: new Date(Date.now() + 90 * 60000).toISOString(),
        durationMinutes: 90,
        examPassword,
        status: 'active',
      }),
    });
    const scheduleId = schedRes.data?.schedule?.id;
    assert(Boolean(scheduleId), 'Admin created and opened active load-test schedule');

    console.log(`\n\x1b[36m▶ STEP 3: Concurrent Student Logins + Start Exam (${STUDENT_COUNT} Students)\x1b[0m`);
    const tBurst0 = performance.now();
    const sessions = await runInBatches(studentsPayload, 30, async (s) => {
      const loginRes = await apiRequest('/api/auth/student-exam-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nis: s.nis, examPassword }),
      });
      if (loginRes.status !== 200 || !loginRes.data?.accessToken) return null;
      const startRes = await apiRequest(`/api/schedules/${scheduleId}/start`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${loginRes.data.accessToken}`,
        },
        body: JSON.stringify({}),
      });
      return {
        token: loginRes.data.accessToken,
        latencyMs: loginRes.latencyMs + startRes.latencyMs,
        attempt: startRes.data?.attempt,
        questions: startRes.data?.questions || [],
      };
    });
    const validSessions = sessions.filter((s) => s && s.attempt?.id && s.questions.length === 5);
    const totalBurstMs = Math.round(performance.now() - tBurst0);
    assert(
      validSessions.length === STUDENT_COUNT,
      `All ${validSessions.length}/${STUDENT_COUNT} students logged in to Dashboard and started exam`,
      `wall=${totalBurstMs}ms, p95=${percentile(validSessions.map((s) => s.latencyMs), 95)}ms`
    );

    console.log('\n\x1b[36m▶ STEP 4: Concurrent Autosaves & Race-Free Submissions\x1b[0m');
    const autosaves = [];
    validSessions.forEach((sess, idx) => {
      const limit = idx === 0 ? sess.questions.length : 3;
      for (let i = 0; i < limit; i++) {
        const q = sess.questions[i];
        const opt = q.options.find((o) => o.id.endsWith('_a')) || q.options[0];
        autosaves.push({ token: sess.token, attemptId: sess.attempt.id, questionId: q.id, optionId: opt.id });
      }
    });

    const saveRes = await runInBatches(autosaves, 50, (job) =>
      apiRequest(`/api/attempts/${job.attemptId}/answer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${job.token}` },
        body: JSON.stringify({
          questionId: job.questionId,
          selectedOptionIds: [job.optionId],
          clientUpdatedAt: new Date(Date.now() + 5000).toISOString(),
        }),
      })
    );
    assert(saveRes.filter((r) => r.status === 200).length === autosaves.length, 'All concurrent autosaves persisted cleanly');

    const submitRes = await runInBatches(validSessions, 40, (sess) =>
      apiRequest(`/api/attempts/${sess.attempt.id}/submit`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${sess.token}` },
      })
    );
    assert(submitRes.filter((r) => r.status === 200).length === STUDENT_COUNT, 'All 150 concurrent submissions succeeded');
  } finally {
    if (adminToken && safetyBackupFilename) {
      await apiRequest('/api/admin/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ filename: safetyBackupFilename }),
      });
    }
  }

  console.log('\n====================================================================');
  console.log(`  LOAD SIMULATION RESULTS: ${passedChecks} PASSED, ${failedChecks} FAILED`);
  console.log('====================================================================\n');
  process.exit(failedChecks > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error('\n[FATAL SIMULATION ERROR]:', err);
  process.exit(1);
});

#!/usr/bin/env node
// ==============================================================================
// CBT 46 - Comprehensive Automated Test Suite (Zero Demo Accounts)
// SMK NEGERI 46 JAKARTA
// ==============================================================================

import crypto from 'crypto';

const BASE_URL = process.env.TEST_BASE_URL || 'http://localhost:3000';

let passedTests = 0;
let failedTests = 0;

function assert(condition, testName, details = '') {
  if (condition) {
    passedTests++;
    console.log(`  \x1b[32m✔ PASS:\x1b[0m ${testName}`);
  } else {
    failedTests++;
    console.error(`  \x1b[31m✖ FAIL:\x1b[0m ${testName} ${details ? '(' + details + ')' : ''}`);
  }
}

async function request(path, options = {}) {
  const url = `${BASE_URL}${path}`;
  const res = await fetch(url, options);
  let json = null;
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      json = await res.json();
    } catch {
      // ignore
    }
  }
  return { status: res.status, headers: res.headers, data: json, res };
}

async function runTestSuite() {
  console.log('\n============================================================');
  console.log('  CBT 46 — AUTOMATED TEST SUITE (SMK NEGERI 46 JAKARTA)');
  console.log('============================================================\n');

  const runId = Date.now().toString().slice(-6);
  const adminUsername = `adm_test_${runId}`;
  const adminPassword = `Adm!${crypto.randomBytes(6).toString('hex')}`;
  const teacherUsername = `guru_test_${runId}`;
  const teacherPassword = `Gru!${crypto.randomBytes(6).toString('hex')}`;
  const teacher2Username = `guru2_test_${runId}`;
  const studentNis = `88${runId}`;
  const studentPassword = `Stu!${crypto.randomBytes(6).toString('hex')}`;
  const inactiveStudentNis = `89${runId}`;
  const examPassword = `EXM${runId}`;

  let adminToken = '';
  let teacherToken = '';
  let teacher2Token = '';
  let studentToken = '';
  let studentId = '';

  // -------------------------------------------------------------
  // SUITE 1: Healthcheck & Demo Accounts
  // -------------------------------------------------------------
  console.log('\x1b[36m▶ TEST SUITE 1: Security Headers & Demo Accounts\x1b[0m');
  const health = await request('/api/health');
  assert(health.status === 200, 'GET /api/health returns HTTP 200');
  assert(health.headers.get('x-content-type-options') === 'nosniff', 'X-Content-Type-Options: nosniff present');
  assert(health.headers.get('x-frame-options') === 'SAMEORIGIN', 'X-Frame-Options: SAMEORIGIN present');
  assert(health.headers.get('cache-control')?.includes('no-store'), 'API Cache-Control disables exam caching');

  const setupStatusAfter = await request('/api/auth/setup-status');
  assert(
    setupStatusAfter.status === 200 && setupStatusAfter.data?.needsInitialSetup === false,
    'Seeded demo Admin present -> needsInitialSetup = false'
  );

  const setupReplay = await request('/api/auth/initial-setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'Hacker Admin',
      username: adminUsername,
      email: `${adminUsername}@smkn46.sch.id`,
      password: adminPassword,
      confirmPassword: adminPassword,
    }),
  });
  assert(setupReplay.status === 403, 'POST /api/auth/initial-setup is locked with HTTP 403 when Admin exists');

  // Verify Demo Student login lands cleanly on Student Dashboard
  const demoStudentLogin = await request('/api/auth/student-exam-login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nis: '54201', examPassword: 'UJIAN46' }),
  });
  assert(
    demoStudentLogin.status === 200 &&
      demoStudentLogin.data?.user?.schoolId === '54201' &&
      !demoStudentLogin.data?.examSessionInfo,
    'Demo student (54201 / UJIAN46) logs in cleanly to Student Dashboard'
  );

  // Verify Demo Teacher login
  const demoTeacherLogin = await request('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'guru.budi', password: 'Guru46!2026' }),
  });
  assert(
    demoTeacherLogin.status === 200 && demoTeacherLogin.data?.user?.role === 'teacher',
    'Demo teacher (guru.budi) logs in cleanly'
  );

  // -------------------------------------------------------------
  // SUITE 2: Multi-Role Authentication & User Provisioning by Admin
  // -------------------------------------------------------------
  console.log('\n\x1b[36m▶ TEST SUITE 2: Auth, Admin User Provisioning & RBAC\x1b[0m');

  const adminLogin = await request('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'admin', password: 'Admin46!2026' }),
  });
  assert(adminLogin.status === 200 && adminLogin.data?.user?.role === 'admin', 'Demo Admin logs in cleanly');
  adminToken = adminLogin.data?.accessToken;

  const badLogin = await request('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'admin', password: 'WrongPassword123' }),
  });
  assert(badLogin.status === 401, 'Invalid password returns HTTP 401');

  // Admin creates Teacher 1, Teacher 2, Active Student (XII RPL 1), Inactive Student
  const t1Res = await request('/api/users', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      username: teacherUsername,
      email: `${teacherUsername}@smkn46.sch.id`,
      fullName: 'Guru Uji Satu',
      role: 'teacher',
      status: 'active',
      password: teacherPassword,
    }),
  });
  assert(t1Res.status === 201, 'Admin provisions Teacher 1');

  const t2Res = await request('/api/users', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      username: teacher2Username,
      email: `${teacher2Username}@smkn46.sch.id`,
      fullName: 'Guru Uji Dua',
      role: 'teacher',
      status: 'active',
      password: teacherPassword,
    }),
  });
  assert(t2Res.status === 201, 'Admin provisions Teacher 2');

  const s1Res = await request('/api/users', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      username: `stu_${runId}`,
      email: `stu_${runId}@smkn46.sch.id`,
      fullName: 'Siswa Uji RPL',
      role: 'student',
      status: 'active',
      schoolId: studentNis,
      className: 'XII RPL 1',
      password: studentPassword,
    }),
  });
  assert(s1Res.status === 201, 'Admin provisions Active Student (XII RPL 1)');
  studentId = s1Res.data?.user?.id;

  const s2Res = await request('/api/users', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      username: `stu_inact_${runId}`,
      email: `stu_inact_${runId}@smkn46.sch.id`,
      fullName: 'Siswa Nonaktif',
      role: 'student',
      status: 'inactive',
      schoolId: inactiveStudentNis,
      className: 'XII RPL 1',
      password: studentPassword,
    }),
  });
  assert(s2Res.status === 201, 'Admin provisions Inactive Student');

  const t1Login = await request('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: teacherUsername, password: teacherPassword }),
  });
  teacherToken = t1Login.data?.accessToken;

  const t2Login = await request('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: teacher2Username, password: teacherPassword }),
  });
  teacher2Token = t2Login.data?.accessToken;

  // Student logs in via NIS + student password -> NEVER returns active exam/questions
  const s1Login = await request('/api/auth/student-exam-login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nis: studentNis, examPassword: studentPassword }),
  });
  assert(
    s1Login.status === 200 &&
      s1Login.data?.user?.role === 'student' &&
      s1Login.data?.sessionInfo === undefined,
    'Student login via NIS lands on Student Dashboard (zero auto-redirect or leaked questions)'
  );
  studentToken = s1Login.data?.accessToken;

  const meRes = await request('/api/auth/me', {
    headers: { Authorization: `Bearer ${studentToken}` },
  });
  assert(
    meRes.status === 200 && meRes.data?.examSessionInfo === undefined,
    'GET /api/auth/me returns clean student profile without auto-starting exam'
  );

  const inactiveAttempt = await request('/api/auth/student-exam-login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nis: inactiveStudentNis, examPassword: studentPassword }),
  });
  assert(inactiveAttempt.status === 403, 'Inactive student blocked from login (HTTP 403)');

  // Strict RBAC checks
  assert((await request('/api/users', { headers: { Authorization: `Bearer ${studentToken}` } })).status === 403, 'Student -> /api/users blocked (403)');
  assert((await request('/api/users', { headers: { Authorization: `Bearer ${teacherToken}` } })).status === 403, 'Teacher -> /api/users blocked (403)');
  assert((await request('/api/audit-logs', { headers: { Authorization: `Bearer ${studentToken}` } })).status === 403, 'Student -> /api/audit-logs blocked (403)');
  assert((await request('/api/classes', { headers: { Authorization: `Bearer ${studentToken}` } })).status === 403, 'Student -> /api/classes blocked (403)');

  // Verify official 5 majors
  const classesRes = await request('/api/classes', { headers: { Authorization: `Bearer ${adminToken}` } });
  const presentMajors = new Set((classesRes.data?.classes || []).map((c) => c.major));
  assert(
    ['DKV', 'MP', 'RPL', 'BR', 'AKL'].every((m) => presentMajors.has(m)),
    'Official 5 SMKN 46 majors present (DKV, MP, RPL, BR, AKL)'
  );

  // -------------------------------------------------------------
  // SUITE 3: 4 Auto-Graded Question Types & Essay Rejection
  // -------------------------------------------------------------
  console.log('\n\x1b[36m▶ TEST SUITE 3: 4 Auto-Graded Question Types & Teacher Isolation\x1b[0m');

  const subjectsRes = await request('/api/subjects', { headers: { Authorization: `Bearer ${teacherToken}` } });
  const subjectId = subjectsRes.data?.subjects?.[0]?.id;
  assert(Boolean(subjectId), 'Teacher reads school subjects');

  // Legacy essay rejection
  const essayReject = await request('/api/questions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${teacherToken}` },
    body: JSON.stringify({
      subjectId,
      gradeLevel: 'XII',
      major: 'RPL',
      topic: 'Test',
      type: 'essay',
      questionText: 'Uraikan konsep OOP?',
      weight: 25,
    }),
  });
  assert(essayReject.status === 400, 'Manual essay question type is rejected (HTTP 400)');

  // Create 4 auto-graded types as Teacher 1
  const qDefs = [
    {
      type: 'single_choice',
      questionText: 'Apa kepanjangan HTML?',
      options: [
        { id: 'opt_a', label: 'A', text: 'HyperText Markup Language' },
        { id: 'opt_b', label: 'B', text: 'High Text Machine Language' },
      ],
      correctOptionIds: ['opt_a'],
      weight: 25,
    },
    {
      type: 'multiple_choice',
      questionText: 'Pilih bahasa pemrograman web client-side.',
      options: [
        { id: 'opt_a', label: 'A', text: 'JavaScript' },
        { id: 'opt_b', label: 'B', text: 'TypeScript' },
        { id: 'opt_c', label: 'C', text: 'PostgreSQL' },
      ],
      correctOptionIds: ['opt_a', 'opt_b'],
      weight: 25,
    },
    {
      type: 'true_false',
      questionText: 'HTTP status 200 menandakan permintaan berhasil.',
      options: [
        { id: 'opt_true', label: 'A', text: 'Benar' },
        { id: 'opt_false', label: 'B', text: 'Salah' },
      ],
      correctOptionIds: ['opt_true'],
      weight: 25,
    },
    {
      type: 'short_answer',
      questionText: 'Port default HTTP adalah ...',
      options: [],
      acceptedAnswers: ['80'],
      weight: 25,
    },
  ];

  const createdQIds = [];
  for (const qd of qDefs) {
    const qRes = await request('/api/questions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${teacherToken}` },
      body: JSON.stringify({
        subjectId,
        gradeLevel: 'XII',
        major: 'RPL',
        topic: 'Web',
        difficulty: 'medium',
        status: 'active',
        ...qd,
      }),
    });
    if (qRes.status === 201 && qRes.data?.question?.id) {
      createdQIds.push(qRes.data.question.id);
    }
  }
  assert(createdQIds.length === 4, 'Created all 4 auto-graded question types (total 100 pts)');

  // Teacher 2 cannot access Teacher 1 answer key
  const crossTeacherKey = await request(`/api/questions/${createdQIds[0]}/answer-key`, {
    headers: { Authorization: `Bearer ${teacher2Token}` },
  });
  assert(crossTeacherKey.status === 403, 'Teacher 2 blocked from Teacher 1 answer key (403)');
  assert((await request(`/api/questions/${createdQIds[0]}/answer-key`, { headers: { Authorization: `Bearer ${studentToken}` } })).status === 403, 'Student blocked from answer key (403)');

  // -------------------------------------------------------------
  // SUITE 4: Exam Creation, Admin Schedule Gate ("Belum Dibuka" -> "Sedang Berlangsung")
  // -------------------------------------------------------------
  console.log('\n\x1b[36m▶ TEST SUITE 4: Exam Lifecycle, 5 Student Statuses & Exam Flow\x1b[0m');

  const examRes = await request('/api/exams', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${teacherToken}` },
    body: JSON.stringify({
      title: `Ujian Akhir RPL ${runId}`,
      description: 'Ujian otomatis 4 tipe',
      subjectId,
      targetGrade: 'XII',
      targetClasses: ['XII RPL 1'],
      durationMinutes: 60,
      passingScore: 75,
      shuffleQuestions: false,
      shuffleOptions: false,
      examPassword,
      questionIds: createdQIds,
      status: 'published',
    }),
  });
  assert(examRes.status === 201 && examRes.data?.exam?.id, 'Teacher creates published exam package');
  const examId = examRes.data?.exam?.id;

  // Teacher cannot create schedule (Admin-only)
  const nowMs = Date.now();
  const teacherCreateSched = await request('/api/schedules', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${teacherToken}` },
    body: JSON.stringify({
      examId,
      sessionName: 'Sesi Ilegal Guru',
      targetClasses: ['XII RPL 1'],
      startTime: new Date(nowMs - 60000).toISOString(),
      endTime: new Date(nowMs + 3600000).toISOString(),
      durationMinutes: 60,
    }),
  });
  assert(teacherCreateSched.status === 403, 'Teacher creating schedule is rejected (HTTP 403 Admin-only)');

  // Admin creates schedule within active time window -> defaults to 'scheduled' ("Belum Dibuka")
  const schedRes = await request('/api/schedules', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      examId,
      sessionName: `Sesi RPL ${runId}`,
      targetClasses: ['XII RPL 1'],
      startTime: new Date(nowMs - 60000).toISOString(),
      endTime: new Date(nowMs + 3600000).toISOString(),
      durationMinutes: 60,
      examPassword,
    }),
  });
  assert(
    schedRes.status === 201 && schedRes.data?.schedule?.status === 'scheduled',
    'Admin creates schedule inside current window defaulting to scheduled (Belum Dibuka)'
  );
  const scheduleId = schedRes.data?.schedule?.id;

  // Admin also creates a future schedule ("Akan Datang") and an ineligible schedule ("Tidak Tersedia")
  const futureSchedRes = await request('/api/schedules', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      examId,
      sessionName: `Sesi Mendatang ${runId}`,
      targetClasses: ['XII RPL 1'],
      startTime: new Date(nowMs + 3600000).toISOString(),
      endTime: new Date(nowMs + 7200000).toISOString(),
      durationMinutes: 60,
    }),
  });
  const futureSchedId = futureSchedRes.data?.schedule?.id;

  const dkvSchedRes = await request('/api/schedules', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      examId,
      sessionName: `Sesi Khusus DKV ${runId}`,
      targetClasses: ['XII DKV 1'],
      startTime: new Date(nowMs - 60000).toISOString(),
      endTime: new Date(nowMs + 3600000).toISOString(),
      durationMinutes: 60,
      status: 'active',
    }),
  });
  const dkvSchedId = dkvSchedRes.data?.schedule?.id;

  // Verify Student Dashboard schedule statuses before Admin opens main schedule
  const stuScheds1 = await request('/api/schedules', {
    headers: { Authorization: `Bearer ${studentToken}` },
  });
  const sMain1 = stuScheds1.data?.schedules?.find((s) => s.id === scheduleId);
  const sFuture1 = stuScheds1.data?.schedules?.find((s) => s.id === futureSchedId);
  const sDkv1 = stuScheds1.data?.schedules?.find((s) => s.id === dkvSchedId);

  assert(sMain1?.studentStatus === 'Belum Dibuka', 'Schedule within time window before Admin activation has status "Belum Dibuka"');
  assert(sFuture1?.studentStatus === 'Akan Datang', 'Future schedule has status "Akan Datang"');
  assert(sDkv1?.studentStatus === 'Tidak Tersedia', 'Schedule for XII DKV 1 shows "Tidak Tersedia" for XII RPL 1 student');

  // Verify starting "Belum Dibuka" is blocked
  const blockedStart = await request(`/api/schedules/${scheduleId}/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
    body: JSON.stringify({}),
  });
  assert(blockedStart.status === 400, 'Starting "Belum Dibuka" exam before Admin activation is blocked (HTTP 400)');

  // Admin explicitly opens schedule ("Buka Ujian" -> status: 'active')
  const openRes = await request(`/api/schedules/${scheduleId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ status: 'active' }),
  });
  assert(openRes.status === 200 && openRes.data?.schedule?.status === 'active', 'Admin opens exam schedule to active');

  const stuScheds2 = await request('/api/schedules', {
    headers: { Authorization: `Bearer ${studentToken}` },
  });
  const sMain2 = stuScheds2.data?.schedules?.find((s) => s.id === scheduleId);
  assert(sMain2?.studentStatus === 'Sedang Berlangsung', 'Activated schedule transitions to "Sedang Berlangsung" on Student Dashboard');

  // Student starts exam from confirmation step
  const startRes = await request(`/api/schedules/${scheduleId}/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
    body: JSON.stringify({}),
  });
  assert(
    startRes.status === 200 &&
      startRes.data?.attempt?.id &&
      Array.isArray(startRes.data?.questions) &&
      startRes.data.questions.length === 4,
    'Student starts exam cleanly and receives 4 questions'
  );
  const questions = startRes.data?.questions || [];
  const attemptId = startRes.data?.attempt?.id;
  const leakedKeys = questions.some((q) => q.correctOptionIds || q.acceptedAnswers || q.explanation);
  assert(!leakedKeys, 'Active exam questions NEVER expose answer keys or explanations to student');

  // Save all 4 answers (single_choice, multiple_choice, true_false, short_answer)
  for (const q of questions) {
    const body = { questionId: q.id, clientUpdatedAt: new Date(Date.now() + 5000).toISOString() };
    if (q.type === 'single_choice') body.selectedOptionIds = ['opt_a'];
    if (q.type === 'multiple_choice') body.selectedOptionIds = ['opt_a', 'opt_b'];
    if (q.type === 'true_false') body.selectedOptionIds = ['opt_true'];
    if (q.type === 'short_answer') body.essayAnswer = '80';

    const saveRes = await request(`/api/attempts/${attemptId}/answer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify(body),
    });
    assert(saveRes.status === 200 && saveRes.data?.success, `Autosaved ${q.type} answer`);
  }

  // Submit exam
  const submitRes = await request(`/api/attempts/${attemptId}/submit`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${studentToken}` },
  });
  assert(
    submitRes.status === 200 &&
      submitRes.data?.success &&
      submitRes.data?.percentage === 100 &&
      submitRes.data?.isPassed === true,
    'Student submit auto-grades all 4 question types accurately (100%)'
  );

  // Schedule now shows "Selesai" for student
  const stuScheds3 = await request('/api/schedules', {
    headers: { Authorization: `Bearer ${studentToken}` },
  });
  const sMain3 = stuScheds3.data?.schedules?.find((s) => s.id === scheduleId);
  assert(sMain3?.studentStatus === 'Selesai', 'Submitted schedule updates to "Selesai" on Student Dashboard');

  // Admin publishes result (Teacher blocked from publish)
  const adminResults = await request(`/api/exam-results?examId=${examId}`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  const resultRecord = adminResults.data?.results?.[0];
  assert(Boolean(resultRecord?.id), 'Exam result record exists');

  const teacherPublish = await request(`/api/exam-results/${resultRecord.id}/publish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${teacherToken}` },
    body: JSON.stringify({}),
  });
  assert(teacherPublish.status === 403, 'Teacher attempting publish result returns HTTP 403 (Admin only)');

  const adminPublish = await request(`/api/exam-results/${resultRecord.id}/publish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ notes: 'Terbit resmi' }),
  });
  assert(adminPublish.status === 200 && adminPublish.data?.result?.isPublished === true, 'Admin publishes exam result');

  // Student can now view published result
  const stuResults = await request('/api/exam-results', {
    headers: { Authorization: `Bearer ${studentToken}` },
  });
  assert(
    stuResults.status === 200 && stuResults.data?.results?.some((r) => r.id === resultRecord.id && r.finalScore === 100),
    'Student views published result (100) on Student Dashboard'
  );

  // Item analysis & Dashboard activityChart
  const itemAnalysisRes = await request(`/api/exams/${examId}/item-analysis`, {
    headers: { Authorization: `Bearer ${teacherToken}` },
  });
  assert(
    itemAnalysisRes.status === 200 &&
      Array.isArray(itemAnalysisRes.data?.questions) &&
      itemAnalysisRes.data.questions.length === 4,
    'Item analysis returns per-question accuracy for all 4 questions'
  );

  const statsRes = await request('/api/stats', {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert(
    statsRes.status === 200 && Array.isArray(statsRes.data?.stats?.activityChart) && statsRes.data.stats.activityChart.length === 7,
    'Dashboard stats includes real 7-day activityChart'
  );

  // -------------------------------------------------------------
  // SUITE 5: Snapshot Backup & Restore
  // -------------------------------------------------------------
  console.log('\n\x1b[36m▶ TEST SUITE 5: Snapshot Backup & Restore\x1b[0m');
  const backupRes = await request('/api/admin/backups', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ label: 'test_suite' }),
  });
  assert(backupRes.status === 201 && Boolean(backupRes.data?.backup?.filename), 'Admin creates snapshot backup');
  const backupFile = backupRes.data?.backup?.filename;

  if (backupFile) {
    const tempClassRes = await request('/api/classes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ name: 'XII TEMP TEST', gradeLevel: 'XII', major: 'AKL' }),
    });
    assert(tempClassRes.status === 201, 'Created temporary class prior to restore');

    const restoreRes = await request('/api/admin/restore', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ filename: backupFile }),
    });
    assert(restoreRes.status === 200 && restoreRes.data?.success, 'Admin restores snapshot backup');

    const postRestoreClasses = await request('/api/classes', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert(
      !(postRestoreClasses.data?.classes || []).some((c) => c.name === 'XII TEMP TEST'),
      'Temporary mutation rolled back after snapshot restore'
    );
  }

  console.log('\n============================================================');
  console.log(`  AUTOMATED TEST RESULTS: ${passedTests} PASSED, ${failedTests} FAILED`);
  console.log('============================================================\n');

  process.exit(failedTests > 0 ? 1 : 0);
}

runTestSuite().catch((err) => {
  console.error('\n[FATAL ERROR IN TEST SUITE]:', err);
  process.exit(1);
});

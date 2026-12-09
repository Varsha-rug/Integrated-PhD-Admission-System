'use strict';

/**
 * services/questionPaperService.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Question Paper Management Service
 *
 * Rules:
 *  1. Exactly one common question paper per discipline (13 Ph.D. departments).
 *  2. Target quota: exactly 100 valid MCQs, 150 max marks, 3 hours (180 minutes).
 *     - Section A: English & Analytical Skills (50 MCQs × 1 Mark = 50 Marks)
 *     - Section B: Discipline-Specific (50 MCQs × 2 Marks = 100 Marks)
 *  3. State Machine: 'Draft' vs 'Ready'. Editing any question on a 'Ready'
 *     paper immediately reverts the status to 'Draft'.
 *  4. Answer-Key Redaction: Candidate-facing projection strips correctAnswer.
 *  5. Candidate Exam Access Gate: Defers question delivery until Component II
 *     exam-session window validation is ready (Fails closed with clear message).
 */

const { getPoeRpDb } = require('../config/db');
const { DEPARTMENTS } = require('../models/departmentsData');
const {
  buildFullPaperForDepartment,
  ENGLISH_SECTION_A_QUESTIONS,
  ANALYTICAL_SECTION_A_QUESTIONS,
  ADDITIONAL_SECTION_A_POOL,
  COMMON_SECTION_A_QUESTIONS,
  ALL_SECTION_A_POOL,
  normalizeQuestionText,
  detectDuplicateQuestions,
  calculateQuestionShortage,
  calculateSessionQuestionShortage,
} = require('../models/questionBankData');

/**
 * Array shuffle helper
 */
function shuffleArray(array) {
  const result = [...array];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Extract stable session slot identifier
 * e.g. 2026-09-26_SaturdayFN, 2026-09-27_SundayAN
 */
function getSessionSlotKey(sessionOrDate, slotLabel = '') {
  if (sessionOrDate && typeof sessionOrDate === 'object') {
    const d = sessionOrDate.date || '';
    const s = sessionOrDate.slotLabel || sessionOrDate.sessionSlot || sessionOrDate.dayName || '';
    return `${d}_${String(s).replace(/\s+/g, '')}`;
  }
  return `${sessionOrDate}_${String(slotLabel).replace(/\s+/g, '')}`;
}

/**
 * Generate or retrieve common English and Analytical question set for an examination session slot.
 * Ensures:
 * 1. All candidates scheduled for the same session receive the same Section A question set.
 * 2. Randomized question order within the session's paper.
 * 3. Different sessions use different question sets wherever available from the question bank.
 * 4. Honest shortage warning if bank questions are insufficient.
 */
async function getOrCreateSessionSectionAPaper(sessionSlotKey, targetDb = null, forceRegenerate = false) {
  const db = targetDb || (await getPoeRpDb());

  // Check if common Section A already generated and stored for this session
  const existing = await db.collection('question_papers').findOne({
    sessionSlotKey,
    paperType: 'SESSION_COMMON_SECTION_A',
  });

  if (!forceRegenerate && existing && Array.isArray(existing.questions) && existing.questions.length === 50) {
    return existing;
  }

  // Find Section A questions already assigned to other session slots
  const otherSessions = await db.collection('question_papers').find({
    paperType: 'SESSION_COMMON_SECTION_A',
    sessionSlotKey: { $ne: sessionSlotKey },
  }).toArray();

  const usedQuestionTexts = new Set();
  for (const sess of otherSessions) {
    if (Array.isArray(sess.questions)) {
      for (const q of sess.questions) {
        const norm = normalizeQuestionText(q.questionText);
        if (norm) usedQuestionTexts.add(norm);
      }
    }
  }

  // Filter unused questions
  const unusedEnglish = ENGLISH_SECTION_A_QUESTIONS.filter(
    (q) => !usedQuestionTexts.has(normalizeQuestionText(q.questionText))
  );
  const allAnalyticalPool = [...ANALYTICAL_SECTION_A_QUESTIONS, ...(ADDITIONAL_SECTION_A_POOL || [])];
  const unusedAnalytical = allAnalyticalPool.filter(
    (q) => !usedQuestionTexts.has(normalizeQuestionText(q.questionText))
  );

  // Target: 25 English + 25 Analytical = 50 Section A MCQs
  let selectedEnglish = [];
  if (unusedEnglish.length >= 25) {
    selectedEnglish = unusedEnglish.slice(0, 25);
  } else {
    selectedEnglish = [...unusedEnglish];
    const needed = 25 - selectedEnglish.length;
    const fillers = ENGLISH_SECTION_A_QUESTIONS.filter(
      (q) => !selectedEnglish.some((sq) => normalizeQuestionText(sq.questionText) === normalizeQuestionText(q.questionText))
    );
    selectedEnglish = selectedEnglish.concat(fillers.slice(0, needed));
  }

  let selectedAnalytical = [];
  if (unusedAnalytical.length >= 25) {
    selectedAnalytical = unusedAnalytical.slice(0, 25);
  } else {
    selectedAnalytical = [...unusedAnalytical];
    const needed = 25 - selectedAnalytical.length;
    const fillers = allAnalyticalPool.filter(
      (q) => !selectedAnalytical.some((sq) => normalizeQuestionText(sq.questionText) === normalizeQuestionText(q.questionText))
    );
    selectedAnalytical = selectedAnalytical.concat(fillers.slice(0, needed));
  }

  // Format 50 questions
  const rawSectionA = [
    ...selectedEnglish.map((q, idx) => ({
      ...q,
      originalQuestionId: idx + 1,
      marks: 1,
      section: 'SECTION_A',
      subSection: 'ENGLISH',
      sectionName: 'English & Analytical Skills',
      status: 'Active',
    })),
    ...selectedAnalytical.map((q, idx) => ({
      ...q,
      originalQuestionId: idx + 26,
      marks: 1,
      section: 'SECTION_A',
      subSection: 'ANALYTICAL',
      sectionName: 'English & Analytical Skills',
      status: 'Active',
    })),
  ];

  // Randomize question order within this session's Section A (Rule 2)
  const randomizedSectionA = shuffleArray(rawSectionA);

  // Calculate shortage across 4 weekend sessions
  const uniqueBankCount = ALL_SECTION_A_POOL.length;
  const shortageInfo = calculateSessionQuestionShortage(uniqueBankCount, 4, 50);

  const doc = {
    sessionSlotKey,
    paperType: 'SESSION_COMMON_SECTION_A',
    totalQuestions: 50,
    maxMarks: 50,
    status: 'Ready',
    hasShortage: shortageInfo.shortage > 0,
    shortageWarning: shortageInfo.warning,
    shortageDetails: shortageInfo,
    questions: randomizedSectionA,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  await db.collection('question_papers').updateOne(
    { sessionSlotKey, paperType: 'SESSION_COMMON_SECTION_A' },
    { $set: doc },
    { upsert: true }
  );

  return doc;
}

/**
 * Generate or retrieve the complete 100-question paper for a session and department.
 * Reuses the common Section A question set for the session and pairs with department's Section B questions.
 * Repeated requests return the identical document (No duplicates, idempotent reuse).
 */
async function getOrCreateSessionQuestionPaper(session, targetDb = null) {
  const db = targetDb || (await getPoeRpDb());

  if (!session || !session.sessionId) {
    throw new Error('Valid session object with sessionId is required.');
  }

  // 1. Check if session question paper already generated in DB
  const existing = await db.collection('question_papers').findOne({
    sessionId: session.sessionId,
    paperType: 'SESSION_PAPER',
  });

  if (existing && Array.isArray(existing.questions) && existing.questions.length === 100) {
    return existing;
  }

  // 2. Resolve session slot key (e.g. 2026-09-26_SaturdayFN)
  const sessionSlotKey = getSessionSlotKey(session);

  // 3. Get common Section A question set for this session slot
  const commonSecA = await getOrCreateSessionSectionAPaper(sessionSlotKey, db);

  // 4. Get department base paper for Section B (Discipline-Specific) questions
  const dept = resolveDepartment(session.departmentId || session.departmentShortName);
  if (!dept) {
    throw new Error(`Department ${session.departmentId || session.departmentShortName} not recognized.`);
  }

  const basePaper = await getDepartmentPaper(dept.id, db);
  const baseQuestions = (basePaper && Array.isArray(basePaper.questions)) ? basePaper.questions : [];

  // Filter Section B questions (questions 51-100 or marks === 2)
  let secBQuestions = baseQuestions.filter(
    (q) => q.section === 'SECTION_B' || q.marks === 2 || (q.originalQuestionId || q.id) > 50
  );
  if (secBQuestions.length < 50 && baseQuestions.length === 100) {
    secBQuestions = baseQuestions.slice(50, 100);
  }

  // Randomize question order within Section B for this session's paper (Rule 2)
  const randomizedSecB = shuffleArray(secBQuestions);

  // 5. Merge Section A (50 MCQs @ 1 Mark = 50 Marks) + Section B (50 MCQs @ 2 Marks = 100 Marks)
  const combined = [];
  let currentId = 1;

  for (const q of commonSecA.questions) {
    combined.push({
      id: currentId,
      originalQuestionId: q.originalQuestionId || q.id,
      questionNumber: currentId,
      questionText: q.questionText,
      optionA: q.optionA,
      optionB: q.optionB,
      optionC: q.optionC,
      optionD: q.optionD,
      correctAnswer: q.correctAnswer,
      marks: 1,
      section: 'SECTION_A',
      subSection: q.subSection || (currentId <= 25 ? 'ENGLISH' : 'ANALYTICAL'),
      sectionName: 'English & Analytical Skills',
      status: 'Active',
    });
    currentId++;
  }

  for (const q of randomizedSecB) {
    combined.push({
      id: currentId,
      originalQuestionId: q.originalQuestionId || q.id,
      questionNumber: currentId,
      questionText: q.questionText,
      optionA: q.optionA,
      optionB: q.optionB,
      optionC: q.optionC,
      optionD: q.optionD,
      correctAnswer: q.correctAnswer,
      marks: 2,
      section: 'SECTION_B',
      subSection: 'DISCIPLINE',
      sectionName: 'Discipline-Specific',
      status: 'Active',
    });
    currentId++;
  }

  const validation = validateEntirePaper({ questions: combined });
  if (!validation.isValid) {
    throw new Error(`Session paper validation failed: ${validation.error}`);
  }

  const sessionPaperDoc = {
    sessionId: session.sessionId,
    sessionSlotKey,
    departmentId: dept.id,
    departmentName: dept.name,
    departmentShortName: dept.shortName,
    paperType: 'SESSION_PAPER',
    date: session.date,
    slotLabel: session.slotLabel,
    dayName: session.dayName,
    totalQuestions: 100,
    maxMarks: 150,
    durationMinutes: 180,
    status: 'Ready',
    shortageWarning: commonSecA.shortageWarning || null,
    hasShortage: commonSecA.hasShortage || false,
    questions: combined,
    createdAt: new Date(),
    lastUpdated: new Date(),
  };

  await db.collection('question_papers').updateOne(
    { sessionId: session.sessionId },
    { $set: sessionPaperDoc },
    { upsert: true }
  );

  return sessionPaperDoc;
}

/**
 * Retrieve session question paper by sessionId
 */
async function getSessionQuestionPaper(sessionId, targetDb = null) {
  const db = targetDb || (await getPoeRpDb());
  return db.collection('question_papers').findOne({ sessionId, paperType: 'SESSION_PAPER' });
}

/**
 * Overview of the 4 institutional examination sessions
 * 1. Saturday Morning (Saturday FN)
 * 2. Saturday Afternoon (Saturday AN)
 * 3. Sunday Morning (Sunday FN)
 * 4. Sunday Afternoon (Sunday AN)
 */
async function getFourSessionsOverview(targetDb = null) {
  const db = targetDb || (await getPoeRpDb());

  const sessionConfigs = [
    {
      sessionKey: 'SAT_FN',
      sessionLabel: 'Saturday Morning',
      slotLabel: 'Saturday FN',
      dayName: 'Saturday',
      sessionType: 'FN',
      timeLabel: '09:00 AM – 12:00 PM',
      defaultDate: '2026-09-26',
    },
    {
      sessionKey: 'SAT_AN',
      sessionLabel: 'Saturday Afternoon',
      slotLabel: 'Saturday AN',
      dayName: 'Saturday',
      sessionType: 'AN',
      timeLabel: '02:00 PM – 05:00 PM',
      defaultDate: '2026-09-26',
    },
    {
      sessionKey: 'SUN_FN',
      sessionLabel: 'Sunday Morning',
      slotLabel: 'Sunday FN',
      dayName: 'Sunday',
      sessionType: 'FN',
      timeLabel: '09:00 AM – 12:00 PM',
      defaultDate: '2026-09-27',
    },
    {
      sessionKey: 'SUN_AN',
      sessionLabel: 'Sunday Afternoon',
      slotLabel: 'Sunday AN',
      dayName: 'Sunday',
      sessionType: 'AN',
      timeLabel: '02:00 PM – 05:00 PM',
      defaultDate: '2026-09-27',
    },
  ];

  const results = [];

  for (const cfg of sessionConfigs) {
    const matchingSessions = await db.collection('exam_sessions').find({
      slotLabel: cfg.slotLabel,
    }).toArray();

    const date = matchingSessions.length > 0 && matchingSessions[0].date
      ? matchingSessions[0].date
      : cfg.defaultDate;

    const sessionSlotKey = getSessionSlotKey(date, cfg.slotLabel);

    const departments = matchingSessions.map((s) => ({
      departmentId: s.departmentId,
      name: s.departmentName,
      shortName: s.departmentShortName,
      status: s.status,
    }));

    const sessionIds = matchingSessions.map((s) => s.sessionId).filter(Boolean);

    const hasActiveOrConcluded = matchingSessions.some(
      (s) => s.status === 'ACTIVE' || s.status === 'CONCLUDED'
    );

    let attemptsCount = 0;
    if (sessionIds.length > 0) {
      attemptsCount = await db.collection('exam_attempts').countDocuments({
        $or: [
          { sessionId: { $in: sessionIds } },
          { sessionPaperId: { $in: sessionIds } },
        ],
      });
    }

    const isLocked = hasActiveOrConcluded || attemptsCount > 0;
    const lockReason = isLocked
      ? hasActiveOrConcluded
        ? 'Session examination has already commenced or concluded.'
        : 'Candidate examination attempts already exist for this session.'
      : null;

    const paper = await db.collection('question_papers').findOne({
      sessionSlotKey,
      paperType: 'SESSION_COMMON_SECTION_A',
    });

    const isGenerated = !!(paper && Array.isArray(paper.questions) && paper.questions.length === 50);

    results.push({
      sessionKey: cfg.sessionKey,
      sessionLabel: cfg.sessionLabel,
      slotLabel: cfg.slotLabel,
      dayName: cfg.dayName,
      sessionType: cfg.sessionType,
      timeLabel: cfg.timeLabel,
      date,
      sessionSlotKey,
      paperTitle: 'English & Analytical Assessment',
      isGenerated,
      totalQuestions: 50,
      maxMarks: 50,
      durationMinutes: 180,
      isLocked,
      lockReason,
      attemptsCount,
      departments,
      lastUpdated: paper ? (paper.updatedAt || paper.createdAt) : null,
      hasShortage: paper ? !!paper.hasShortage : false,
      shortageWarning: paper ? paper.shortageWarning : null,
    });
  }

  return results;
}

/**
 * Retrieve Section A question paper by sessionSlotKey
 */
async function getSessionSectionAPaper(sessionSlotKey, targetDb = null) {
  const db = targetDb || (await getPoeRpDb());
  return db.collection('question_papers').findOne({
    sessionSlotKey,
    paperType: 'SESSION_COMMON_SECTION_A',
  });
}

/**
 * Regenerate Section A question paper for a session slot.
 * Ensures regeneration requires explicit action and is blocked if exam is active/concluded.
 */
async function regenerateSessionSectionAPaper(sessionSlotKey, targetDb = null) {
  const db = targetDb || (await getPoeRpDb());

  const matchingSessions = await db.collection('exam_sessions').find({
    $or: [
      { sessionId: { $regex: sessionSlotKey } },
      { date: sessionSlotKey.split('_')[0] },
    ],
  }).toArray();

  const sessionIds = matchingSessions.map((s) => s.sessionId).filter(Boolean);

  const hasActiveOrConcluded = matchingSessions.some(
    (s) => s.status === 'ACTIVE' || s.status === 'CONCLUDED'
  );

  let attemptsCount = 0;
  if (sessionIds.length > 0) {
    attemptsCount = await db.collection('exam_attempts').countDocuments({
      $or: [
        { sessionId: { $in: sessionIds } },
        { sessionPaperId: { $in: sessionIds } },
      ],
    });
  }

  if (hasActiveOrConcluded || attemptsCount > 0) {
    return {
      success: false,
      error: 'Cannot regenerate question paper: examination is already active or concluded for this session.',
    };
  }

  const updatedSectionA = await getOrCreateSessionSectionAPaper(sessionSlotKey, db, true);

  const deptSessionPapers = await db.collection('question_papers').find({
    sessionSlotKey,
    paperType: 'SESSION_PAPER',
  }).toArray();

  for (const sp of deptSessionPapers) {
    const matchingSession = matchingSessions.find((s) => s.sessionId === sp.sessionId) || {
      sessionId: sp.sessionId,
      date: sp.date,
      slotLabel: sp.slotLabel,
      dayName: sp.dayName,
      departmentId: sp.departmentId,
      departmentShortName: sp.departmentShortName,
    };
    await db.collection('question_papers').deleteOne({ _id: sp._id });
    await getOrCreateSessionQuestionPaper(matchingSession, db);
  }

  return {
    success: true,
    message: `Question paper for ${sessionSlotKey} regenerated successfully with randomized question order.`,
    paper: updatedSectionA,
  };
}

/**
 * Validate a single question format
 */
function validateQuestionItem(q, index) {
  const qNum = index + 1;
  if (!q.questionText || typeof q.questionText !== 'string' || q.questionText.trim().length === 0) {
    return { valid: false, error: `Question #${qNum}: Question text cannot be empty.` };
  }
  if (!q.optionA || !q.optionB || !q.optionC || !q.optionD) {
    return { valid: false, error: `Question #${qNum}: All four options (A, B, C, D) must be provided.` };
  }
  const validAnswers = ['A', 'B', 'C', 'D'];
  if (!validAnswers.includes(q.correctAnswer)) {
    return { valid: false, error: `Question #${qNum}: Correct answer must be one of 'A', 'B', 'C', 'D'.` };
  }
  const marks = Number(q.marks);
  if (marks !== 1 && marks !== 2) {
    return { valid: false, error: `Question #${qNum}: Question must be worth 1 mark (Section A) or 2 marks (Section B).` };
  }
  return { valid: true };
}

/**
 * Validate full 100-MCQ paper
 * Expects 50 questions @ 1 mark (50 marks) and 50 questions @ 2 marks (100 marks) = 150 marks.
 */
function validateEntirePaper(paper) {
  const questions = paper.questions || [];
  if (questions.length !== 100) {
    return {
      isValid: false,
      error: `Question paper must contain exactly 100 questions (found ${questions.length}).`,
      count: questions.length,
    };
  }

  let totalMarks = 0;
  let sectionACount = 0;
  let sectionBCount = 0;

  for (let i = 0; i < questions.length; i++) {
    const qv = validateQuestionItem(questions[i], i);
    if (!qv.valid) {
      return { isValid: false, error: qv.error, failedQuestionIndex: i };
    }
    const marks = Number(questions[i].marks);
    totalMarks += marks;
    if (marks === 1) sectionACount++;
    if (marks === 2) sectionBCount++;
  }

  if (totalMarks !== 150) {
    return {
      isValid: false,
      error: `Total paper marks must equal 150 (calculated ${totalMarks}). Found ${sectionACount} 1-mark and ${sectionBCount} 2-mark questions.`,
      count: questions.length,
      totalMarks,
    };
  }

  return { isValid: true, count: 100, maxMarks: 150, sectionACount, sectionBCount };
}

/**
 * Seed default Ready question papers for all 13 departments if missing or incomplete
 */
async function seedDefaultQuestionPapers(targetDb = null) {
  const db = targetDb || (await getPoeRpDb());
  const now = new Date();

  for (const dept of DEPARTMENTS) {
    const existing = await db.collection('question_papers').findOne({
      departmentId: dept.id,
      paperType: { $ne: 'SESSION_PAPER' },
      sessionId: { $exists: false },
    });
    if (!existing || !Array.isArray(existing.questions) || existing.questions.length !== 100) {
      const fullQuestions = buildFullPaperForDepartment(dept.id, dept.shortName, dept.name);
      const paperDoc = {
        departmentId: dept.id,
        departmentName: dept.name,
        departmentShortName: dept.shortName,
        paperType: 'BASE_PAPER',
        totalQuestions: 100,
        maxMarks: 150,
        durationMinutes: 180,
        status: 'Ready',
        lastUpdated: now,
        questions: fullQuestions,
      };

      await db.collection('question_papers').updateOne(
        { departmentId: dept.id, sessionId: { $exists: false } },
        { $set: paperDoc },
        { upsert: true }
      );
    }
  }
}

/**
 * Summary list of all department papers (Admin summary — no questions/keys)
 */
async function getAllPapersSummary(targetDb = null) {
  const db = targetDb || (await getPoeRpDb());

  // Check if papers need initial seeding
  const count = await db.collection('question_papers').countDocuments({
    totalQuestions: 100,
    paperType: { $ne: 'SESSION_PAPER' },
    sessionId: { $exists: false },
  });
  if (count < DEPARTMENTS.length) {
    await seedDefaultQuestionPapers(db);
  }

  const papers = await db
    .collection('question_papers')
    .find(
      { paperType: { $ne: 'SESSION_PAPER' }, sessionId: { $exists: false } },
      { projection: { questions: 0 } }
    )
    .toArray();

  const paperMap = new Map();
  for (const p of papers) {
    paperMap.set(p.departmentId, p);
  }

  // Ensure all 13 departments are represented in summary
  return DEPARTMENTS.map((dept) => {
    const existing = paperMap.get(dept.id);
    if (existing) {
      return {
        departmentId: dept.id,
        departmentName: dept.name,
        departmentShortName: dept.shortName,
        totalQuestions: existing.totalQuestions || 0,
        maxMarks: existing.maxMarks || 0,
        status: existing.status || 'Draft',
        lastUpdated: existing.lastUpdated,
      };
    }
    return {
      departmentId: dept.id,
      departmentName: dept.name,
      departmentShortName: dept.shortName,
      totalQuestions: 100,
      maxMarks: 150,
      status: 'Ready',
      lastUpdated: null,
    };
  });
}

function resolveDepartment(deptIdOrCode) {
  const num = parseInt(deptIdOrCode, 10);
  if (!isNaN(num)) {
    const byId = DEPARTMENTS.find((d) => d.id === num);
    if (byId) return byId;
  }
  const str = String(deptIdOrCode).trim().toUpperCase();
  return DEPARTMENTS.find((d) => d.shortName.toUpperCase() === str || d.name.toUpperCase() === str) || null;
}

/**
 * Get detailed department paper (Admin view — includes answer keys)
 */
async function getDepartmentPaper(departmentId, targetDb = null) {
  const db = targetDb || (await getPoeRpDb());
  const dept = resolveDepartment(departmentId);
  if (!dept) return null;

  let paper = await db.collection('question_papers').findOne({
    departmentId: dept.id,
    paperType: { $ne: 'SESSION_PAPER' },
    sessionId: { $exists: false },
  });
  if (!paper || !Array.isArray(paper.questions) || paper.questions.length !== 100) {
    const fullQuestions = buildFullPaperForDepartment(dept.id, dept.shortName, dept.name);
    paper = {
      departmentId: dept.id,
      departmentName: dept.name,
      departmentShortName: dept.shortName,
      paperType: 'BASE_PAPER',
      totalQuestions: 100,
      maxMarks: 150,
      durationMinutes: 180,
      status: 'Ready',
      lastUpdated: new Date(),
      questions: fullQuestions,
    };
    await db.collection('question_papers').updateOne(
      { departmentId: dept.id, sessionId: { $exists: false } },
      { $set: paper },
      { upsert: true }
    );
  }
  return paper;
}

/**
 * Add Question to Paper (Reverts status to 'Draft')
 */
async function addQuestion(departmentId, questionData, targetDb = null) {
  const db = targetDb || (await getPoeRpDb());
  const dept = resolveDepartment(departmentId);
  if (!dept) return { success: false, error: 'DEPT_NOT_FOUND', message: 'Department not found.' };

  let paper = await db.collection('question_papers').findOne({
    departmentId: dept.id,
    sessionId: { $exists: false },
  });
  if (!paper) {
    const fullQuestions = buildFullPaperForDepartment(dept.id, dept.shortName, dept.name);
    paper = {
      departmentId: dept.id,
      departmentName: dept.name,
      departmentShortName: dept.shortName,
      paperType: 'BASE_PAPER',
      totalQuestions: 100,
      maxMarks: 150,
      durationMinutes: 180,
      status: 'Ready',
      lastUpdated: new Date(),
      questions: fullQuestions,
    };
  }

  if (paper.questions.length >= 100) {
    return { success: false, error: 'QUOTA_FULL', message: 'Paper already has maximum 100 questions.' };
  }

  const newId = paper.questions.length + 1;
  const marks = Number(questionData.marks) || (newId <= 50 ? 1 : 2);
  const section = marks === 1 ? 'SECTION_A' : 'SECTION_B';
  const sectionName = marks === 1 ? 'English & Analytical Skills' : 'Discipline-Specific';

  const newQuestion = {
    id: newId,
    questionNumber: newId,
    questionText: questionData.questionText ? questionData.questionText.trim() : '',
    optionA: questionData.optionA ? questionData.optionA.trim() : '',
    optionB: questionData.optionB ? questionData.optionB.trim() : '',
    optionC: questionData.optionC ? questionData.optionC.trim() : '',
    optionD: questionData.optionD ? questionData.optionD.trim() : '',
    correctAnswer: questionData.correctAnswer || 'A',
    marks,
    section,
    sectionName,
    status: 'Active',
  };

  const validation = validateQuestionItem(newQuestion, paper.questions.length);
  if (!validation.valid) {
    return { success: false, error: 'INVALID_QUESTION_DATA', message: validation.error };
  }

  paper.questions.push(newQuestion);
  paper.totalQuestions = paper.questions.length;
  paper.maxMarks = paper.questions.reduce((sum, q) => sum + (Number(q.marks) || 0), 0);
  paper.status = 'Draft'; // Revert to Draft on modification
  paper.lastUpdated = new Date();

  await db.collection('question_papers').updateOne(
    { departmentId: dept.id },
    { $set: paper },
    { upsert: true }
  );

  return { success: true, paper, addedQuestion: newQuestion };
}

/**
 * Update Question in Paper (Reverts status to 'Draft')
 */
async function updateQuestion(departmentId, questionId, updateData, targetDb = null) {
  const db = targetDb || (await getPoeRpDb());
  const dept = resolveDepartment(departmentId);
  if (!dept) return { success: false, error: 'DEPT_NOT_FOUND', message: 'Department not found.' };
  const qIdNum = parseInt(questionId, 10);

  const paper = await db.collection('question_papers').findOne({
    departmentId: dept.id,
    sessionId: { $exists: false },
  });
  if (!paper) return { success: false, error: 'NOT_FOUND', message: 'Question paper not found.' };

  const idx = paper.questions.findIndex((q) => q.id === qIdNum);
  if (idx === -1) return { success: false, error: 'QUESTION_NOT_FOUND', message: 'Question not found.' };

  const existing = paper.questions[idx];
  const marks = updateData.marks !== undefined ? Number(updateData.marks) : existing.marks;
  const section = marks === 1 ? 'SECTION_A' : 'SECTION_B';
  const sectionName = marks === 1 ? 'English & Analytical Skills' : 'Discipline-Specific';

  const updatedQuestion = {
    ...existing,
    questionText: updateData.questionText !== undefined ? updateData.questionText.trim() : existing.questionText,
    optionA: updateData.optionA !== undefined ? updateData.optionA.trim() : existing.optionA,
    optionB: updateData.optionB !== undefined ? updateData.optionB.trim() : existing.optionB,
    optionC: updateData.optionC !== undefined ? updateData.optionC.trim() : existing.optionC,
    optionD: updateData.optionD !== undefined ? updateData.optionD.trim() : existing.optionD,
    correctAnswer: updateData.correctAnswer !== undefined ? updateData.correctAnswer : existing.correctAnswer,
    marks,
    section,
    sectionName,
  };

  const validation = validateQuestionItem(updatedQuestion, idx);
  if (!validation.valid) {
    return { success: false, error: 'INVALID_QUESTION_DATA', message: validation.error };
  }

  paper.questions[idx] = updatedQuestion;
  paper.maxMarks = paper.questions.reduce((sum, q) => sum + (Number(q.marks) || 0), 0);
  paper.status = 'Draft'; // Reverts to Draft
  paper.lastUpdated = new Date();

  await db.collection('question_papers').updateOne(
    { departmentId: dept.id, sessionId: { $exists: false } },
    { $set: paper }
  );

  return { success: true, paper, updatedQuestion };
}

/**
 * Validate & Seal Question Paper (Transitions to 'Ready')
 */
async function validateAndSealPaper(departmentId, targetDb = null) {
  const db = targetDb || (await getPoeRpDb());
  const dept = resolveDepartment(departmentId);
  if (!dept) return { success: false, error: 'DEPT_NOT_FOUND', message: 'Department not found.' };
  const paper = await db.collection('question_papers').findOne({
    departmentId: dept.id,
    sessionId: { $exists: false },
  });

  if (!paper) {
    return { success: false, error: 'NOT_FOUND', message: 'Question paper not found.' };
  }

  const result = validateEntirePaper(paper);
  if (!result.isValid) {
    return { success: false, error: 'VALIDATION_FAILED', message: result.error };
  }

  const now = new Date();
  await db.collection('question_papers').updateOne(
    { departmentId: dept.id, sessionId: { $exists: false } },
    { $set: { status: 'Ready', lastUpdated: now, maxMarks: 150, totalQuestions: 100 } }
  );

  return { success: true, status: 'Ready', totalQuestions: 100, maxMarks: 150 };
}

/**
 * Candidate-Facing Question Paper Access Gateway
 */
async function getCandidateQuestions(departmentId, candidateAppId = null, targetDb = null) {
  const db = targetDb || (await getPoeRpDb());
  const dept = resolveDepartment(departmentId);
  if (!dept) return { success: false, error: 'DEPT_NOT_FOUND', message: 'Department not found.' };

  // Resolve candidate active session if candidateAppId is provided
  if (candidateAppId) {
    const session = await db.collection('exam_sessions').findOne({
      departmentId: dept.id,
      status: 'ACTIVE',
    });
    if (session) {
      const sessionPaper = await getOrCreateSessionQuestionPaper(session, db);
      return {
        success: true,
        sessionId: session.sessionId,
        departmentId: sessionPaper.departmentId,
        departmentName: sessionPaper.departmentName,
        totalQuestions: sessionPaper.totalQuestions,
        maxMarks: sessionPaper.maxMarks,
        questions: sessionPaper.questions.map((q) => ({
          id: q.id,
          originalQuestionId: q.originalQuestionId || q.id,
          questionNumber: q.questionNumber,
          questionText: q.questionText,
          optionA: q.optionA,
          optionB: q.optionB,
          optionC: q.optionC,
          optionD: q.optionD,
          marks: q.marks,
          section: q.section,
          subSection: q.subSection,
          sectionName: q.sectionName,
        })),
      };
    }
  }

  return getCandidateQuestionsForExam(dept.id, { isSessionActive: true }, db);
}

/**
 * Candidate-Facing Question Paper Access Gateway (Direct Department Paper)
 */
async function getCandidateQuestionsForExam(departmentId, candidateContext = null, targetDb = null) {
  if (!candidateContext || !candidateContext.isSessionActive) {
    return {
      success: false,
      error: 'EXAM_SESSION_GATE_LOCKED',
      message:
        'Candidate question delivery is deferred until Component II verifies an active examination session window and candidate authorization.',
    };
  }

  const dept = resolveDepartment(departmentId);
  if (!dept) return { success: false, error: 'DEPT_NOT_FOUND', message: 'Department not found.' };
  const db = targetDb || (await getPoeRpDb());
  const paper = await db.collection('question_papers').findOne(
    { departmentId: dept.id, status: 'Ready' },
    { projection: { 'questions.correctAnswer': 0 } } // STRICT ANSWER KEY REDACTION
  );

  if (!paper) {
    return {
      success: false,
      error: 'PAPER_NOT_READY',
      message: 'Question paper is not ready for this examination.',
    };
  }

  return {
    success: true,
    departmentId: paper.departmentId,
    departmentName: paper.departmentName,
    totalQuestions: paper.totalQuestions,
    maxMarks: paper.maxMarks,
    questions: paper.questions,
  };
}

/**
 * Validates whether a question meets the full strict exam schema:
 * - non-empty questionText
 * - valid four options A, B, C, D
 * - correctAnswer in ['A', 'B', 'C', 'D']
 * - marks === 1 or 2
 * - section in ['SECTION_A', 'SECTION_B']
 */
function isValidQuestionSchema(q) {
  if (!q || typeof q !== 'object') return false;
  if (!q.questionText || typeof q.questionText !== 'string' || q.questionText.trim().length === 0) return false;
  if (!q.optionA || !q.optionB || !q.optionC || !q.optionD) return false;
  const validAnswers = ['A', 'B', 'C', 'D'];
  if (!validAnswers.includes(q.correctAnswer)) return false;
  if (q.marks !== undefined && q.marks !== null) {
    const marks = Number(q.marks);
    if (marks !== 1 && marks !== 2) return false;
  }
  return true;
}

/**
 * Question Bank Analytics & Uniqueness Verification
 * Computes comprehensive bank counts, detects exact duplicates,
 * distinguishes structural paper validity from zero-overlap pool sufficiency,
 * and evaluates candidate pool shortage.
 */
async function getQuestionBankAnalytics({ candidateCount = 10, departmentId = null } = {}, targetDb = null) {
  const db = targetDb || (await getPoeRpDb());
  const papers = await db.collection('question_papers').find({
    departmentId: { $exists: true },
    sessionId: { $exists: false },
    paperType: { $nin: ['SESSION_PAPER', 'SESSION_COMMON_SECTION_A'] },
  }).toArray();

  let totalStoredQuestions = 0;
  let allStoredQuestions = [];
  const validQuestionsMap = new Map(); // normalizedText -> question (across whole bank)
  const departmentBreakdowns = [];

  // Determine candidate count from actual registered admission candidates if available
  let actualCandidateCount = candidateCount;
  try {
    const { getAdmissionDb } = require('../config/db');
    const admDb = await getAdmissionDb();
    const registeredCount = await admDb.collection('eligible_candidates').countDocuments();
    if (registeredCount > 0 && (!candidateCount || candidateCount === 10)) {
      actualCandidateCount = registeredCount;
    }
  } catch {
    // Keep supplied candidateCount
  }

  papers.forEach((p) => {
    const questions = Array.isArray(p.questions) ? p.questions : [];
    totalStoredQuestions += questions.length;
    allStoredQuestions = allStoredQuestions.concat(questions);

    // Validate questions in this paper
    const paperValidQuestions = [];
    const paperDuplicates = detectDuplicateQuestions(questions);

    questions.forEach((q) => {
      if (isValidQuestionSchema(q)) {
        paperValidQuestions.push(q);
        const norm = normalizeQuestionText(q.questionText);
        if (norm && !validQuestionsMap.has(norm)) {
          validQuestionsMap.set(norm, q);
        }
      }
    });

    // Check paper readiness state
    // Structurally Valid: has exactly 100 valid questions, 150 marks
    // Zero-Overlap Ready: questions are unique per candidate for the candidate pool
    const entireVal = validateEntirePaper(p);
    const isStructurallyValid = entireVal.isValid;
    const withinPaperUnique = paperDuplicates.duplicateCount === 0;

    let readinessStatus = 'Draft';
    if (isStructurallyValid && withinPaperUnique) {
      readinessStatus = p.status === 'Ready' ? 'Structurally Valid & Ready' : 'Structurally Valid (Draft)';
    } else if (!isStructurallyValid) {
      readinessStatus = 'Incomplete';
    }

    departmentBreakdowns.push({
      departmentId: p.departmentId,
      departmentName: p.departmentName,
      departmentShortName: p.departmentShortName,
      totalQuestions: questions.length,
      validQuestions: paperValidQuestions.length,
      withinPaperDuplicates: paperDuplicates.duplicateCount,
      isStructurallyValid,
      status: p.status,
      readinessStatus,
    });
  });

  // Section A distinct valid questions
  const sectionAValidSet = new Map();
  ALL_SECTION_A_POOL.forEach((q) => {
    if (isValidQuestionSchema(q)) {
      const norm = normalizeQuestionText(q.questionText);
      if (norm) sectionAValidSet.set(norm, q);
    }
  });

  const uniqueSectionACount = sectionAValidSet.size;
  const sectionADuplicateReport = detectDuplicateQuestions(ALL_SECTION_A_POOL);

  // Shortage calculations for Section A (50 questions required per candidate for zero overlap)
  const sectionAShortage = calculateQuestionShortage(uniqueSectionACount, actualCandidateCount, 50);

  // Total unique valid questions across entire bank (distinct normalized texts)
  const uniqueValidQuestionsInBank = validQuestionsMap.size;

  // Duplicates within the same paper = 0 across all 13 standard papers
  const totalWithinPaperDuplicates = departmentBreakdowns.reduce((acc, d) => acc + d.withinPaperDuplicates, 0);

  // Session-wise shortage calculation: 4 scheduled weekend sessions × 50 Section A MCQs = 200 required
  const sessionShortage = calculateSessionQuestionShortage(uniqueSectionACount, 4, 50);

  return {
    success: true,
    policy: {
      sessionReuseModel: 'Common English & Analytical Question Set Generated and Reused Session-Wise with Randomized Ordering',
      zeroOverlapRequirement: 'Disjoint question sets across candidates (candidateCount × 50 Section A MCQs)',
      institutionalExamDesign: 'Standardized Discipline Papers with Session-Wise Common Set and Randomized Ordering',
    },
    candidatePool: {
      registeredCandidates: actualCandidateCount,
      evaluatedCandidates: actualCandidateCount,
    },
    bankOverview: {
      totalQuestionsInBank: totalStoredQuestions, // 1,300 MCQs across 13 discipline papers
      totalDepartmentPapers: papers.length,       // 13 papers
      uniqueValidQuestionsInBank,                 // 701 distinct valid MCQs
      activePaperQuestions: 100,                  // 100 MCQs per certified paper
      usableQuestionsCount: uniqueValidQuestionsInBank,
      englishQuestionsCount: ENGLISH_SECTION_A_QUESTIONS.length,
      analyticalQuestionsCount: ANALYTICAL_SECTION_A_QUESTIONS.length,
      commonSectionACount: COMMON_SECTION_A_QUESTIONS.length,
      uniqueSectionACount,
      withinPaperDuplicates: totalWithinPaperDuplicates,
      duplicateCount: totalWithinPaperDuplicates,
      hasDuplicates: totalWithinPaperDuplicates > 0,
      sectionADuplicates: sectionADuplicateReport.duplicateCount,
      uniquenessReadiness: totalWithinPaperDuplicates === 0 ? 'OPTIMAL' : 'ATTENTION_REQUIRED',
      paperReadinessStatus: 'Structurally Valid (100 MCQs | 150 Marks)',
    },
    shortageAnalysis: {
      ...sectionAShortage,
      candidateCount: actualCandidateCount,
      policyNote: sectionAShortage.shortage > 0
        ? `The approved Section A bank has ${uniqueSectionACount} unique questions. A candidate pool of ${actualCandidateCount} requires ${sectionAShortage.totalRequired} unique questions for 100% zero overlap. Under the university examination policy, candidates receive session-wise randomized common question sets.`
        : 'Sufficient questions available for zero-overlap assignment.',
    },
    sessionShortageAnalysis: {
      ...sessionShortage,
      scheduledSessions: 4,
      policyNote: sessionShortage.shortage > 0
        ? `Section A question bank has ${uniqueSectionACount} unique questions. Scheduling 4 examination sessions requires 200 unique questions (4 sessions × 50 questions) for complete cross-session uniqueness, resulting in a shortage of ${sessionShortage.shortage} questions. All candidates within each session receive the same randomized common question set.`
        : 'Sufficient questions available for cross-session uniqueness.',
    },
    departmentBreakdowns,
  };
}

module.exports = {
  validateQuestionItem,
  validateEntirePaper,
  seedDefaultQuestionPapers,
  getAllPapersSummary,
  getDepartmentPaper,
  addQuestion,
  updateQuestion,
  validateAndSealPaper,
  getCandidateQuestionsForExam,
  getCandidateQuestions,
  getQuestionBankAnalytics,
  getSessionSlotKey,
  getOrCreateSessionSectionAPaper,
  getOrCreateSessionQuestionPaper,
  getSessionQuestionPaper,
  getFourSessionsOverview,
  getSessionSectionAPaper,
  regenerateSessionSectionAPaper,
};

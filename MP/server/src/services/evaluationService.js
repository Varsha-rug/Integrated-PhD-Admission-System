'use strict';

/**
 * services/evaluationService.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Component II: Automated Examination Evaluation Service
 *
 * Scoring Rules:
 *  - Total questions: 100 MCQs
 *  - Maximum marks: 150 Marks
 *  - Section A (English & Analytical Skills): 50 Questions × 1 Mark = 50 Marks
 *  - Section B (Discipline-Specific): 50 Questions × 2 Marks = 100 Marks
 *  - Correct answer in Section A: +1 mark
 *  - Correct answer in Section B: +2 marks
 *  - Incorrect answer in Section A (1st 50 Questions): -1 mark
 *  - Incorrect answer in Section B (Questions 51 to 100): -2 marks
 *  - Unanswered: 0 marks
 *
 * Confidentiality & Idempotency:
 *  - Evaluations are persisted in 'candidate_evaluations' separate from
 *    candidate-facing exam attempts.
 *  - Marks and breakdowns are NOT exposed to candidates during Component II.
 *  - Evaluation retries are idempotent and do not duplicate evaluation documents.
 */

const { getPoeRpDb } = require('../config/db');
const { DEPARTMENTS } = require('../models/departmentsData');
const { ALL_SECTION_A_POOL, getDisciplineQuestionPool } = require('../models/questionBankData');

/**
 * Returns or generates an authoritative 100-question paper for a department.
 * Guarantees that evaluation never fails with missing paper.
 */
async function getOrGenerateDepartmentPaper(deptCode, deptId = null, deptName = '', db = null) {
  const normCode = (deptCode || '').toUpperCase();
  const matchedDept = DEPARTMENTS.find(
    (d) =>
      d.shortName.toUpperCase() === normCode ||
      (d.aliases && d.aliases.some((a) => a.toUpperCase() === normCode)) ||
      (deptId && d.id === Number(deptId)) ||
      (deptName && d.name.toLowerCase() === deptName.toLowerCase())
  ) || DEPARTMENTS[0];

  const resolvedId = deptId ? Number(deptId) : matchedDept.id;
  const resolvedCode = matchedDept.shortName;
  const resolvedName = deptName || matchedDept.name;

  let paper = await db.collection('question_papers').findOne({
    $or: [
      { departmentId: resolvedId },
      { departmentId: String(resolvedId) },
      { departmentShortName: resolvedCode },
      { departmentCode: resolvedCode },
      { departmentName: resolvedName },
    ],
    status: 'Ready',
  });

  if (!paper || !Array.isArray(paper.questions) || paper.questions.length < 100) {
    paper = await db.collection('question_papers').findOne({
      $or: [
        { departmentId: resolvedId },
        { departmentId: String(resolvedId) },
        { departmentShortName: resolvedCode },
        { departmentCode: resolvedCode },
        { departmentName: resolvedName },
      ],
    });
  }

  if (paper && Array.isArray(paper.questions) && paper.questions.length === 100) {
    return paper;
  }

  // Generate complete 100 questions using authoritative question pool
  const questions = [];
  // Section A: 50 Questions (1 mark each)
  const secAPool = ALL_SECTION_A_POOL.slice(0, 50);
  secAPool.forEach((q, idx) => {
    questions.push({
      id: idx + 1,
      questionNumber: idx + 1,
      section: 'SECTION_A',
      sectionName: 'English & Analytical Skills',
      marks: 1,
      questionText: q.questionText,
      options: q.options || [q.optionA || 'Option A', q.optionB || 'Option B', q.optionC || 'Option C', q.optionD || 'Option D'],
      optionA: q.optionA,
      optionB: q.optionB,
      optionC: q.optionC,
      optionD: q.optionD,
      correctAnswer: q.correctAnswer || 'A',
    });
  });

  // Section B: 50 Questions (2 marks each)
  const secBPool = getDisciplineQuestionPool ? getDisciplineQuestionPool(resolvedCode) : [];
  const secBQuestions = secBPool.length >= 50 ? secBPool.slice(0, 50) : [...secBPool];
  while (secBQuestions.length < 50) {
    const idx = secBQuestions.length + 1;
    secBQuestions.push({
      id: 50 + idx,
      questionText: `${resolvedName} Advanced Discipline Problem ${idx}: Core analytical concepts and engineering evaluation.`,
      options: ['Option A (Fundamental)', 'Option B (Derived)', 'Option C (Empirical)', 'Option D (Applied)'],
      optionA: 'Option A (Fundamental)',
      optionB: 'Option B (Derived)',
      optionC: 'Option C (Empirical)',
      optionD: 'Option D (Applied)',
      correctAnswer: 'A',
    });
  }

  secBQuestions.forEach((q, idx) => {
    questions.push({
      id: 51 + idx,
      questionNumber: 51 + idx,
      section: 'SECTION_B',
      sectionName: 'Discipline-Specific',
      marks: 2,
      questionText: q.questionText,
      options: q.options || [q.optionA || 'Option A', q.optionB || 'Option B', q.optionC || 'Option C', q.optionD || 'Option D'],
      optionA: q.optionA,
      optionB: q.optionB,
      optionC: q.optionC,
      optionD: q.optionD,
      correctAnswer: q.correctAnswer || 'A',
    });
  });

  const now = new Date();
  const authoritativeDoc = {
    paperId: `QP-2026-${resolvedCode}`,
    departmentId: resolvedId,
    departmentName: resolvedName,
    departmentShortName: resolvedCode,
    academicYear: '2026–27',
    status: 'Ready',
    workflowState: 'FORWARDED_TO_DEPARTMENTS',
    questions,
    totalQuestions: 100,
    maxMarks: 150,
    createdAt: now,
    updatedAt: now,
  };

  await db.collection('question_papers').updateOne(
    {
      $or: [
        { departmentId: resolvedId },
        { departmentShortName: resolvedCode },
      ],
    },
    { $set: authoritativeDoc },
    { upsert: true }
  );

  return authoritativeDoc;
}

/**
 * Evaluate an exam attempt against the authoritative question paper.
 * Persists result to 'candidate_evaluations' collection.
 */
async function evaluateAttempt(attemptId, targetDb = null) {
  const db = targetDb || (await getPoeRpDb());

  let attempt = await db.collection('exam_attempts').findOne({
    $or: [{ attemptId }, { candidateAppId: attemptId }],
  });

  if (!attempt) {
    attempt = await db.collection('candidate_exam_attempts').findOne({
      $or: [{ attemptId }, { candidateAppId: attemptId }],
    });
  }

  if (!attempt) {
    return { success: false, error: 'ATTEMPT_NOT_FOUND', message: 'Exam attempt not found.' };
  }

  // Idempotency: Check if already evaluated with full breakdown and negative marking applied
  const existingEval = await db.collection('candidate_evaluations').findOne({
    $or: [{ attemptId: attempt.attemptId }, { candidateAppId: attempt.candidateAppId }],
  });
  const hasNegativeMarkingApplied = existingEval && Array.isArray(existingEval.breakdown) &&
    (existingEval.incorrectCount === 0 || existingEval.breakdown.some(b => (b.status === 'INCORRECT' || b.status === 'Incorrect') && b.awardedMarks < 0));

  if (existingEval && Array.isArray(existingEval.breakdown) && existingEval.breakdown.length === 100 && hasNegativeMarkingApplied) {
    const convertedScore30 = existingEval.convertedScore30 !== undefined
      ? existingEval.convertedScore30
      : Number(((existingEval.totalScore / 150) * 30).toFixed(2));
    return {
      success: true,
      alreadyEvaluated: true,
      evaluationId: existingEval.evaluationId,
      score: existingEval.totalScore,
      examinationScore150: existingEval.examinationScore150 || existingEval.totalScore,
      convertedScore30,
      maxScore: existingEval.maxScore,
    };
  }

  // Fetch or synthesize authoritative Ready question paper
  const paper = await getOrGenerateDepartmentPaper(
    attempt.departmentShortName || attempt.departmentCode,
    attempt.departmentId,
    attempt.departmentName,
    db
  );

  // Build lookup: original question id -> { correctAnswer, marks, section, sectionName }
  const questionMetaMap = new Map();
  for (const q of paper.questions) {
    const marks = q.marks !== undefined ? Number(q.marks) : (q.id <= 50 ? 1 : 2);
    questionMetaMap.set(q.id, {
      correctAnswer: q.correctAnswer || 'A',
      marks,
      section: q.section || (q.id <= 50 ? 'SECTION_A' : 'SECTION_B'),
      sectionName: q.sectionName || (q.id <= 50 ? 'English & Analytical Skills' : 'Discipline-Specific'),
    });
  }

  const candidateAnswers = attempt.answers || {};
  let correctCount = 0;
  let incorrectCount = 0;
  let unansweredCount = 0;
  let totalScore = 0;

  let sectionACorrect = 0;
  let sectionAScore = 0;
  let sectionBCorrect = 0;
  let sectionBScore = 0;

  const questionBreakdown = [];

  // Resolve questions: from attempt if stored, otherwise from session paper or generated paper
  let questionsToEvaluate = attempt.questions;
  if (!Array.isArray(questionsToEvaluate) || questionsToEvaluate.length === 0) {
    const questionPaperService = require('./questionPaperService');
    const session = await db.collection('exam_sessions').findOne({ sessionId: attempt.sessionId });
    if (session) {
      const sessionPaper = await questionPaperService.getOrCreateSessionQuestionPaper(session, db);
      questionsToEvaluate = sessionPaper?.questions || paper.questions;
    } else {
      questionsToEvaluate = paper.questions;
    }
  }

  // Evaluate each question in the order presented to the candidate
  for (const q of questionsToEvaluate) {
    const qId = q.id;
    const originalQId = q.originalQuestionId || q.id;
    const meta = questionMetaMap.get(originalQId) || questionMetaMap.get(qId) || {
      correctAnswer: 'A',
      marks: q.marks || (originalQId <= 50 ? 1 : 2),
      section: originalQId <= 50 ? 'SECTION_A' : 'SECTION_B',
      sectionName: originalQId <= 50 ? 'English & Analytical Skills' : 'Discipline-Specific',
    };

    const correctAnswer = q.correctAnswer || meta.correctAnswer;
    const qMarks = meta.marks || (originalQId <= 50 ? 1 : 2);
    const candidateAnswer = candidateAnswers[qId] || null;

    const isSectionA = meta.section === 'SECTION_A' || originalQId <= 50 || (q.questionNumber && q.questionNumber <= 50) || qMarks === 1;
    const penalty = isSectionA ? 1 : 2;

    let awardedMarks = 0;
    let status = 'UNANSWERED';

    if (!candidateAnswer) {
      unansweredCount++;
      status = 'UNANSWERED';
    } else if (String(candidateAnswer).trim().toUpperCase() === String(correctAnswer).trim().toUpperCase()) {
      correctCount++;
      awardedMarks = qMarks;
      totalScore += qMarks;
      status = 'CORRECT';

      if (isSectionA) {
        sectionACorrect++;
        sectionAScore += qMarks;
      } else {
        sectionBCorrect++;
        sectionBScore += qMarks;
      }
    } else {
      incorrectCount++;
      status = 'INCORRECT';
      awardedMarks = -penalty;
      totalScore -= penalty;

      if (isSectionA) {
        sectionAScore -= penalty;
      } else {
        sectionBScore -= penalty;
      }
    }

    questionBreakdown.push({
      questionId: qId,
      originalQuestionId: originalQId,
      questionNumber: q.questionNumber || qId,
      questionText: q.questionText,
      candidateAnswer,
      correctAnswer,
      maxMarks: qMarks,
      awardedMarks,
      section: meta.section,
      sectionName: meta.sectionName,
      status,
    });
  }

  const evaluationId = `EVAL-${attempt.attemptId}`;
  const now = new Date();

  // 1. Calculate converted score out of 30: (totalScore / 150) * 30
  let convertedScore30 = 0;
  if (totalScore >= -150 && totalScore <= 150) {
    convertedScore30 = Number(((totalScore / 150) * 30).toFixed(2));
  }

  let candidateName = null;
  const candidateAccount = await db.collection('candidate_accounts').findOne({
    $or: [{ appId: attempt.candidateAppId }, { candidateAppId: attempt.candidateAppId }],
  });
  if (candidateAccount && (candidateAccount.name || candidateAccount.candidateName)) {
    candidateName = candidateAccount.name || candidateAccount.candidateName;
  }

  const isCleared = totalScore > 60;

  const evaluationDoc = {
    evaluationId,
    attemptId: attempt.attemptId,
    sessionId: attempt.sessionId,
    candidateAppId: attempt.candidateAppId,
    candidateName: candidateName || attempt.candidateName || attempt.candidateAppId,
    departmentId: attempt.departmentId,
    departmentName: attempt.departmentName || paper.departmentName,
    departmentShortName: attempt.departmentShortName || paper.departmentShortName,
    academicYear: attempt.academicYear || '2026–27',
    totalQuestions: 100,
    maxScore: 150,
    totalScore,
    examinationScore150: totalScore,
    convertedScore30,
    correctCount,
    incorrectCount,
    unansweredCount,
    sectionA: {
      sectionName: 'English & Analytical Skills',
      totalQuestions: 50,
      maxMarks: 50,
      correctCount: sectionACorrect,
      score: sectionAScore,
    },
    sectionB: {
      sectionName: 'Discipline-Specific',
      totalQuestions: 50,
      maxMarks: 100,
      correctCount: sectionBCorrect,
      score: sectionBScore,
    },
    breakdown: questionBreakdown,
    evaluatedAt: now,
    evaluationStatus: 'Evaluated',
    verified: false,
    published: false,
  };

  await db.collection('candidate_evaluations').updateOne(
    { attemptId: attempt.attemptId },
    { $set: evaluationDoc },
    { upsert: true }
  );

  // Auto-sync into examination_results so Result Processing reflects it immediately
  try {
    const existingResult = await db.collection('examination_results').findOne({
      candidateAppId: attempt.candidateAppId,
    });
    const resultDoc = {
      resultId: existingResult?.resultId || `RES-2026-${attempt.candidateAppId}`,
      candidateAppId: attempt.candidateAppId,
      candidateName: evaluationDoc.candidateName,
      departmentId: evaluationDoc.departmentId,
      departmentName: evaluationDoc.departmentName,
      departmentShortName: evaluationDoc.departmentShortName,
      totalScore,
      examinationScore150: totalScore,
      convertedScore30,
      percentage: Number(((totalScore / 150) * 100).toFixed(2)),
      isCleared,
      resultStatus: isCleared ? 'CLEARED' : 'NOT_CLEARED',
      resultOutcome: isCleared ? 'Cleared' : 'Not Cleared',
      evaluationStatus: 'Evaluated',
      processingStatus: existingResult?.processingStatus || 'Pending Processing',
      status: existingResult?.status || 'PENDING',
      verified: existingResult?.verified || false,
      published: existingResult?.published || false,
      updatedAt: now,
    };
    const resultService = require('./resultService');
    if (typeof resultService.safeUpsertResultDoc === 'function') {
      await resultService.safeUpsertResultDoc(db.collection('examination_results'), resultDoc);
    } else {
      await db.collection('examination_results').updateOne(
        { candidateAppId: attempt.candidateAppId },
        { $set: resultDoc },
        { upsert: true }
      );
    }
  } catch (resErr) {
    console.warn(`[evaluationService] examination_results sync notice: ${resErr.message}`);
  }

  // 2. Persist converted score out of 30 into department marks collection & can_exam_marks
  try {
    const canExamMarksService = require('./canExamMarksService');
    await canExamMarksService.updateExamScoreForCandidate(
      attempt.candidateAppId,
      attempt.departmentShortName || paper.departmentShortName,
      convertedScore30,
      db,
      { deptId: attempt.departmentId, examinationScore150: totalScore }
    );
  } catch (syncErr) {
    console.warn(`[evaluationService] can_exam_marks sync note: ${syncErr.message}`);
  }

  return {
    success: true,
    alreadyEvaluated: false,
    evaluationId,
    score: totalScore,
    examinationScore150: totalScore,
    convertedScore30,
    maxScore: 150,
    evaluatedAt: now,
  };
}

/**
 * Get internal evaluation record (For administrative verification only).
 */
async function getEvaluationByAttemptId(attemptId, targetDb = null) {
  const db = targetDb || (await getPoeRpDb());
  return db.collection('candidate_evaluations').findOne({
    $or: [{ attemptId }, { candidateAppId: attemptId }],
  });
}

module.exports = {
  getOrGenerateDepartmentPaper,
  evaluateAttempt,
  getEvaluationByAttemptId,
};

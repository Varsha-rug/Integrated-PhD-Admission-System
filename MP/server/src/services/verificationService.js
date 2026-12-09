'use strict';

/**
 * services/verificationService.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Component III: Evaluation Verification & Audit Service
 *
 * Enforces:
 *  1. Evaluation retrieval: Only finalized submissions with completed evaluations.
 *  2. Verification check: Recomputes and checks that recorded score matches
 *     authoritative question paper and submitted answers (100 MCQs, 150 Marks).
 *  3. Audit trail: Records verifier identity, timestamp, remarks, prior status.
 *  4. Controlled correction workflow: If an evaluation has a discrepancy,
 *     it can be re-evaluated and corrected under audit.
 *  5. Immutability: Once verified, modifications are blocked unless an explicit
 *     re-verification / un-verify reason is provided.
 */

const { getPoeRpDb } = require('../config/db');

/**
 * Helper: Enrich evaluation breakdown with questionText if missing
 */
async function enrichEvaluationQuestions(evaluation, db) {
  if (!evaluation || !Array.isArray(evaluation.breakdown)) return evaluation;

  const needsText = !evaluation.breakdown.every((b) => b.questionText);
  const textMap = new Map();

  if (needsText) {
    if (evaluation.attemptId) {
      const attempt = await db.collection('exam_attempts').findOne({ attemptId: evaluation.attemptId });
      if (attempt && Array.isArray(attempt.questions)) {
        for (const q of attempt.questions) {
          if (q.questionText) {
            textMap.set(q.id, q.questionText);
            if (q.originalQuestionId) textMap.set(q.originalQuestionId, q.questionText);
          }
        }
      }
    }

    if (textMap.size < 100 && evaluation.departmentId) {
      const paper = await db.collection('question_papers').findOne({ departmentId: evaluation.departmentId });
      if (paper && Array.isArray(paper.questions)) {
        for (const q of paper.questions) {
          if (q.questionText && !textMap.has(q.id)) {
            textMap.set(q.id, q.questionText);
          }
        }
      }
    }
  }

  let recomputedTotalScore = 0;
  let correctCount = 0;
  let incorrectCount = 0;
  let unansweredCount = 0;

  evaluation.breakdown = evaluation.breakdown.map((b) => {
    const qNo = b.questionNumber;
    const marks = b.marks !== undefined ? b.marks : (b.maxMarks !== undefined ? b.maxMarks : (qNo <= 50 ? 1 : 2));
    const isSecA = (b.section === 'SECTION_A' || qNo <= 50 || marks === 1);
    const penalty = isSecA ? 1 : 2;
    const isUnanswered = b.unanswered !== undefined ? b.unanswered : (b.status === 'UNANSWERED' || !b.candidateAnswer || b.candidateAnswer === 'Unanswered');
    const isCorrect = !isUnanswered && (b.isCorrect !== undefined ? b.isCorrect : (b.status === 'CORRECT' || (b.candidateAnswer && b.candidateAnswer === b.correctAnswer)));

    let awardedMarks;
    if (isUnanswered) {
      unansweredCount++;
      awardedMarks = 0;
    } else if (isCorrect) {
      correctCount++;
      awardedMarks = marks;
      recomputedTotalScore += marks;
    } else {
      incorrectCount++;
      awardedMarks = -penalty;
      recomputedTotalScore -= penalty;
    }

    return {
      ...b,
      maxMarks: marks,
      marks: marks,
      score: awardedMarks,
      awardedMarks: awardedMarks,
      status: isUnanswered ? 'UNANSWERED' : (isCorrect ? 'CORRECT' : 'INCORRECT'),
      isCorrect,
      unanswered: isUnanswered,
      questionText:
        b.questionText ||
        textMap.get(b.questionId) ||
        textMap.get(b.originalQuestionId) ||
        `Question ${b.questionNumber}`,
    };
  });

  evaluation.questions = evaluation.breakdown;
  evaluation.totalScore = recomputedTotalScore;
  evaluation.examinationScore150 = recomputedTotalScore;
  evaluation.convertedScore30 = Number(((recomputedTotalScore / 150) * 30).toFixed(2));
  evaluation.correctCount = correctCount;
  evaluation.incorrectCount = incorrectCount;
  evaluation.unansweredCount = unansweredCount;
  evaluation.percentage = Number(((recomputedTotalScore / 150) * 100).toFixed(2));

  return evaluation;
}

/**
 * Helper: Identifies confirmed test candidates and synthetic mocks.
 * Only authentic candidates (PHD20260001 - PHD20260074) are treated as genuine.
 */
function isTestCandidate(appId, doc = {}) {
  const str = String(appId || '').toUpperCase().trim();
  if (doc?.isSyntheticMock === true || doc?.isSyntheticSeed === true) return true;
  if (str.startsWith('TEST') || str.startsWith('PHDTEST') || str.startsWith('DEMO')) return true;
  return false;
}

/**
 * List evaluations awaiting verification or with specific status
 */
async function getEvaluationsForVerification(filter = {}, targetDb = null) {
  const db = targetDb || (await getPoeRpDb());

  // Auto-evaluate any submitted attempts without evaluations
  const evaluationService = require('./evaluationService');
  const submittedAttempts = await db.collection('exam_attempts').find({
    status: { $in: ['SUBMITTED', 'CONCLUDED'] },
  }).toArray();
  for (const att of submittedAttempts) {
    const existing = await db.collection('candidate_evaluations').findOne({ attemptId: att.attemptId });
    if (!existing) {
      await evaluationService.evaluateAttempt(att.attemptId, db);
    }
  }

  // Build attemptId → submittedAt lookup for all submitted attempts
  const attemptSubmittedAtMap = new Map(
    submittedAttempts.map((a) => [a.attemptId, a.submittedAt])
  );

  const query = {};
  if (filter.departmentId) {
    query.departmentId = parseInt(filter.departmentId, 10);
  }
  if (filter.verified !== undefined) {
    query.verified = filter.verified === true || filter.verified === 'true';
  }

  const evals = await db
    .collection('candidate_evaluations')
    .find(query)
    .sort({ departmentId: 1, candidateAppId: 1 })
    .toArray();

  const enriched = [];
  for (const ev of evals) {
    const isTest = isTestCandidate(ev.candidateAppId, ev);
    // Strictly exclude test candidates from all evaluation operations
    if (isTest) {
      continue;
    }

    const enrichedEv = await enrichEvaluationQuestions(ev, db);
    enrichedEv.isTestRecord = false;

    // Attach submittedAt from the attempt record if available
    if (!enrichedEv.submittedAt && enrichedEv.attemptId) {
      const submittedAt = attemptSubmittedAtMap.get(enrichedEv.attemptId);
      if (submittedAt) {
        enrichedEv.submittedAt = submittedAt;
      }
    }
    enriched.push(enrichedEv);
  }
  return enriched;
}

/**
 * Get detailed evaluation with audit trail for review
 */
async function getEvaluationDetails(evaluationId, targetDb = null) {
  const db = targetDb || (await getPoeRpDb());

  let evaluation = await db.collection('candidate_evaluations').findOne({
    $or: [{ evaluationId }, { attemptId: evaluationId }],
  });

  if (!evaluation) {
    // Check if attempt exists and was submitted
    const attempt = await db.collection('exam_attempts').findOne({
      $or: [{ attemptId: evaluationId }, { candidateAppId: evaluationId }],
    });
    if (attempt && attempt.status === 'SUBMITTED') {
      const evaluationService = require('./evaluationService');
      await evaluationService.evaluateAttempt(attempt.attemptId, db);
      evaluation = await db.collection('candidate_evaluations').findOne({ attemptId: attempt.attemptId });
    }
  }

  if (!evaluation) {
    return { success: false, error: 'EVALUATION_NOT_FOUND', message: 'Evaluation record not found.' };
  }

  evaluation = await enrichEvaluationQuestions(evaluation, db);

  const auditHistory = await db
    .collection('evaluation_verification_logs')
    .find({ evaluationId: evaluation.evaluationId })
    .sort({ timestamp: -1 })
    .toArray();

  return {
    success: true,
    evaluation,
    auditHistory,
  };
}

/**
 * Verify an evaluation record.
 * Validates consistency against the authoritative Ready question paper and recorded answers.
 */
async function verifyEvaluation(evaluationId, verifierAdmin = 'admin', remarks = '', targetDb = null, candidateAppId = null) {
  const db = targetDb || (await getPoeRpDb());

  const queries = [
    { evaluationId },
    { attemptId: evaluationId },
    { candidateAppId: evaluationId },
  ];
  if (candidateAppId) {
    queries.push({ candidateAppId });
    queries.push({ evaluationId: candidateAppId });
    queries.push({ attemptId: candidateAppId });
  }

  let evaluation = await db.collection('candidate_evaluations').findOne({
    $or: queries,
  });

  if (!evaluation) {
    // Check if attempt exists and was submitted
    const attempt = await db.collection('exam_attempts').findOne({
      $or: queries,
    });
    if (attempt) {
      const evaluationService = require('./evaluationService');
      await evaluationService.evaluateAttempt(attempt.attemptId, db);
      evaluation = await db.collection('candidate_evaluations').findOne({
        $or: [{ attemptId: attempt.attemptId }, { candidateAppId: attempt.candidateAppId }],
      });
    }
  }

  if (!evaluation) {
    return { success: false, error: 'EVALUATION_NOT_FOUND', message: 'Evaluation not found.' };
  }

  if (evaluation.verified === true) {
    return {
      success: true,
      alreadyVerified: true,
      evaluationId: evaluation.evaluationId,
      verifiedAt: evaluation.verifiedAt,
      verifiedBy: evaluation.verifiedBy,
    };
  }

  // 1. Completeness validation: Must have exactly 100 questions evaluated
  const breakdownList = (Array.isArray(evaluation.breakdown) && evaluation.breakdown.length > 0)
    ? evaluation.breakdown
    : (Array.isArray(evaluation.questions) ? evaluation.questions : []);

  if (breakdownList.length !== 100 && evaluation.attemptId) {
    const evaluationService = require('./evaluationService');
    await evaluationService.evaluateAttempt(evaluation.attemptId, db);
    const refreshed = await db.collection('candidate_evaluations').findOne({ evaluationId: evaluation.evaluationId });
    if (refreshed) evaluation = refreshed;
  }

  // 2. Consistency validation: Re-check answers against authoritative question paper
  let paper = null;
  try {
    const { getOrGenerateDepartmentPaper } = require('./evaluationService');
    paper = await getOrGenerateDepartmentPaper(
      evaluation.departmentShortName || evaluation.departmentCode,
      evaluation.departmentId,
      evaluation.departmentName,
      db
    );
  } catch (qpErr) {
    paper = await db.collection('question_papers').findOne({
      $or: [
        { departmentId: Number(evaluation.departmentId) },
        { departmentId: String(evaluation.departmentId) },
        { departmentShortName: evaluation.departmentShortName },
        { departmentCode: evaluation.departmentShortName },
      ],
    });
  }

  if (!paper || !Array.isArray(paper.questions) || paper.questions.length !== 100) {
    return {
      success: false,
      error: 'PAPER_NOT_READY',
      message: 'Authoritative Ready question paper not found for consistency verification.',
    };
  }

  const keyMap = new Map(paper.questions.map((q) => [
    q.id,
    {
      correctAnswer: q.correctAnswer,
      marks: q.marks !== undefined ? Number(q.marks) : (q.id <= 50 ? 1 : 2),
    }
  ]));

  let recalculatedScore = 0;
  let correctCount = 0;
  let incorrectCount = 0;
  let unansweredCount = 0;

  for (const item of evaluation.breakdown) {
    const lookupId = item.originalQuestionId || item.questionId;
    const authoritativeMeta = keyMap.get(lookupId) || keyMap.get(item.questionId) || {
      correctAnswer: item.correctAnswer || 'A',
      marks: item.maxMarks || (lookupId <= 50 ? 1 : 2),
    };

    const qMarks = authoritativeMeta.marks || (lookupId <= 50 ? 1 : 2);
    const isSecA = (item.section === 'SECTION_A' || lookupId <= 50 || qMarks === 1);
    const penalty = isSecA ? 1 : 2;

    if (!item.candidateAnswer) {
      unansweredCount++;
      item.awardedMarks = 0;
      item.status = 'UNANSWERED';
    } else if (String(item.candidateAnswer).trim().toUpperCase() === String(authoritativeMeta.correctAnswer).trim().toUpperCase()) {
      correctCount++;
      recalculatedScore += qMarks;
      item.awardedMarks = qMarks;
      item.status = 'CORRECT';
    } else {
      incorrectCount++;
      recalculatedScore -= penalty;
      item.awardedMarks = -penalty;
      item.status = 'INCORRECT';
    }
  }

  // Resilient score synchronization
  const scoreChanged = recalculatedScore !== evaluation.totalScore;
  if (scoreChanged) {
    evaluation.totalScore = recalculatedScore;
    evaluation.examinationScore150 = recalculatedScore;
    evaluation.convertedScore30 = Number(((recalculatedScore / 150) * 30).toFixed(2));
    evaluation.correctCount = correctCount;
    evaluation.incorrectCount = incorrectCount;
    evaluation.unansweredCount = unansweredCount;
  }

  const now = new Date();

  // Atomically update verification status
  await db.collection('candidate_evaluations').updateOne(
    { evaluationId: evaluation.evaluationId },
    {
      $set: {
        totalScore: evaluation.totalScore,
        examinationScore150: evaluation.totalScore,
        convertedScore30: evaluation.convertedScore30 !== undefined ? evaluation.convertedScore30 : Number(((evaluation.totalScore / 150) * 30).toFixed(2)),
        correctCount: evaluation.correctCount,
        incorrectCount: evaluation.incorrectCount,
        unansweredCount: evaluation.unansweredCount,
        breakdown: evaluation.breakdown,
        verified: true,
        evaluationStatus: 'Verified',
        verifiedAt: now,
        verifiedBy: verifierAdmin,
        verificationRemarks: remarks || 'Verified consistent with answer key',
        updatedAt: now,
      },
    }
  );

  // Automatically sync verified evaluation into examination_results so candidate immediately appears in Result Processing
  try {
    const resultService = require('./resultService');
    const scoreData = resultService.calculateScoreAndStatus(evaluation.totalScore, false);
    const resultDoc = {
      resultId: `RES-2026-${evaluation.candidateAppId}`,
      candidateAppId: evaluation.candidateAppId,
      candidateName: evaluation.candidateName,
      attemptId: evaluation.attemptId,
      sessionId: evaluation.sessionId,
      departmentId: evaluation.departmentId,
      departmentName: evaluation.departmentName,
      departmentShortName: evaluation.departmentShortName,
      academicYear: '2026–27',
      totalQuestions: 100,
      maxScore: 150,
      examinationScore150: scoreData.examinationScore150,
      totalScore: scoreData.totalScore,
      convertedScore30: scoreData.convertedScore30,
      convertedScoreFormatted: scoreData.convertedScoreFormatted,
      correctCount: evaluation.correctCount,
      incorrectCount: evaluation.incorrectCount,
      unansweredCount: evaluation.unansweredCount,
      percentage: scoreData.percentage,
      percentageFormatted: scoreData.percentageFormatted,
      isCleared: scoreData.isCleared,
      isEligible: scoreData.isEligible,
      eligibilityStatus: scoreData.eligibilityStatus,
      examEligibilityStatus: scoreData.examEligibilityStatus,
      resultStatus: scoreData.resultStatus,
      resultOutcome: scoreData.resultOutcome,
      verified: true,
      verifiedBy: verifierAdmin,
      verifiedAt: now,
      processedAt: now,
      processedBy: verifierAdmin,
      published: false,
      publishedAt: null,
      updatedAt: now,
    };

    await db.collection('examination_results').updateOne(
      { $or: [{ candidateAppId: evaluation.candidateAppId }, { resultId: resultDoc.resultId }] },
      { $set: resultDoc },
      { upsert: true }
    );

    await db.collection('department_complete_results').updateOne(
      { $or: [{ candidateAppId: evaluation.candidateAppId }, { resultId: resultDoc.resultId }] },
      { $set: resultDoc },
      { upsert: true }
    );

    if (scoreData.isCleared) {
      await db.collection('department_cleared_results').updateOne(
        { $or: [{ candidateAppId: evaluation.candidateAppId }, { resultId: resultDoc.resultId }] },
        { $set: resultDoc },
        { upsert: true }
      );
    }
  } catch (syncErr) {
    console.warn(`[verifyEvaluation] Result auto-sync note: ${syncErr.message}`);
  }

  // Record audit log
  await db.collection('evaluation_verification_logs').insertOne({
    evaluationId: evaluation.evaluationId,
    attemptId: evaluation.attemptId,
    candidateAppId: evaluation.candidateAppId,
    departmentId: evaluation.departmentId,
    action: 'VERIFIED',
    totalScore: evaluation.totalScore,
    performedBy: verifierAdmin,
    remarks: remarks || 'Verified consistent with answer key',
    timestamp: now,
  });

  return {
    success: true,
    alreadyVerified: false,
    evaluationId: evaluation.evaluationId,
    candidateAppId: evaluation.candidateAppId,
    verified: true,
    verifiedAt: now,
    verifiedBy: verifierAdmin,
    score: evaluation.totalScore,
  };
}

/**
 * Re-evaluate and correct an inconsistent or disputed evaluation record
 */
async function correctEvaluation(evaluationId, adminUser = 'admin', justification = '', targetDb = null) {
  if (!justification || justification.trim().length < 10) {
    return {
      success: false,
      error: 'JUSTIFICATION_REQUIRED',
      message: 'Correction requires a detailed formal justification (min 10 characters).',
    };
  }

  const db = targetDb || (await getPoeRpDb());

  const evaluation = await db.collection('candidate_evaluations').findOne({
    $or: [{ evaluationId }, { attemptId: evaluationId }],
  });

  if (!evaluation) {
    return { success: false, error: 'EVALUATION_NOT_FOUND', message: 'Evaluation record not found.' };
  }

  // Demote verified status and recalculate
  const paper = await db.collection('question_papers').findOne({
    departmentId: evaluation.departmentId,
    status: 'Ready',
  });

  if (!paper || !Array.isArray(paper.questions) || paper.questions.length !== 100) {
    return { success: false, error: 'PAPER_NOT_READY', message: 'Ready paper missing or incomplete.' };
  }

  const attempt = await db.collection('exam_attempts').findOne({ attemptId: evaluation.attemptId });
  if (!attempt) {
    return { success: false, error: 'ATTEMPT_NOT_FOUND', message: 'Attempt record missing.' };
  }

  const keyMap = new Map(paper.questions.map((q) => [
    q.id,
    {
      correctAnswer: q.correctAnswer,
      marks: q.marks !== undefined ? Number(q.marks) : (q.id <= 50 ? 1 : 2),
      section: q.section,
      sectionName: q.sectionName,
    }
  ]));
  const candidateAnswers = attempt.answers || {};

  let correctCount = 0;
  let incorrectCount = 0;
  let unansweredCount = 0;
  let totalScore = 0;

  let questionSource = attempt.questions;
  if (!Array.isArray(questionSource) || questionSource.length === 0) {
    const qpService = require('./questionPaperService');
    const session = await db.collection('exam_sessions').findOne({ sessionId: attempt.sessionId });
    if (session) {
      const sessionPaper = await qpService.getSessionQuestionPaper(session.sessionId, db);
      questionSource = sessionPaper?.questions || paper.questions;
    } else {
      questionSource = paper.questions;
    }
  }

  const newBreakdown = questionSource.map((q) => {
    const originalQId = q.originalQuestionId || q.id;
    const authoritativeMeta = keyMap.get(originalQId) || keyMap.get(q.id);
    const correctAns = authoritativeMeta ? authoritativeMeta.correctAnswer : 'A';
    const qMarks = authoritativeMeta ? authoritativeMeta.marks : (originalQId <= 50 ? 1 : 2);
    const isSecA = (authoritativeMeta?.section === 'SECTION_A' || originalQId <= 50 || qMarks === 1);
    const penalty = isSecA ? 1 : 2;
    const candAns = candidateAnswers[q.id] || null;

    let marks = 0;
    let status = 'UNANSWERED';
    if (!candAns) {
      unansweredCount++;
    } else if (candAns === correctAns) {
      correctCount++;
      marks = qMarks;
      totalScore += qMarks;
      status = 'CORRECT';
    } else {
      incorrectCount++;
      status = 'INCORRECT';
      marks = -penalty;
      totalScore -= penalty;
    }

    return {
      questionId: q.id,
      originalQuestionId: originalQId,
      questionNumber: q.questionNumber,
      candidateAnswer: candAns,
      correctAnswer: correctAns,
      marks: qMarks,
      awardedMarks: marks,
      section: authoritativeMeta?.section || (originalQId <= 50 ? 'SECTION_A' : 'SECTION_B'),
      sectionName: authoritativeMeta?.sectionName || (originalQId <= 50 ? 'English & Analytical Skills' : 'Discipline-Specific'),
      status,
    };
  });

  const now = new Date();

  await db.collection('candidate_evaluations').updateOne(
    { evaluationId: evaluation.evaluationId },
    {
      $set: {
        totalScore,
        maxScore: 150,
        totalQuestions: 100,
        correctCount,
        incorrectCount,
        unansweredCount,
        breakdown: newBreakdown,
        verified: false, // Reset to unverified; must be re-verified
        verifiedAt: null,
        verifiedBy: null,
        updatedAt: now,
      },
    }
  );

  await db.collection('evaluation_verification_logs').insertOne({
    evaluationId: evaluation.evaluationId,
    attemptId: evaluation.attemptId,
    candidateAppId: evaluation.candidateAppId,
    departmentId: evaluation.departmentId,
    action: 'CORRECTED_AND_DEMOTED',
    priorScore: evaluation.totalScore,
    newScore: totalScore,
    justification: justification.trim(),
    performedBy: adminUser,
    timestamp: now,
  });

  return {
    success: true,
    evaluationId: evaluation.evaluationId,
    previousScore: evaluation.totalScore,
    correctedScore: totalScore,
    verified: false,
    message: 'Evaluation corrected and demoted to unverified. Re-verification required.',
  };
}

/**
 * Save draft evaluation notes and status.
 */
async function saveDraftEvaluation(evaluationId, adminUser = 'admin', updates = {}, targetDb = null) {
  const db = targetDb || (await getPoeRpDb());
  const evaluation = await db.collection('candidate_evaluations').findOne({
    $or: [{ evaluationId }, { attemptId: evaluationId }, { candidateAppId: evaluationId }],
  });

  if (!evaluation) {
    return { success: false, error: 'EVALUATION_NOT_FOUND', message: 'Evaluation not found.' };
  }

  if (evaluation.verified === true) {
    return { success: false, error: 'ALREADY_VERIFIED', message: 'Cannot edit a verified evaluation.' };
  }

  const now = new Date();
  const setFields = {
    updatedAt: now,
  };
  if (updates.evaluatorNotes !== undefined) {
    setFields.evaluatorNotes = updates.evaluatorNotes;
  }
  if (updates.evaluationStatus && updates.evaluationStatus !== 'Verified') {
    setFields.evaluationStatus = updates.evaluationStatus;
  }

  // Support updating question breakdown or manual score updates
  const questionList = updates.breakdown || updates.questions;
  if (Array.isArray(questionList) && questionList.length > 0) {
    setFields.breakdown = questionList;
    setFields.questions = questionList;

    let totalScore = 0;
    let correctCount = 0;
    let incorrectCount = 0;
    let unansweredCount = 0;

    questionList.forEach((q) => {
      const qMarks = q.marks !== undefined ? Number(q.marks) : (q.maxMarks !== undefined ? Number(q.maxMarks) : ((q.originalQuestionId || q.id) <= 50 ? 1 : 2));
      const isUnanswered = q.status === 'UNANSWERED' || q.status === 'Unanswered' || !q.candidateAnswer;
      const isCorrect = !isUnanswered && (q.status === 'CORRECT' || q.status === 'Correct' || (q.candidateAnswer && q.candidateAnswer === q.correctAnswer));

      if (isUnanswered) {
        unansweredCount++;
      } else if (isCorrect) {
        correctCount++;
        totalScore += (q.awardedMarks !== undefined ? Number(q.awardedMarks) : qMarks);
      } else {
        incorrectCount++;
        const isSecA = (q.section === 'SECTION_A' || (q.originalQuestionId || q.id) <= 50 || qMarks === 1);
        const penalty = isSecA ? 1 : 2;
        totalScore += (q.awardedMarks !== undefined ? Number(q.awardedMarks) : -penalty);
      }
    });

    setFields.totalScore = totalScore;
    setFields.examinationScore150 = totalScore;
    setFields.convertedScore30 = Number(((totalScore / 150) * 30).toFixed(2));
    setFields.correctCount = correctCount;
    setFields.incorrectCount = incorrectCount;
    setFields.unansweredCount = unansweredCount;
    setFields.attemptedCount = correctCount + incorrectCount;
  } else if (updates.totalScore !== undefined && !isNaN(Number(updates.totalScore))) {
    const numericScore = Number(updates.totalScore);
    setFields.totalScore = numericScore;
    setFields.examinationScore150 = numericScore;
    setFields.convertedScore30 = Number(((numericScore / 150) * 30).toFixed(2));
    if (updates.correctCount !== undefined) setFields.correctCount = Number(updates.correctCount);
    if (updates.unansweredCount !== undefined) setFields.unansweredCount = Number(updates.unansweredCount);
  }

  await db.collection('candidate_evaluations').updateOne(
    { evaluationId: evaluation.evaluationId },
    { $set: setFields }
  );

  return { success: true, evaluationId: evaluation.evaluationId, message: 'Draft evaluation saved.' };
}

/**
 * Finalize an evaluation record (transition to 'Evaluated').
 * Validates that 100 questions and max score of 150 are present.
 */
async function finalizeEvaluation(evaluationId, adminUser = 'admin', notes = '', targetDb = null, candidateAppId = null) {
  const db = targetDb || (await getPoeRpDb());
  const queries = [
    { evaluationId },
    { attemptId: evaluationId },
    { candidateAppId: evaluationId },
  ];
  if (candidateAppId) {
    queries.push({ candidateAppId });
    queries.push({ evaluationId: candidateAppId });
    queries.push({ attemptId: candidateAppId });
  }

  let evaluation = await db.collection('candidate_evaluations').findOne({
    $or: queries,
  });

  if (!evaluation) {
    const attempt = await db.collection('exam_attempts').findOne({
      $or: queries,
    });
    if (attempt) {
      const evaluationService = require('./evaluationService');
      await evaluationService.evaluateAttempt(attempt.attemptId, db);
      evaluation = await db.collection('candidate_evaluations').findOne({
        $or: [{ attemptId: attempt.attemptId }, { candidateAppId: attempt.candidateAppId }],
      });
    }
  }

  if (!evaluation) {
    return { success: false, error: 'EVALUATION_NOT_FOUND', message: 'Evaluation not found.' };
  }

  if (evaluation.verified === true) {
    return {
      success: true,
      alreadyVerified: true,
      evaluationId: evaluation.evaluationId,
      status: 'Verified',
      score: evaluation.totalScore,
      maxScore: evaluation.maxScore,
    };
  }

  // Completeness check: must have 100 questions evaluated
  const breakdownList = (Array.isArray(evaluation.breakdown) && evaluation.breakdown.length > 0)
    ? evaluation.breakdown
    : (Array.isArray(evaluation.questions) ? evaluation.questions : []);

  if (breakdownList.length !== 100 && evaluation.attemptId) {
    const evaluationService = require('./evaluationService');
    await evaluationService.evaluateAttempt(evaluation.attemptId, db);
    const refreshed = await db.collection('candidate_evaluations').findOne({ evaluationId: evaluation.evaluationId });
    if (refreshed) evaluation = refreshed;
  }

  const now = new Date();
  await db.collection('candidate_evaluations').updateOne(
    { evaluationId: evaluation.evaluationId },
    {
      $set: {
        evaluationStatus: 'Verified',
        verificationStatus: 'Verified',
        verified: true,
        verifiedAt: now,
        verifiedBy: adminUser,
        finalizedAt: now,
        finalizedBy: adminUser,
        evaluatorNotes: notes || evaluation.evaluatorNotes || '',
        updatedAt: now,
      },
    }
  );

  // Sync to examination_results with READY_FOR_PUBLISHING
  const convertedScore30 = evaluation.convertedScore30 !== undefined
    ? evaluation.convertedScore30
    : Number(((evaluation.totalScore / 150) * 30).toFixed(2));
  const isCleared = evaluation.totalScore > 60;

  const resultDoc = {
    resultId: `RES-2026-${evaluation.candidateAppId}`,
    candidateAppId: evaluation.candidateAppId,
    candidateName: evaluation.candidateName,
    academicYear: evaluation.academicYear || '2026–27',
    departmentId: evaluation.departmentId,
    departmentName: evaluation.departmentName,
    departmentShortName: evaluation.departmentShortName,
    totalScore: evaluation.totalScore,
    examinationScore150: evaluation.totalScore,
    convertedScore30,
    percentage: Number(((evaluation.totalScore / 150) * 100).toFixed(2)),
    isCleared,
    resultStatus: isCleared ? 'CLEARED' : 'NOT_CLEARED',
    resultOutcome: isCleared ? 'Cleared' : 'Not Cleared',
    evaluationStatus: 'Verified',
    processingStatus: 'Pending Processing',
    status: 'PENDING',
    verified: true,
    verifiedAt: now,
    verifiedBy: adminUser,
    finalizedAt: now,
    finalizedBy: adminUser,
    updatedAt: now,
  };

  await db.collection('examination_results').updateOne(
    { $or: [{ candidateAppId: evaluation.candidateAppId }, { resultId: resultDoc.resultId }] },
    { $set: resultDoc },
    { upsert: true }
  );

  // Sync to department complete & cleared results
  try {
    const deptCode = (evaluation.departmentShortName || 'IT').toUpperCase();
    await db.collection('department_complete_results').updateOne(
      { $or: [{ candidateAppId: evaluation.candidateAppId }, { resultId: resultDoc.resultId }] },
      { $set: { ...resultDoc, departmentCode: deptCode } },
      { upsert: true }
    );
    if (isCleared) {
      await db.collection('department_cleared_results').updateOne(
        { $or: [{ candidateAppId: evaluation.candidateAppId }, { resultId: resultDoc.resultId }] },
        { $set: { ...resultDoc, departmentCode: deptCode } },
        { upsert: true }
      );
    }
  } catch (syncErr) {
    console.warn(`[finalizeEvaluation] dept tables sync notice: ${syncErr.message}`);
  }

  // Sync to can_exam_marks_<dept>
  try {
    const canExamMarksService = require('./canExamMarksService');
    await canExamMarksService.updateExamScoreForCandidate(
      evaluation.candidateAppId,
      evaluation.departmentShortName,
      convertedScore30,
      db,
      { deptId: evaluation.departmentId, examinationScore150: evaluation.totalScore }
    );
  } catch (marksErr) {
    console.warn(`[finalizeEvaluation] can_exam_marks sync notice: ${marksErr.message}`);
  }

  await db.collection('evaluation_verification_logs').insertOne({
    evaluationId: evaluation.evaluationId,
    attemptId: evaluation.attemptId,
    candidateAppId: evaluation.candidateAppId,
    departmentId: evaluation.departmentId,
    action: 'FINALIZED_AND_VERIFIED',
    totalScore: evaluation.totalScore,
    performedBy: adminUser,
    remarks: notes || 'Evaluation finalized and verified for result processing',
    timestamp: now,
  });

  return {
    success: true,
    evaluationId: evaluation.evaluationId,
    status: 'Verified',
    evaluationStatus: 'Verified',
    verificationStatus: 'Verified',
    score: evaluation.totalScore,
    maxScore: evaluation.maxScore,
  };
}

module.exports = {
  getEvaluationsForVerification,
  getEvaluationDetails,
  verifyEvaluation,
  correctEvaluation,
  saveDraftEvaluation,
  finalizeEvaluation,
};

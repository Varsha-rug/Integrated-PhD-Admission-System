'use strict';
require('../node_modules/dotenv').config({ path: './server/.env' });
const { getPoeRpDb } = require('../src/config/db');

async function enrich() {
  const db = await getPoeRpDb();
  const evals = await db.collection('candidate_evaluations').find({}).toArray();
  for (const ev of evals) {
    const att = await db.collection('exam_attempts').findOne({ attemptId: ev.attemptId });
    if (att && Array.isArray(att.questions)) {
      const qMap = new Map(att.questions.map((q) => [q.id, q.questionText]));
      const enrichedBreakdown = (ev.breakdown || []).map((b) => ({
        ...b,
        questionText:
          b.questionText ||
          qMap.get(b.questionId) ||
          qMap.get(b.originalQuestionId) ||
          `Question ${b.questionNumber}`,
      }));
      await db.collection('candidate_evaluations').updateOne(
        { _id: ev._id },
        {
          $set: {
            breakdown: enrichedBreakdown,
            totalQuestions: 100,
            maxScore: 150,
            updatedAt: new Date(),
          },
        }
      );
      console.log('Enriched evaluation:', ev.evaluationId, 'with question texts');
    }
  }
  process.exit(0);
}

enrich().catch((err) => {
  console.error(err);
  process.exit(1);
});

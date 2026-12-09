'use strict';

/**
 * scripts/sync-database-collections.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Synchronizes and segregates candidate records in MongoDB Atlas:
 * 1. phd_admission_system:
 *    Ensures all 13 eligible_candidates_<dept> collections contain their candidates
 *    (including Rugmani PHD20260060 in eligible_candidates_it).
 *
 * 2. poe_rp_db:
 *    - can_exam_marks_<dept> (13 depts): ONLY students who CLEARED (Score > 60).
 *    - exam_cleared_can: Master collection for students who CLEARED.
 *    - can_marks_<dept> (13 depts): Candidates who did NOT clear (Score <= 60 or unevaluated).
 *    - exam_notcleared_can: Master collection for candidates who did NOT clear.
 */

const dns = require('dns');
try {
  dns.setServers(['8.8.8.8', '1.1.1.1', '10.121.195.56']);
} catch {}

const { MongoClient } = require('mongodb');
const env = require('../src/config/env');
const { DEPARTMENT_MAPPING } = require('../src/services/departmentDataService');

async function run() {
  console.log('[sync] Connecting to MongoDB Atlas...');
  const client = new MongoClient(env.MONGODB_URI, {
    serverSelectionTimeoutMS: 15000,
    connectTimeoutMS: 15000,
  });

  try {
    await client.connect();
    console.log('[sync] Connected successfully to MongoDB Atlas.');

    const admDb = client.db(env.ADMISSION_DB_NAME || 'phd_admission_system');
    const poeDb = client.db(env.POERP_DB_NAME || 'poe_rp_db');

    // ─────────────────────────────────────────────────────────────────────────
    // STEP 1: Verify & Ensure Rugmani in eligible_candidates_it
    // ─────────────────────────────────────────────────────────────────────────
    console.log('\n[sync] Step 1: Checking eligible_candidates_it in admission DB...');
    const itCol = admDb.collection('eligible_candidates_it');
    const existingRugmani = await itCol.findOne({
      $or: [
        { app_id: 'PHD20260060' },
        { name: { $regex: 'rugmani', $options: 'i' } }
      ]
    });

    if (existingRugmani) {
      console.log('  Found existing Rugmani in eligible_candidates_it:', existingRugmani.app_id, existingRugmani.name);
    } else {
      console.log('  Rugmani not found in eligible_candidates_it. Adding Rugmani to eligible_candidates_it...');
      const rugmaniDoc = {
        app_id: 'PHD20260060',
        dept_id: '26IT1060',
        name: 'Rugmani',
        mail_id: 'rugmani.it@ptuniv.edu.in',
        phone_no: '9840112260',
        eligibility: 'ELIGIBLE',
        remarks: 'Documents verified; eligible for entrance exam',
        dept: 'Information Technology',
        dept_code: 'IT',
        pg_marks_20: 18.0,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      await itCol.insertOne(rugmaniDoc);
      console.log('  Successfully inserted Rugmani into eligible_candidates_it!');
    }

    // ─────────────────────────────────────────────────────────────────────────
    // STEP 2: Fetch evaluated & verified scores from candidate_evaluations & results
    // ─────────────────────────────────────────────────────────────────────────
    console.log('\n[sync] Step 2: Fetching evaluations and verified results from POE-RP DB...');
    const evals = await poeDb.collection('candidate_evaluations').find({}).toArray();
    const results = await poeDb.collection('examination_results').find({}).toArray();

    const scoreMap = new Map();
    for (const ev of evals) {
      const appId = String(ev.candidateAppId || ev.appId || '').trim();
      const dept = String(ev.departmentShortName || ev.departmentCode || '').trim().toUpperCase();
      const key = `${appId}_${dept}`;
      const score = typeof ev.examinationScore150 === 'number' ? ev.examinationScore150 : (typeof ev.totalScore === 'number' ? ev.totalScore : null);
      const converted = typeof ev.convertedScore30 === 'number' ? ev.convertedScore30 : (score !== null ? Number(((score / 150) * 30).toFixed(2)) : null);
      const isCleared = (score !== null && score > 60) || ev.isCleared === true;
      scoreMap.set(key, { score, converted, isCleared, verified: Boolean(ev.verified) });
    }

    for (const res of results) {
      const appId = String(res.candidateAppId || res.appId || '').trim();
      const dept = String(res.departmentShortName || res.departmentCode || '').trim().toUpperCase();
      const key = `${appId}_${dept}`;
      if (!scoreMap.has(key)) {
        const score = typeof res.examinationScore150 === 'number' ? res.examinationScore150 : (typeof res.totalScore === 'number' ? res.totalScore : null);
        const converted = typeof res.convertedScore30 === 'number' ? res.convertedScore30 : (score !== null ? Number(((score / 150) * 30).toFixed(2)) : null);
        const isCleared = (score !== null && score > 60) || res.isCleared === true;
        scoreMap.set(key, { score, converted, isCleared, verified: Boolean(res.verified) });
      }
    }
    console.log(`  Mapped scores for ${scoreMap.size} examinees.`);

    // ─────────────────────────────────────────────────────────────────────────
    // STEP 3: Segregate for all 13 departments:
    //         can_exam_marks_<dept> -> ONLY CLEARED (Score > 60)
    //         can_marks_<dept>      -> NOT CLEARED (Score <= 60 or unevaluated)
    //         exam_cleared_can      -> Master cleared
    //         exam_notcleared_can   -> Master not-cleared
    // ─────────────────────────────────────────────────────────────────────────
    console.log('\n[sync] Step 3: Processing all 13 departments and segregating marks collections...');

    let grandClearedCount = 0;
    let grandNotClearedCount = 0;

    for (const deptCode of Object.keys(DEPARTMENT_MAPPING)) {
      const deptLower = deptCode.toLowerCase();
      const eligibleColName = `eligible_candidates_${deptLower}`;
      const clearedColName = `can_exam_marks_${deptLower}`;
      const notClearedColName = `can_marks_${deptLower}`;

      // Get candidates from department collection
      let candidates = [];
      try {
        candidates = await admDb.collection(eligibleColName).find({}).toArray();
      } catch {
        candidates = [];
      }

      // If empty, also check master eligible_candidates as fallback
      if (candidates.length === 0) {
        try {
          candidates = await admDb.collection('eligible_candidates').find({
            $or: [
              { dept_code: new RegExp(`^${deptCode}$`, 'i') },
              { dept: new RegExp(`^${DEPARTMENT_MAPPING[deptCode].name}$`, 'i') }
            ]
          }).toArray();
        } catch {
          candidates = [];
        }
      }

      console.log(`  [${deptCode}] Found ${candidates.length} candidates in ${eligibleColName}.`);

      // Clear the cleared and not-cleared collections for a clean, accurate sync
      await poeDb.collection(clearedColName).deleteMany({});
      await poeDb.collection(notClearedColName).deleteMany({});

      let deptCleared = 0;
      let deptNotCleared = 0;

      for (const cand of candidates) {
        const appId = String(cand.app_id || cand.candidateAppId || '').trim();
        if (!appId) continue;

        const scoreKey = `${appId}_${deptCode}`;
        const scoreInfo = scoreMap.get(scoreKey) || { score: null, converted: null, isCleared: false, verified: false };

        const isCleared = Boolean(scoreInfo.isCleared || (scoreInfo.score !== null && scoreInfo.score > 60));

        const targetDoc = {
          app_id: appId,
          dept_id: cand.dept_id || `26${deptCode}1001`,
          name: cand.name || cand.candidateName || 'Candidate',
          mail_id: cand.mail_id || cand.email || '',
          phone_no: cand.phone_no || cand.phone || '',
          dept: cand.dept || DEPARTMENT_MAPPING[deptCode].name,
          dept_code: deptCode,
          eligibility: cand.eligibility || 'ELIGIBLE',
          remarks: cand.remarks || 'Documents verified',
          pg_marks_20: cand.pg_marks_20 !== undefined ? cand.pg_marks_20 : 0,
          examinationScore150: scoreInfo.score,
          exam_score: scoreInfo.converted,
          isCleared,
          resultStatus: isCleared ? 'CLEARED' : 'NOT_CLEARED',
          resultOutcome: isCleared ? 'Cleared' : 'Not Cleared',
          status: scoreInfo.verified ? 'VERIFIED' : (scoreInfo.score !== null ? 'EVALUATED' : 'NOT_EVALUATED'),
          updatedAt: new Date(),
        };

        const filter = { app_id: appId, dept_code: deptCode };

        if (isCleared) {
          // Store ONLY in can_exam_marks_<dept> and exam_cleared_can
          await poeDb.collection(clearedColName).updateOne(filter, { $set: targetDoc }, { upsert: true });
          await poeDb.collection('exam_cleared_can').updateOne(filter, { $set: targetDoc }, { upsert: true });
          await poeDb.collection(`exam_cleared_can_${deptLower}`).updateOne(filter, { $set: targetDoc }, { upsert: true });

          // Purge from not cleared
          await poeDb.collection('exam_notcleared_can').deleteOne(filter);
          await poeDb.collection(`exam_notcleared_can_${deptLower}`).deleteOne(filter);

          deptCleared++;
          grandClearedCount++;
        } else {
          // Store in can_marks_<dept> and exam_notcleared_can
          await poeDb.collection(notClearedColName).updateOne(filter, { $set: targetDoc }, { upsert: true });
          await poeDb.collection('exam_notcleared_can').updateOne(filter, { $set: targetDoc }, { upsert: true });
          await poeDb.collection(`exam_notcleared_can_${deptLower}`).updateOne(filter, { $set: targetDoc }, { upsert: true });

          // Purge from cleared
          await poeDb.collection('exam_cleared_can').deleteOne(filter);
          await poeDb.collection(`exam_cleared_can_${deptLower}`).deleteOne(filter);

          deptNotCleared++;
          grandNotClearedCount++;
        }
      }

      console.log(`    -> ${clearedColName} (Cleared): ${deptCleared} candidates`);
      console.log(`    -> ${notClearedColName} (Not Cleared): ${deptNotCleared} candidates`);
    }

    console.log('\n=== MIGRATION & SYNC SUMMARY ===');
    console.log(`Total Cleared Candidates stored in can_exam_marks_* & exam_cleared_can: ${grandClearedCount}`);
    console.log(`Total Not Cleared Candidates stored in can_marks_* & exam_notcleared_can: ${grandNotClearedCount}`);
    console.log('Database successfully updated and segregated!');

  } catch (err) {
    console.error('[sync] Error during database sync:', err);
  } finally {
    await client.close();
    console.log('[sync] MongoDB connection closed.');
    process.exit(0);
  }
}

run();

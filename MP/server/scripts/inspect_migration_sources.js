const dns = require('dns');
try {
  dns.setServers(['8.8.8.8', '1.1.1.1']);
} catch (e) {}

const { getAdmissionDb, getPoeRpDb } = require('../src/config/db');
const { DEPARTMENT_MAPPING } = require('../src/services/departmentDataService');

async function inspect() {
  try {
    const admissionDb = await getAdmissionDb();
    const poeRpDb = await getPoeRpDb();

    console.log('================================================================');
    console.log('1. INSPECTING SOURCE DATABASE (phd_admission_system)');
    console.log('================================================================');

    const deptCodes = Object.keys(DEPARTMENT_MAPPING);
    let totalSourceDocs = 0;

    for (const code of deptCodes) {
      const colName = `eligible_candidates_${code.toLowerCase()}`;
      try {
        const count = await admissionDb.collection(colName).countDocuments();
        const sample = await admissionDb.collection(colName).findOne();
        console.log(`- Department: ${code.padEnd(5)} | Collection: ${colName.padEnd(25)} | Count: ${count}`);
        if (sample) {
          console.log(`    Sample ID: ${sample.app_id || sample.candidateAppId || sample._id}, Name: ${sample.name || sample.candidateName}`);
        }
        totalSourceDocs += count;
      } catch (err) {
        console.log(`- Department: ${code.padEnd(5)} | Collection: ${colName.padEnd(25)} | Error: ${err.message}`);
      }
    }

    try {
      const masterCount = await admissionDb.collection('eligible_candidates').countDocuments();
      console.log(`- Master Collection: eligible_candidates | Count: ${masterCount}`);
    } catch (e) {}

    console.log(`\nTotal Source Eligible Documents in 13 Dept Collections: ${totalSourceDocs}`);

    console.log('\n================================================================');
    console.log('2. INSPECTING DESTINATION DATABASE (poe_rp_db) MARKS & RESULTS');
    console.log('================================================================');

    for (const code of deptCodes) {
      const marksColPlural = `can_exam_marks_${code.toLowerCase()}`;
      const marksColSingular = `can_exam_mark_${code.toLowerCase()}`;

      let pCount = 0;
      let sCount = 0;
      try { pCount = await poeRpDb.collection(marksColPlural).countDocuments(); } catch (e) {}
      try { sCount = await poeRpDb.collection(marksColSingular).countDocuments(); } catch (e) {}

      console.log(`- Department: ${code.padEnd(5)} | Plural (${marksColPlural}): ${pCount} | Singular (${marksColSingular}): ${sCount}`);
    }

    const evalCount = await poeRpDb.collection('candidate_evaluations').countDocuments();
    const resCount = await poeRpDb.collection('examination_results').countDocuments();
    console.log(`\nGlobal evaluations count (candidate_evaluations): ${evalCount}`);
    console.log(`Global results count (examination_results): ${resCount}`);

    // Print all existing evaluation scores
    const evals = await poeRpDb.collection('candidate_evaluations').find({}).toArray();
    console.log('\nCandidate Evaluations list:');
    evals.forEach(ev => {
      console.log(`  Candidate: ${ev.candidateAppId} | Dept: ${ev.departmentShortName || ev.departmentCode} | Score: ${ev.totalScore || ev.examinationScore150}/150 (${ev.convertedScore30}/30) | Verified: ${ev.verified} | isCleared: ${ev.isCleared}`);
    });

  } catch (err) {
    console.error('Inspection error:', err);
  } finally {
    process.exit(0);
  }
}

inspect();

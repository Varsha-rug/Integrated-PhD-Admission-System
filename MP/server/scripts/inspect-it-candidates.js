'use strict';

const dns = require('dns');
try {
  dns.setServers(['10.189.195.89', '8.8.8.8', '1.1.1.1']);
} catch (e) {}

const { getAdmissionDb } = require('../src/config/db');
const applicantService = require('../src/services/applicantService');

async function check() {
  console.log('=== INSPECTING IT CANDIDATES IN ADMISSION DB ===');
  const admDb = await getAdmissionDb();

  // 1. Direct query on eligible_candidates_it
  const directItDocs = await admDb.collection('eligible_candidates_it').find({}).toArray();
  console.log(`Direct eligible_candidates_it count: ${directItDocs.length}`);
  console.log('Sample documents from eligible_candidates_it:');
  directItDocs.slice(0, 10).forEach((d, idx) => {
    console.log(`  [${idx + 1}] app_id: ${d.app_id || d.candidateAppId}, dept_id: ${d.dept_id}, name: ${d.name}, dept: ${d.dept || d.department}, dept_code: ${d.dept_code || d.departmentCode}, eligibility: ${d.eligibility}`);
  });

  // 2. Direct query on master eligible_candidates with IT
  const masterItDocs = await admDb.collection('eligible_candidates').find({
    $or: [
      { dept_code: 'IT' },
      { dept_code: /IT/i },
      { dept: /information technology/i },
      { department: /information technology/i },
    ]
  }).toArray();
  console.log(`\nMaster eligible_candidates with IT count: ${masterItDocs.length}`);

  // 3. Service call: applicantService.getEligibleCandidates({ department: 'IT' })
  const serviceItResult = await applicantService.getEligibleCandidates({ department: 'IT' });
  console.log(`\nService getEligibleCandidates({ department: 'IT' }) returned: ${serviceItResult.count} records (total: ${serviceItResult.total})`);
  serviceItResult.records.forEach((r, idx) => {
    console.log(`  [${idx + 1}] app_id: ${r.app_id}, name: ${r.name}, dept_code: ${r.dept_code}`);
  });

  // 4. Service call: applicantService.getEligibleCandidates() (All departments)
  const serviceAllResult = await applicantService.getEligibleCandidates();
  const allItRecords = serviceAllResult.records.filter(r => r.dept_code === 'IT');
  console.log(`\nService getEligibleCandidates() (ALL) returned total: ${serviceAllResult.count}, with IT dept_code: ${allItRecords.length}`);

  // 5. Check if any IT candidates are being filtered out by isTestCandidateRecord
  let filteredCount = 0;
  for (const d of directItDocs) {
    const isTest = applicantService.isTestCandidateRecord ? applicantService.isTestCandidateRecord(d) : false;
    if (isTest) {
      filteredCount++;
      console.log(`  Filtered out as test: ${d.app_id} - ${d.name} (${d.mail_id || d.email})`);
    }
  }
  console.log(`Filtered out as test count: ${filteredCount}`);
}

check()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Error:', err);
    process.exit(1);
  });

const dns = require('dns');
try {
  dns.setServers(['8.8.8.8', '1.1.1.1']);
} catch (e) {}

const { getEligibleCandidates } = require('../src/services/applicantService');

async function test() {
  try {
    console.log('--- Testing getEligibleCandidates() ---');
    const res = await getEligibleCandidates();
    console.log('Result meta:', { count: res.count, total: res.total, filter: res.filter });
    console.log('Total candidates retrieved:', res.records.length);

    // Group by department
    const byDept = {};
    for (const r of res.records) {
      const code = r.dept_code || 'UNKNOWN';
      if (!byDept[code]) byDept[code] = [];
      byDept[code].push(`${r.app_id} (${r.name})`);
    }

    console.log('\nCandidates count by department:');
    for (const [dept, list] of Object.entries(byDept)) {
      console.log(`  ${dept}: ${list.length} candidate(s) -> ${list.join(', ')}`);
    }

    console.log('\nTesting individual department query: CE');
    const ceRes = await getEligibleCandidates({ department: 'CE' });
    console.log(`  CE records count: ${ceRes.records.length}`);
    ceRes.records.forEach(r => console.log(`    ${r.app_id} - ${r.name} (${r.dept_code})`));

    console.log('\nTesting individual department query: IT');
    const itRes = await getEligibleCandidates({ department: 'IT' });
    console.log(`  IT records count: ${itRes.records.length}`);
    itRes.records.forEach(r => console.log(`    ${r.app_id} - ${r.name} (${r.dept_code})`));

    console.log('\nTesting individual department query: CSE');
    const cseRes = await getEligibleCandidates({ department: 'CSE' });
    console.log(`  CSE records count: ${cseRes.records.length}`);
    cseRes.records.forEach(r => console.log(`    ${r.app_id} - ${r.name} (${r.dept_code})`));

  } catch (err) {
    console.error('Error during test:', err);
  } finally {
    process.exit(0);
  }
}

test();

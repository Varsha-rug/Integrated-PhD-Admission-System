const db = require('./config/db');
const scholarProfileController = require('./controllers/scholarProfileController');

// Test what supervisor_cse_2 sees
db.all(`SELECT * FROM scholars ORDER BY full_name ASC`, [], (err, rows) => {
    if (err) {
        console.error('Error fetching scholars:', err.message);
        return;
    }

    console.log('\n=== ALL SCHOLARS ===');
    rows.forEach(scholar => {
        console.log(`${scholar.username}: dept=${scholar.department}, guide=${scholar.guide_username}`);
    });

    console.log('\n=== SUPERVISOR_CSE_2 SCHOLARS ===');
    const supervisor_username = 'supervisor_cse_2';

    const scholars = (rows || []).map((scholar) => {
        const expectedGuide = scholarProfileController.assignGuideUsername(
            scholar.username,
            scholar.department,
            scholar.guide_username
        );

        return Object.assign({}, scholar, { guide_username: expectedGuide });
    }).filter((scholar) => scholar.guide_username === supervisor_username);

    scholars.forEach(scholar => {
        console.log(`${scholar.username}: dept=${scholar.department}, guide=${scholar.guide_username}`);
    });

    console.log(`\nTotal scholars for supervisor_cse_2: ${scholars.length}`);

    db.close();
});
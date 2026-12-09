const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('./database.db');

// Update scholar2 to have CSE department and correct guide
db.run(`UPDATE scholars SET department = 'CSE', guide_username = 'supervisor_cse_2' WHERE username = 'scholar2'`, function(err) {
    if (err) {
        console.error('Error updating scholar2:', err.message);
    } else {
        console.log('Updated scholar2: department=CSE, guide_username=supervisor_cse_2');
    }
});

// Also update users table
db.run(`UPDATE users SET department = 'CSE' WHERE username = 'scholar2'`, function(err) {
    if (err) {
        console.error('Error updating users table:', err.message);
    } else {
        console.log('Updated users table: scholar2 department=CSE');
    }
});

// Verify the changes
setTimeout(() => {
    db.get(`SELECT username, department, guide_username FROM scholars WHERE username = 'scholar2'`, (err, row) => {
        if (err) {
            console.error('Error querying:', err.message);
        } else {
            console.log('Current scholar2 data:', row);
        }
        db.close();
    });
}, 100);
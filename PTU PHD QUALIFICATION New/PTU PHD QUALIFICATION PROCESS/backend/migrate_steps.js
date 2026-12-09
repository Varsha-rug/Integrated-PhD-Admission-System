const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const dbPath = path.join(__dirname, 'database.db');
const db = new sqlite3.Database(dbPath);

const columns = [
    'ALTER TABLE scholars ADD COLUMN dc_date TEXT',
    'ALTER TABLE scholars ADD COLUMN dc_time TEXT',
    'ALTER TABLE scholars ADD COLUMN dc_venue TEXT',
    'ALTER TABLE scholars ADD COLUMN exam_date TEXT'
];

db.serialize(() => {
    columns.forEach(sql => {
        db.run(sql, (err) => {
            if (err) {
                if (err.message.includes('duplicate column name')) {
                    console.log('Column already exists, skipping...');
                } else {
                    console.error('Migration error:', err.message);
                }
            } else {
                console.log('Executed:', sql);
            }
        });
    });
});

setTimeout(() => {
    db.close();
    console.log('Migration complete');
}, 2000);

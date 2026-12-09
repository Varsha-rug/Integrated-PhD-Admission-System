const db = require('./config/db');

const scholarsCols = [
    "document_status TEXT DEFAULT 'None'",
    "qec_remark TEXT",
    "interview_status TEXT DEFAULT 'None'",
    "interview_marks_m1 REAL DEFAULT 0",
    "interview_marks_m2 REAL DEFAULT 0",
    "average_marks REAL DEFAULT 0",
    "dc_status TEXT DEFAULT 'None'",
    "coursework_status TEXT DEFAULT 'None'",
    "overall_status TEXT DEFAULT 'Initial'",
    "course_1 TEXT",
    "course_2 TEXT",
    "course_3 TEXT",
    "course_4 TEXT"
];

db.serialize(() => {
    scholarsCols.forEach(col => {
        db.run(`ALTER TABLE scholars ADD COLUMN ${col}`, (err) => {
            if (err) {
                if (err.message.includes("duplicate column name")) {
                    console.log(`Column already exists: ${col.split(' ')[0]}`);
                } else {
                    console.error(`Error adding column ${col}:`, err.message);
                }
            } else {
                console.log(`Added column: ${col}`);
            }
        });
    });
});

setTimeout(() => {
    console.log("Migration completed.");
    process.exit(0);
}, 2000);

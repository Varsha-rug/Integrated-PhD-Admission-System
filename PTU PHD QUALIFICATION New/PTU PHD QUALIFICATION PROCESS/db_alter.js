const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const dbPath = path.join(__dirname, 'backend', 'database.db');
const db = new sqlite3.Database(dbPath);

const cols = [
  "coursework_4_dept TEXT",
  "coursework_4_subject TEXT",
  "coursework_4_marks INTEGER",
  "coursework_4_grade TEXT"
];

db.serialize(() => {
  cols.forEach(col => {
    db.run(`ALTER TABLE document_submissions ADD COLUMN ${col}`, (err) => {
      if (err) {
        console.log(`Column ${col} already exists or error:`, err.message);
      } else {
        console.log(`Added column ${col}`);
      }
    });
  });
});

db.close();

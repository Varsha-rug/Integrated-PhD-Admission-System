const db = require('./config/db');

const cols = [
  "coursework_4_dept TEXT",
  "coursework_4_subject TEXT",
  "coursework_4_marks INTEGER",
  "coursework_4_grade TEXT"
];

cols.forEach(col => {
  db.run(`ALTER TABLE document_submissions ADD COLUMN ${col}`, (err) => {
    if (err) {
      console.log(`Column ${col} already exists or error:`, err.message);
    } else {
      console.log(`Added column ${col}`);
    }
  });
});

setTimeout(() => process.exit(0), 1000);

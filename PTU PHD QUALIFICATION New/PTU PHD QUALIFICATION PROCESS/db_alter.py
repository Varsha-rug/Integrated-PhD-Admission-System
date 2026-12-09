import sqlite3
import os

db_path = os.path.join(os.path.dirname(__file__), 'backend', 'database.db')
con = sqlite3.connect(db_path)
cur = con.cursor()

cols = [
    "coursework_4_dept TEXT",
    "coursework_4_subject TEXT",
    "coursework_4_marks INTEGER",
    "coursework_4_grade TEXT"
]

for col in cols:
    try:
        cur.execute(f"ALTER TABLE document_submissions ADD COLUMN {col}")
        print(f"Added column {col}")
    except Exception as e:
        print(f"Column {col} might already exist: {e}")

con.commit()
con.close()

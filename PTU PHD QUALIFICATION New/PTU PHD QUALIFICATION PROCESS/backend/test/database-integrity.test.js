const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const sqlite3 = require("sqlite3");

const databasePath = path.join(__dirname, "..", "database.db");
const backupDirectory = path.dirname(databasePath);
const backupPrefix = "database.db.pre-mongodb-migration-";
const backupPath = fs.existsSync(backupDirectory)
  ? fs
      .readdirSync(backupDirectory)
      .filter(
        (file) =>
          file.startsWith(backupPrefix) &&
          file.endsWith(".bak") &&
          fs.statSync(path.join(backupDirectory, file)).isFile()
      )
      .sort()
      .map((file) => path.join(backupDirectory, file))
      .at(-1)
  : null;

function inspectDatabase(filePath) {
  return new Promise((resolve, reject) => {
    const db = new sqlite3.Database(
      filePath,
      sqlite3.OPEN_READONLY,
      (openError) => {
        if (openError) return reject(openError);

        db.get("PRAGMA integrity_check", (integrityError, integrityRow) => {
          if (integrityError) {
            db.close(() => reject(integrityError));
            return;
          }

          db.all(
            "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
            (tablesError, tables) => {
              if (tablesError) {
                db.close(() => reject(tablesError));
                return;
              }

              const tableNames = tables.map(({ name }) => name);
              let totalRows = 0;
              let index = 0;

              function countNextTable() {
                if (index === tableNames.length) {
                  db.close((closeError) => {
                    if (closeError) return reject(closeError);
                    resolve({
                      integrity: integrityRow.integrity_check,
                      tableNames,
                      totalRows
                    });
                  });
                  return;
                }

                const tableName = tableNames[index++];
                const escapedName = tableName.replace(/"/g, '""');
                db.get(
                  `SELECT COUNT(*) AS count FROM "${escapedName}"`,
                  (countError, countRow) => {
                    if (countError) {
                      db.close(() => reject(countError));
                      return;
                    }
                    totalRows += countRow.count;
                    countNextTable();
                  }
                );
              }

              countNextTable();
            }
          );
        });
      }
    );
  });
}

test("application SQLite database is intact and contains core workflow data", async () => {
  assert.ok(fs.existsSync(databasePath), "application database must exist");

  const result = await inspectDatabase(databasePath);
  assert.equal(result.integrity, "ok");
  assert.ok(result.totalRows > 0, "existing application records must be preserved");
  for (const table of ["users", "scholars", "exam_confirmation", "rac_submissions"]) {
    assert.ok(result.tableNames.includes(table), `expected ${table} table`);
  }
});

test("a verified migration SQLite backup is present and independently intact", async () => {
  assert.ok(backupPath, "a pre-migration backup must be retained");
  assert.ok(fs.existsSync(backupPath), "pre-migration backup must exist");

  const backup = await inspectDatabase(backupPath);
  assert.equal(backup.integrity, "ok");
  assert.ok(backup.totalRows > 0, "backup must retain application records");
  assert.ok(backup.tableNames.includes("users"), "backup must retain user accounts");
});

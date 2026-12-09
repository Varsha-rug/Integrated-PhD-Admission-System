const {
  mapCachedEligibleCandidate,
  getConsolidatedDepartmentCode,
  normalizeEligibleCandidateDepartment
} = require("./eligible-candidates");

const DEMO_SCHOLAR_USERNAMES = Array.from(
  { length: 10 },
  (_, index) => `scholar${index + 1}`
);
const DEMO_REGISTRATION_NUMBERS = Array.from(
  { length: 10 },
  (_, index) => `REG-${String(index + 1).padStart(3, "0")}`
);

function runSql(database, sql, params = []) {
  return new Promise((resolve, reject) => {
    database.run(sql, params, function (error) {
      if (error) return reject(error);
      resolve(this);
    });
  });
}

function getAll(database, sql, params = []) {
  return new Promise((resolve, reject) => {
    database.all(sql, params, (error, rows) =>
      error ? reject(error) : resolve(rows)
    );
  });
}

function getOne(database, sql, params = []) {
  return new Promise((resolve, reject) => {
    database.get(sql, params, (error, row) =>
      error ? reject(error) : resolve(row)
    );
  });
}

function sanitizeUsernamePart(value) {
  return String(value || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function getProfilesFromRows(rows) {
  const distinctApplications = new Map();

  for (const row of rows) {
    const departmentCodeFromCollection = getConsolidatedDepartmentCode(
      row.source_collection
    );
    if (!departmentCodeFromCollection) continue;

    let document;
    try {
      document = JSON.parse(row.document_json);
    } catch (error) {
      throw new Error(
        `Could not parse cached candidate ${row.source_id} from ${row.source_collection}.`
      );
    }

    const candidate = mapCachedEligibleCandidate({
      ...row,
      department: departmentCodeFromCollection
    });
    const departmentApplicationId = String([
      document.regNo,
      document.dept_id,
      document.candidateId,
      candidate.registration_number
    ]
      .find((value) => value != null && String(value).trim())
    ).trim();
    const departmentCode = sanitizeUsernamePart(
      document.dept_code || departmentCodeFromCollection
    );
    if (!departmentCode) {
      throw new Error(
        `Candidate ${row.source_id} in ${row.source_collection} is missing its department code.`
      );
    }

    candidate.department = normalizeEligibleCandidateDepartment(
      departmentCodeFromCollection
    );
    const identity = [
      candidate.registration_number.toUpperCase(),
      departmentCode,
      departmentApplicationId.toUpperCase()
    ].join("|");
    const existing = distinctApplications.get(identity);
    if (existing && existing.full_name !== candidate.full_name) {
      throw new Error(
        `Conflicting names were found for application ${candidate.registration_number} / ${departmentApplicationId}.`
      );
    }

    distinctApplications.set(identity, {
      registration_number: candidate.registration_number,
      full_name: candidate.full_name,
      department: candidate.department,
      department_code: departmentCode,
      department_application_id: departmentApplicationId
    });
  }

  if (distinctApplications.size === 0) {
    throw new Error("No eligible candidates were found in the configured departments.");
  }

  const profilesByApplicationId = new Map();
  for (const profile of distinctApplications.values()) {
    const key = profile.registration_number.toUpperCase();
    const matches = profilesByApplicationId.get(key) || [];
    matches.push(profile);
    profilesByApplicationId.set(key, matches);
  }

  const profiles = [];
  for (const matches of profilesByApplicationId.values()) {
    for (const profile of matches) {
      const username =
        matches.length === 1
          ? profile.registration_number
          : [
              profile.registration_number,
              profile.department_code,
              profile.department_application_id
            ]
              .map(sanitizeUsernamePart)
              .join("__");
      profiles.push({ ...profile, username });
    }
  }

  const profileUsernames = new Set();
  for (const profile of profiles) {
    const normalizedUsername = profile.username.toUpperCase();
    if (profileUsernames.has(normalizedUsername)) {
      throw new Error(
        `Candidate profile username collision for application ${profile.registration_number}.`
      );
    }
    profileUsernames.add(normalizedUsername);
  }

  return profiles;
}

async function loadEligibleCandidateProfiles(database) {
  const rows = await getAll(
    database,
    `SELECT source_collection, source_id, department, document_json
     FROM eligible_candidates_cache
     WHERE LOWER(source_collection) GLOB 'consolidated_*'
       AND LOWER(source_collection) <> 'consolidated_collection'
     ORDER BY source_collection, source_id`
  );
  return getProfilesFromRows(rows || []);
}

async function removeDemoScholarAccounts(database) {
  const usernames = [
    ...DEMO_SCHOLAR_USERNAMES,
    ...DEMO_REGISTRATION_NUMBERS
  ];
  const usernamePlaceholders = usernames.map(() => "?").join(", ");
  const registrationPlaceholders = DEMO_REGISTRATION_NUMBERS.map(
    () => "?"
  ).join(", ");

  await runSql(
    database,
    `DELETE FROM users
     WHERE role = 'scholar' AND username IN (${usernamePlaceholders})`,
    usernames
  );
  await runSql(
    database,
    `DELETE FROM scholars
     WHERE username IN (${DEMO_SCHOLAR_USERNAMES.map(() => "?").join(", ")})
        OR registration_number IN (${registrationPlaceholders})`,
    [...DEMO_SCHOLAR_USERNAMES, ...DEMO_REGISTRATION_NUMBERS]
  );
}

async function syncEligibleCandidateAccounts(database, initialPassword = "ptu123") {
  const profiles = await loadEligibleCandidateProfiles(database);
  await runSql(database, "BEGIN IMMEDIATE");

  try {
    await removeDemoScholarAccounts(database);

    const profilesByRegistrationNumber = new Map();
    for (const profile of profiles) {
      const key = profile.registration_number.toUpperCase();
      const group = profilesByRegistrationNumber.get(key) || [];
      group.push(profile);
      profilesByRegistrationNumber.set(key, group);
    }

    for (const [registrationNumber, applicationProfiles] of profilesByRegistrationNumber) {
      const account = await getOne(
        database,
        "SELECT role FROM users WHERE UPPER(TRIM(username)) = ?",
        [registrationNumber]
      );
      if (account && account.role !== "scholar") {
        throw new Error(
          `Application ID ${registrationNumber} is already assigned to a non-scholar account.`
        );
      }

      const departments = new Set(
        applicationProfiles.map((profile) => profile.department)
      );
      const accountDepartment =
        departments.size === 1 ? applicationProfiles[0].department : null;
      const accountName = applicationProfiles[0].full_name;

      await runSql(
        database,
        `INSERT INTO users (username, password, role, department, full_name)
         VALUES (?, ?, 'scholar', ?, ?)
         ON CONFLICT(username) DO UPDATE SET
           role = 'scholar',
           department = excluded.department,
           full_name = excluded.full_name,
           password = CASE
             WHEN users.password IS NULL OR users.password = '' THEN excluded.password
             ELSE users.password
           END`,
        [
          applicationProfiles[0].registration_number,
          initialPassword,
          accountDepartment,
          accountName
        ]
      );
    }

    for (const profile of profiles) {
      await runSql(
        database,
        `INSERT INTO scholars
          (username, full_name, registration_number, department,
           department_application_id)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(username) DO UPDATE SET
           full_name = excluded.full_name,
           registration_number = excluded.registration_number,
           department = excluded.department,
           department_application_id = excluded.department_application_id`,
        [
          profile.username,
          profile.full_name,
          profile.registration_number,
          profile.department,
          profile.department_application_id
        ]
      );
    }

    await runSql(database, "COMMIT");
    return {
      accounts: profilesByRegistrationNumber.size,
      profiles: profiles.length
    };
  } catch (error) {
    try {
      await runSql(database, "ROLLBACK");
    } catch (rollbackError) {
      console.error("Could not roll back candidate account synchronization.");
    }
    throw error;
  }
}

module.exports = {
  getProfilesFromRows,
  loadEligibleCandidateProfiles,
  syncEligibleCandidateAccounts
};

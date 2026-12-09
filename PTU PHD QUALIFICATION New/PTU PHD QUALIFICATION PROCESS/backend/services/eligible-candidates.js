const DEPARTMENT_ALIASES = Object.freeze({
  CE: "CIVIL",
  CIVIL: "CIVIL",
  CHE: "CHEMICAL",
  CHEMICAL: "CHEMICAL",
  EI: "EIE",
  EIE: "EIE",
  ME: "MECHANICAL",
  MECHANICAL: "MECHANICAL"
});

function normalizeEligibleCandidateDepartment(department) {
  const normalized = String(department || "").trim().toUpperCase();
  return DEPARTMENT_ALIASES[normalized] || normalized;
}

function getConsolidatedDepartmentCode(sourceCollection) {
  const match = /^consolidated_(?!collection$)([a-z0-9_-]+)$/i.exec(
    String(sourceCollection || "")
  );
  return match ? match[1].toUpperCase() : null;
}

function mapCachedEligibleCandidate(row) {
  let document;
  try {
    document = JSON.parse(row.document_json);
  } catch (error) {
    throw new Error(
      `Could not parse cached candidate ${row.source_id} from ${row.source_collection}.`
    );
  }

  if (
    !document ||
    typeof document.name !== "string" ||
    !document.name.trim()
  ) {
    throw new Error(
      `Candidate ${row.source_id} in ${row.source_collection} must have a name and applicantId.`
    );
  }
  const applicationId =
    document.applicantId ?? document.applicationId ?? document.app_id;
  if (applicationId == null || !String(applicationId).trim()) {
    throw new Error(
      `Candidate ${row.source_id} in ${row.source_collection} must have a name and applicantId.`
    );
  }

  const departmentCode =
    getConsolidatedDepartmentCode(row.source_collection) || row.department;
  return {
    full_name: document.name.trim(),
    registration_number: String(applicationId).trim(),
    department: normalizeEligibleCandidateDepartment(departmentCode),
    is_eligible_candidate: true,
    is_hod_qualified: false
  };
}

function getEligibleCandidatesByDepartment(database, department, callback) {
  database.all(
    `SELECT source_collection, source_id, department, document_json
     FROM eligible_candidates_cache
     WHERE LOWER(source_collection) GLOB 'consolidated_*'
       AND LOWER(source_collection) <> 'consolidated_collection'`,
    [],
    (error, rows) => {
      if (error) return callback(error);
      try {
        const targetDepartment =
          normalizeEligibleCandidateDepartment(department);
        const candidates = (rows || [])
          .filter((row) => {
            const departmentCode = getConsolidatedDepartmentCode(
              row.source_collection
            );
            return (
              departmentCode &&
              normalizeEligibleCandidateDepartment(departmentCode) ===
                targetDepartment
            );
          })
          .map(mapCachedEligibleCandidate);
        database.all(
          `SELECT DISTINCT scholars.registration_number, scholars.department
           FROM rac_coursework_submissions submission
           JOIN scholars ON scholars.username = submission.scholar_username
           WHERE submission.status = 'QUALIFIED'`,
          [],
          (qualifiedError, qualifiedRows) => {
            if (qualifiedError) return callback(qualifiedError);
            const qualifiedIds = new Set((qualifiedRows || [])
              .filter(row =>
                normalizeEligibleCandidateDepartment(row.department) === targetDepartment
              )
              .map(row => String(row.registration_number || '').trim().toUpperCase())
              .filter(Boolean));
            candidates.forEach(candidate => {
              candidate.is_hod_qualified = qualifiedIds.has(
                candidate.registration_number.toUpperCase()
              );
            });
            callback(null, candidates);
          }
        );
      } catch (mappingError) {
        callback(mappingError);
      }
    }
  );
}

function findEligibleCandidateByIdentity(
  candidates,
  name,
  applicationId
) {
  const normalizedName = String(name || "").trim().toLocaleLowerCase();
  const normalizedId = String(applicationId || "").trim().toLocaleUpperCase();
  return candidates.find(
    (candidate) =>
      candidate.full_name.toLocaleLowerCase() === normalizedName &&
      candidate.registration_number.toLocaleUpperCase() === normalizedId
  );
}

function dedupeEligibleCandidates(candidates) {
  const seen = new Set();
  return candidates.filter(candidate => {
    const key = [
      normalizeEligibleCandidateDepartment(candidate.department),
      String(candidate.registration_number || '').trim().toUpperCase()
    ].join('|');
    if (!candidate.registration_number || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

module.exports = {
  dedupeEligibleCandidates,
  findEligibleCandidateByIdentity,
  getConsolidatedDepartmentCode,
  getEligibleCandidatesByDepartment,
  mapCachedEligibleCandidate,
  normalizeEligibleCandidateDepartment
};

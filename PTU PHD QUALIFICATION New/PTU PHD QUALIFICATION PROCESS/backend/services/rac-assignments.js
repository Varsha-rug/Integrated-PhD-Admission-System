const { normalizeFacultyName } = require("../data/faculty-identifiers");

function getRacAssignmentRole(row, assignedFacultyNames) {
  if (
    assignedFacultyNames.has(
      normalizeFacultyName(row.selected_parent_rac)
    )
  ) {
    return "Internal RAC Member";
  }
  if (
    assignedFacultyNames.has(
      normalizeFacultyName(row.selected_other_rac)
    )
  ) {
    return "External RAC Member";
  }
  return null;
}

module.exports = { getRacAssignmentRole };

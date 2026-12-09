const {
  facultyIdentifiers,
  findFacultyIdentifiersByDepartment,
  normalizeFacultyName
} = require('../data/faculty-identifiers');
const {
  facultySpecializations,
  normalizeDepartment
} = require('./rac-faculty');

function getFacultyEmailsForName(name, department) {
  const normalizedName = normalizeFacultyName(name);
  return facultyIdentifiers
    .filter(faculty =>
      (!department || normalizeDepartment(faculty.department) === normalizeDepartment(department)) &&
      [faculty.full_name, ...(faculty.aliases || [])]
        .some(candidate => normalizeFacultyName(candidate) === normalizedName)
    )
    .map(faculty => faculty.email.trim().toLowerCase())
    .filter((email, index, emails) => emails.indexOf(email) === index);
}

function getFacultyDepartmentsForName(name) {
  const normalizedName = normalizeFacultyName(name);
  const identifierDepartments = facultyIdentifiers
    .filter(faculty =>
      [faculty.full_name, ...(faculty.aliases || [])]
        .some(candidate => normalizeFacultyName(candidate) === normalizedName)
    )
    .map(faculty => faculty.department);
  const specializationDepartments = facultySpecializations
    .filter(faculty => normalizeFacultyName(faculty.full_name) === normalizedName)
    .map(faculty => faculty.department);
  return [...new Set([...identifierDepartments, ...specializationDepartments]
    .map(normalizeDepartment))];
}

function getMissingRacSignatureMembers(submission) {
  const members = [
    {
      role: 'Internal RAC Member',
      name: submission.selected_parent_rac,
      department: submission.supervisor_department
    },
    {
      role: 'External RAC Member',
      name: submission.selected_other_rac
    },
    {
      role: 'Research Supervisor',
      name: submission.supervisor_name,
      department: submission.supervisor_department
    }
  ];
  return members.filter(member =>
    !getFacultyEmailsForName(member.name, member.department).length
  );
}

function getRacSignatureStage(workflow, submission, supervisor, facultyEmail) {
  const email = String(facultyEmail || '').trim().toLowerCase();
  const department = normalizeDepartment(supervisor.department);
  const status = workflow.signature_status || workflow.status;
  const workflowSupervisor = workflow.workflow_supervisor_username || workflow.supervisor_username;
  const allowedDepartmentEmails = findFacultyIdentifiersByDepartment(supervisor.department)
    .map(faculty => faculty.email.trim().toLowerCase());
  if (!allowedDepartmentEmails.includes(email)) return null;
  if (!getFacultyEmailsForName(submission.selected_parent_rac, submission.supervisor_department).length ||
      !getFacultyEmailsForName(submission.selected_other_rac).length ||
      !getFacultyEmailsForName(submission.supervisor_name, submission.supervisor_department).length) {
    return null;
  }

  if (status === 'PENDING_INTERNAL' &&
      department === normalizeDepartment(submission.supervisor_department) &&
      getFacultyEmailsForName(submission.selected_parent_rac, submission.supervisor_department).includes(email)) {
    return { status, role: 'Internal RAC Member', email };
  }

  if (status === 'PENDING_EXTERNAL' &&
      getFacultyEmailsForName(submission.selected_other_rac).includes(email)) {
    return { status, role: 'External RAC Member', email };
  }

  if (status === 'PENDING_SUPERVISOR' &&
      supervisor.username === workflowSupervisor &&
      getFacultyEmailsForName(submission.supervisor_name, submission.supervisor_department).includes(email)) {
    return { status, role: 'Research Supervisor', email };
  }

  return null;
}

module.exports = {
  getFacultyEmailsForName,
  getFacultyDepartmentsForName,
  getMissingRacSignatureMembers,
  getRacSignatureStage
};

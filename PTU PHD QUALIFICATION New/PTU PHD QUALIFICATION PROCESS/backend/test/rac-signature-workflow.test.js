const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  getFacultyEmailsForName,
  getFacultyDepartmentsForName,
  getMissingRacSignatureMembers,
  getRacSignatureStage
} = require('../services/rac-signature-workflow');

const workflow = {
  internal_emails: JSON.stringify(['anbarasims@ptuniv.edu.in', 'vgeetha@ptuniv.edu.in']),
  external_emails: JSON.stringify(['eilavarasan@ptuniv.edu.in', 'hod.cse@ptuniv.edu.in']),
  supervisor_emails: JSON.stringify(['anbarasims@ptuniv.edu.in', 'vgeetha@ptuniv.edu.in']),
  signature_status: 'PENDING_INTERNAL',
  workflow_supervisor_username: 'supervisor_it'
};

const submission = {
  supervisor_department: 'IT',
  selected_parent_rac: 'Dr. M. S. Anbarasi',
  selected_other_rac: 'Dr. E. Ilavarasan',
  supervisor_name: 'Dr. V. Geetha'
};

test('faculty name resolves to the configured email IDs in its department', () => {
  assert.deepEqual(
    getFacultyEmailsForName('Dr. M. S. Anbarasi', 'IT'),
    ['anbarasims@ptuniv.edu.in']
  );
});

test('Gerald Moses and Mahadevan resolve to their PTU email IDs', () => {
  assert.deepEqual(
    getFacultyEmailsForName('Dr. G. Gerald Moses', 'CIVIL'),
    ['ggeraldmoses@ptuniv.edu.in']
  );
  assert.deepEqual(
    getFacultyEmailsForName('Dr. K. Mahadevan', 'MECHANICAL'),
    ['mahadevan@ptuniv.edu.in']
  );
});

test('Santhi Baskaran name variant resolves to the configured PTU email ID', () => {
  assert.deepEqual(
    getFacultyEmailsForName('Dr. Santhi Baskaran', 'IT'),
    ['santhibaskaran@ptuniv.edu.in']
  );
});

test('selected RAC member names resolve to their configured departments', () => {
  assert.deepEqual(getFacultyDepartmentsForName('Dr. M. S. Anbarasi'), ['IT']);
  assert.deepEqual(getFacultyDepartmentsForName('Dr. E. Ilavarasan'), ['CSE']);
});

test('unmapped RAC signers are reported by name and role', () => {
  assert.deepEqual(
    getMissingRacSignatureMembers({
      selected_parent_rac: 'Dr. T. Coumaressin',
      selected_other_rac: 'Dr. E. Ilavarasan',
      supervisor_name: 'Dr. K. Mahadevan',
      supervisor_department: 'MECHANICAL'
    }),
    [{
      role: 'Internal RAC Member',
      name: 'Dr. T. Coumaressin',
      department: 'MECHANICAL'
    }]
  );
});

test('an internal department PTU ID can sign the first approval stage', () => {
  const stage = getRacSignatureStage(
    workflow,
    submission,
    { username: 'supervisor_it', department: 'IT' },
    'anbarasims@ptuniv.edu.in'
  );

  assert.equal(stage.role, 'Internal RAC Member');
  assert.equal(getRacSignatureStage(
    workflow,
    submission,
    { username: 'supervisor_it', department: 'IT' },
    'vgeetha@ptuniv.edu.in'
  ), null);
});

test('only the selected internal member receives the scholar assignment', () => {
  const secondSubmission = {
    ...submission,
    selected_parent_rac: 'Dr. S. Kanmani'
  };
  assert.equal(getRacSignatureStage(
    workflow,
    secondSubmission,
    { username: 'supervisor_it', department: 'IT' },
    'kanmani@ptuniv.edu.in'
  ).role, 'Internal RAC Member');
  assert.equal(getRacSignatureStage(
    workflow,
    secondSubmission,
    { username: 'supervisor_it', department: 'IT' },
    'anbarasims@ptuniv.edu.in'
  ), null);
});

test('external member can sign only after internal approval from the member department', () => {
  const externalStage = { ...workflow, signature_status: 'PENDING_EXTERNAL' };
  assert.equal(getRacSignatureStage(
    externalStage,
    submission,
    { username: 'supervisor_cse', department: 'CSE' },
    'eilavarasan@ptuniv.edu.in'
  ).role, 'External RAC Member');
  assert.equal(getRacSignatureStage(
    externalStage,
    submission,
    { username: 'supervisor_it', department: 'IT' },
    'eilavarasan@ptuniv.edu.in'
  ), null);
  assert.equal(getRacSignatureStage(
    externalStage,
    submission,
    { username: 'supervisor_cse', department: 'CSE' },
    'anbarasims@ptuniv.edu.in'
  ), null);
});

test('only the originating supervisor can sign the final approval stage', () => {
  const supervisorStage = { ...workflow, signature_status: 'PENDING_SUPERVISOR' };
  assert.equal(getRacSignatureStage(
    supervisorStage,
    submission,
    { username: 'supervisor_it', department: 'IT' },
    'vgeetha@ptuniv.edu.in'
  ).role, 'Research Supervisor');
  assert.equal(getRacSignatureStage(
    supervisorStage,
    submission,
    { username: 'supervisor_it_1', department: 'IT' },
    'vgeetha@ptuniv.edu.in'
  ), null);
  assert.equal(getRacSignatureStage(
    supervisorStage,
    submission,
    { username: 'supervisor_it', department: 'IT' },
    'anbarasims@ptuniv.edu.in'
  ), null);
});

test('supervisor signature completion hands off to the Research Director, not another faculty signer', () => {
  const directorStage = { ...workflow, signature_status: 'PENDING_DIRECTOR' };
  assert.equal(getRacSignatureStage(
    directorStage,
    submission,
    { username: 'supervisor_it', department: 'IT' },
    'vgeetha@ptuniv.edu.in'
  ), null);
});

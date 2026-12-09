const stages = Object.freeze({
  supervisor: Object.freeze({
    pendingStatus: 'PENDING_SUPERVISOR_REVIEW',
    approvedStatus: 'PENDING_DEPARTMENT_SCRUTINY',
    notesColumn: 'supervisor_notes',
    reviewedAtColumn: null,
    reviewedByColumn: null
  }),
  department_scrutinizer: Object.freeze({
    pendingStatus: 'PENDING_DEPARTMENT_SCRUTINY',
    approvedStatus: 'PENDING_HOD_REVIEW',
    notesColumn: 'scrutinizer_notes',
    reviewedAtColumn: 'scrutinizer_reviewed_at',
    reviewedByColumn: 'scrutinizer_reviewed_by'
  }),
  department_hod: Object.freeze({
    pendingStatus: 'PENDING_HOD_REVIEW',
    approvedStatus: 'QUALIFIED',
    notesColumn: 'hod_notes',
    reviewedAtColumn: 'hod_reviewed_at',
    reviewedByColumn: 'hod_reviewed_by'
  })
});

function getCourseworkReviewStage(role) {
  return stages[role] || null;
}

function getCourseworkReviewTransition(role, decision) {
  const stage = getCourseworkReviewStage(role);
  if (!stage || !['APPROVED', 'REVISION_REQUESTED'].includes(decision)) return null;
  return {
    ...stage,
    nextStatus: decision === 'APPROVED' ? stage.approvedStatus : 'REVISION_REQUESTED'
  };
}

module.exports = {
  getCourseworkReviewStage,
  getCourseworkReviewTransition
};

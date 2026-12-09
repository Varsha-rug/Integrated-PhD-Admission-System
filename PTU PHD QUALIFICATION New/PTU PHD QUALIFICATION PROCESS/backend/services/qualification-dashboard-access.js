function getQualificationDashboardAccess(reviewer) {
  if (!reviewer) return null;
  if (reviewer.role === 'scholar') {
    return { scholarUsername: reviewer.username };
  }
  if (reviewer.role === 'research_director') {
    return {};
  }
  if (reviewer.department) {
    return { department: reviewer.department };
  }
  return null;
}

module.exports = { getQualificationDashboardAccess };

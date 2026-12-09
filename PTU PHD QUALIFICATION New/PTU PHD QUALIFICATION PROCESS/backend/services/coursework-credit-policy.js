function isValidCourseworkCreditTotal(totalCredits) {
  const total = Number(totalCredits);
  return Number.isFinite(total) && total >= 15 && total <= 17;
}

module.exports = { isValidCourseworkCreditTotal };

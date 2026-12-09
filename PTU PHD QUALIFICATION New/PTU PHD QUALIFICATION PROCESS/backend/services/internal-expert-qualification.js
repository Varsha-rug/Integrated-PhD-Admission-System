function getInternalExpertQualification(firstMark, secondMark) {
  const marks = [firstMark, secondMark].map(Number);
  if (marks.some(mark => !Number.isFinite(mark) || mark < 0 || mark > 100)) {
    throw new RangeError('Internal expert marks must be between 0 and 100.');
  }

  const rawAverage = (marks[0] + marks[1]) / 2;
  const average = Number(rawAverage.toFixed(2));
  const qualified = rawAverage >= 65;
  return {
    average,
    qualified,
    overallStatus: qualified ? 'Eligible for Interview' : 'Present Again',
    interviewStatus: qualified ? 'Completed' : 'Re-evaluation Required'
  };
}

module.exports = { getInternalExpertQualification };

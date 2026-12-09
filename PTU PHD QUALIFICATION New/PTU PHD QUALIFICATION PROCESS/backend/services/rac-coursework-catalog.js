const RAC_COURSEWORK_TOPICS = Object.freeze([
  { topic: 'Fundamentals and Principles', credits: 4 },
  { topic: 'Advanced Concepts', credits: 4 },
  { topic: 'Modeling and Simulation', credits: 3 },
  { topic: 'Design and Applications', credits: 4 },
  { topic: 'Experimental Methods', credits: 3 },
  { topic: 'Control and Optimization', credits: 4 },
  { topic: 'Emerging Technologies', credits: 3 },
  { topic: 'Advanced Laboratory', credits: 4 },
  { topic: 'Research Methodology', credits: 3 },
  { topic: 'Special Topics', credits: 4 }
]);

function getRacCourseworkTopics() {
  return RAC_COURSEWORK_TOPICS.map(course => ({ ...course }));
}

module.exports = { getRacCourseworkTopics };

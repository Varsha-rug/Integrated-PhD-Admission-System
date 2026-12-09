const facultySpecializations = require("../data/faculty-specializations");
const {
  facultyIdentifiers,
  normalizeFacultyName
} = require("../data/faculty-identifiers");

const researchAreaKeywords = {
  "artificial intelligence": [
    "machine learning", "deep learning", "neural network", "fuzzy logic",
    "natural language processing", "language technologies", "data mining",
    "bot detection", "intelligent systems"
  ],
  "machine learning": [
    "machine learning", "deep learning", "neural network", "fuzzy logic",
    "data mining", "bot detection", "intelligent systems"
  ],
  "data science": [
    "data analysis", "data analytics", "data mining", "big data",
    "business intelligence", "statistical", "machine learning"
  ],
  "cyber security": [
    "security", "cyber", "information security", "security solutions",
    "iot security", "network security"
  ],
  "internet of things": [
    "internet of things", "iot", "embedded", "sensor network",
    "microcontroller", "wireless"
  ],
  "computer networks": [
    "computer networks", "wireless networks", "optical networks",
    "communication networks", "distributed computing", "mobile ad hoc",
    "networked control"
  ],
  "database systems": [
    "database", "data management", "big data", "data mining",
    "business intelligence", "complex event processing"
  ],
  "software engineering": [
    "software engineering", "software repositories", "algorithms",
    "compilers", "language technologies", "distributed computing"
  ],
  "cloud computing": [
    "cloud computing", "distributed computing", "big data",
    "complex event processing", "internet of things"
  ],
  "digital signal processing": [
    "signal processing", "statistical signal", "image processing",
    "error control algorithms", "wavelet", "communication"
  ],
  "vlsi design": ["vlsi", "integrated circuits", "electronic circuits", "embedded"],
  "embedded systems": [
    "embedded", "microcontroller", "microcontrollers", "electronic circuits",
    "vlsi", "industrial automation"
  ],
  "communication systems": [
    "communication", "wireless", "optical communication", "rf",
    "microwave", "antenna", "mimo", "photonics"
  ],
  "power systems": [
    "power system", "power quality", "power market", "smart grid",
    "load frequency", "electrical insulation", "renewable energy"
  ],
  "power electronics": [
    "power electronics", "electric drives", "electrical machines",
    "microcontrollers in power", "renewable energy"
  ],
  "electrical machines": [
    "electrical machines", "special electrical machines", "electric drives",
    "power electronics"
  ],
  "smart grid technology": [
    "smart grid", "power system", "energy markets", "renewable energy",
    "power quality", "iot"
  ],
  "industrial instrumentation": [
    "instrumentation", "process control", "industrial electronics",
    "data acquisition", "transducers", "sensors", "virtual instrumentation"
  ],
  "control systems": [
    "control systems", "process control", "control theory", "controllers",
    "industrial automation", "power system control", "networked control"
  ],
  "process automation": [
    "process automation", "industrial automation", "process control",
    "instrumentation", "control systems"
  ],
  robotics: [
    "robotics", "automation", "control systems", "embedded",
    "manufacturing", "mechatronics"
  ],
  automation: [
    "automation", "process control", "industrial control", "embedded",
    "manufacturing"
  ],
  "intelligent manufacturing": [
    "manufacturing", "automation", "machine learning", "optimization",
    "industrial materials", "advanced machining"
  ],
  "thermal engineering": [
    "thermal engineering", "heat transfer", "heat exchangers",
    "fluid mechanics", "energy systems", "internal combustion"
  ],
  manufacturing: [
    "manufacturing", "machining", "metal cutting", "production engineering",
    "material processing", "product design"
  ],
  "design engineering": [
    "engineering design", "product design", "computer-aided design",
    "stress analysis", "finite element", "solid mechanics"
  ],
  "industrial engineering": [
    "industrial engineering", "optimization", "production engineering",
    "manufacturing", "industrial automation"
  ],
  "structural engineering": [
    "structural engineering", "concrete", "composite structures",
    "construction materials", "earthquake"
  ],
  "geotechnical engineering": [
    "geotechnical", "soil mechanics", "foundation engineering"
  ],
  "transportation engineering": [
    "transportation", "traffic", "pavement"
  ],
  "environmental engineering": [
    "environmental engineering", "wastewater", "water quality",
    "air pollution", "solid waste", "industrial waste", "water resources"
  ],
  "process engineering": [
    "process engineering", "process modeling", "process design",
    "separation processes", "process thermodynamics"
  ],
  "reaction engineering": [
    "reaction engineering", "chemical reaction", "catalysis", "kinetics",
    "process thermodynamics"
  ],
  "petrochemical technology": [
    "petroleum", "petrochemical", "petrochemicals", "chemical engineering"
  ],
  "environmental process engineering": [
    "environmental engineering", "process engineering", "wastewater",
    "water quality", "separation processes"
  ]
};

const relatedResearchKeywords = {
  "artificial intelligence": ["machine learning", "neural networks", "data mining"],
  "machine learning": ["artificial intelligence", "neural networks", "data mining", "optimization"],
  "data science": ["data mining", "big data", "business intelligence", "statistical", "machine learning"],
  "cyber security": ["computer networks", "wireless networks", "internet of things", "distributed computing", "embedded"],
  "internet of things": ["embedded", "sensor networks", "wireless networks", "microcontrollers", "industrial automation", "computer networks", "optical networks"],
  "computer networks": ["wireless networks", "optical networks", "mobile ad hoc", "distributed computing", "internet of things", "sensor networks", "social network"],
  "database systems": ["data mining", "big data", "business intelligence", "complex event processing", "software engineering", "software repositories", "algorithms", "compilers"],
  "software engineering": ["algorithms", "compilers", "distributed computing", "software repositories", "database"],
  "cloud computing": ["distributed computing", "big data", "internet of things", "computer networks", "machine learning"],
  "digital signal processing": ["image processing", "communication", "wavelet", "statistical signal"],
  "vlsi design": ["embedded", "electronic circuits", "industrial electronics", "signal processing"],
  "embedded systems": ["microcontrollers", "vlsi", "electronic circuits", "sensors", "internet of things", "industrial automation", "industrial electronics", "data acquisition", "electronic instrumentation"],
  "communication systems": ["wireless", "optical communication", "rf", "microwave", "antenna", "signal processing", "photonics"],
  "power systems": ["power electronics", "smart grid", "renewable energy", "electrical machines", "control systems", "energy markets", "high voltage", "energy systems", "industrial automation", "embedded", "instrumentation engineering"],
  "power electronics": ["electric drives", "electrical machines", "renewable energy", "control systems", "embedded", "high voltage", "industrial electronics", "industrial automation"],
  "electrical machines": ["power electronics", "electric drives", "power systems", "control systems", "industrial automation", "embedded systems"],
  "smart grid technology": ["power systems", "power quality", "renewable energy", "energy markets", "power electronics", "internet of things", "control systems", "instrumentation engineering", "industrial automation"],
  "industrial instrumentation": ["sensors", "process control", "control systems", "process automation", "industrial electronics", "data acquisition", "embedded", "wireless networks"],
  "control systems": ["process control", "controllers", "industrial automation", "power system control", "control theory", "fuzzy logic", "instrumentation", "embedded"],
  "process automation": ["process control", "industrial automation", "instrumentation", "control systems", "sensors", "embedded", "data acquisition"],
  robotics: ["automation", "control systems", "embedded", "manufacturing", "mechatronics", "sensors", "engineering design"],
  automation: ["industrial automation", "process control", "embedded", "manufacturing", "control systems", "robotics"],
  "intelligent manufacturing": ["manufacturing", "automation", "optimization", "industrial materials", "advanced machining", "production engineering"],
  "thermal engineering": ["heat transfer", "heat exchangers", "fluid mechanics", "energy systems", "internal combustion", "alternative fuels", "renewable energy"],
  manufacturing: ["machining", "metal cutting", "production engineering", "material processing", "product design", "industrial automation", "materials"],
  "design engineering": ["engineering design", "product design", "computer-aided design", "stress analysis", "finite element", "solid mechanics", "vibration", "kinematics", "structural engineering", "embedded systems", "composite materials"],
  "industrial engineering": ["optimization", "production engineering", "manufacturing", "industrial automation", "product design", "process automation"],
  "structural engineering": ["concrete", "composite structures", "construction materials", "earthquake", "stress analysis", "finite element", "solid mechanics", "engineering design", "composite materials"],
  "geotechnical engineering": ["soil mechanics", "foundation engineering", "solid mechanics", "construction materials", "structural engineering", "engineering design", "composite materials"],
  "transportation engineering": ["traffic", "pavement", "construction materials", "structural engineering", "transportation", "engineering design", "manufacturing engineering", "solid mechanics", "geotechnical"],
  "environmental engineering": ["wastewater", "water quality", "air pollution", "solid waste", "industrial waste", "water resources", "separation processes", "process control"],
  "process engineering": ["process modeling", "process design", "separation processes", "process thermodynamics", "fluid mechanics", "optimization", "process control", "industrial automation"],
  "reaction engineering": ["chemical reaction", "catalysis", "kinetics", "process thermodynamics", "process modeling", "biochemical engineering", "internal combustion", "alternate fuels", "biofuels", "process control"],
  "petrochemical technology": ["petroleum", "petrochemicals", "chemical engineering", "process engineering", "process modeling", "alternative fuels", "alternate fuels", "thermal engineering", "internal combustion", "energy systems"],
  "environmental process engineering": ["environmental engineering", "wastewater", "water quality", "separation processes", "water resources", "industrial waste", "process control", "process automation"]
};

function normalizeDepartment(department) {
  return String(department || "").trim().toUpperCase();
}

function normalizeText(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function getResearchKeywords(broadArea) {
  const normalizedArea = normalizeText(broadArea);
  return researchAreaKeywords[normalizedArea] || [normalizedArea];
}

function facultyMatchesResearchArea(member, broadArea) {
  const specialization = normalizeText(member.specialization);
  return getResearchKeywords(broadArea).some((keyword) =>
    specialization.includes(normalizeText(keyword))
  );
}

function facultyMatchesKeywords(member, keywords) {
  const specialization = normalizeText(member.specialization);
  return keywords.some((keyword) =>
    specialization.includes(normalizeText(keyword))
  );
}

function hasDepartmentFacultyEmail(member) {
  const name = normalizeFacultyName(member.full_name);
  const department = normalizeDepartment(member.department);
  return facultyIdentifiers.some(faculty =>
    normalizeDepartment(faculty.department) === department &&
    [faculty.full_name, ...(faculty.aliases || [])]
      .some(candidate => normalizeFacultyName(candidate) === name)
  );
}

function addRelatedFacultyToMinimum(primaryFaculty, fallbackFaculty, minimum) {
  const selected = primaryFaculty.map((member) => ({
    ...member,
    match_type: "direct"
  }));
  const selectedNames = new Set(selected.map((member) => member.full_name));

  for (const member of fallbackFaculty) {
    if (selected.length >= minimum) break;
    if (selectedNames.has(member.full_name)) continue;
    selectedNames.add(member.full_name);
    selected.push({ ...member, match_type: "related" });
  }

  return selected;
}

function getQualifiedRacFaculty(department, broadArea) {
  const homeDepartment = normalizeDepartment(department);
  const emailConfiguredFaculty = facultySpecializations.filter(hasDepartmentFacultyEmail);
  const primaryFaculty = emailConfiguredFaculty.filter(member =>
    facultyMatchesResearchArea(member, broadArea)
  );
  const relatedKeywords =
    relatedResearchKeywords[normalizeText(broadArea)] || [];
  const relatedFaculty = emailConfiguredFaculty.filter(member =>
    facultyMatchesKeywords(member, relatedKeywords)
  );
  const isMechatronicsProgram = homeDepartment === "MECHATRONICS";
  const parentDepartments = isMechatronicsProgram
    ? new Set(["MECHATRONICS", "MECHANICAL", "EIE", "ECE"])
    : new Set([homeDepartment]);
  const parentPrimary = primaryFaculty.filter(
    (member) => parentDepartments.has(normalizeDepartment(member.department))
  );
  const otherPrimary = primaryFaculty.filter(
    (member) => !parentDepartments.has(normalizeDepartment(member.department))
  );
  const parentRelated = relatedFaculty.filter(
    (member) => parentDepartments.has(normalizeDepartment(member.department))
  );
  const otherRelated = relatedFaculty.filter(
    (member) => !parentDepartments.has(normalizeDepartment(member.department))
  );

  return {
    parentFaculty: addRelatedFacultyToMinimum(parentPrimary, parentRelated, 3),
    otherFaculty: addRelatedFacultyToMinimum(otherPrimary, otherRelated, 3)
  };
}

module.exports = {
  facultySpecializations,
  facultyMatchesResearchArea,
  getQualifiedRacFaculty,
  relatedResearchKeywords,
  normalizeDepartment,
  normalizeText
};

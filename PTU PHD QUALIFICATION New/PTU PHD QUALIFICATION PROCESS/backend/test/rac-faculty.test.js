const assert = require("node:assert/strict");
const { test } = require("node:test");
const {
  facultySpecializations,
  getQualifiedRacFaculty,
  normalizeDepartment
} = require("../services/rac-faculty");

test("IT artificial intelligence options require matching specializations in both groups", () => {
  const { parentFaculty, otherFaculty } = getQualifiedRacFaculty(
    "IT",
    "Artificial Intelligence"
  );

  assert.ok(parentFaculty.length >= 3);
  assert.ok(otherFaculty.length >= 3);
  assert.ok(parentFaculty.every((member) => member.department === "IT"));
  assert.ok(otherFaculty.every((member) => member.department !== "IT"));
  assert.ok(
    [...parentFaculty, ...otherFaculty].every((member) =>
      /machine learning|deep learning|data mining|natural language processing|neural networks|fuzzy logic|bot detection|language technologies|intelligent systems/i.test(
        member.specialization
      )
    )
  );
});

test("faculty without supplied specializations are not eligible for RAC matching", () => {
  assert.ok(
    facultySpecializations.every(
      (member) =>
        typeof member.specialization === "string" &&
        member.specialization.trim().length > 0
    )
  );
  assert.ok(
    !facultySpecializations.some((member) =>
      /needs verification/i.test(member.specialization)
    )
  );
});

test("RAC options exclude faculty without a configured PTU email ID", () => {
  for (const department of ["MECHANICAL", "CIVIL"]) {
    const { parentFaculty, otherFaculty } = getQualifiedRacFaculty(
      department,
      department === "MECHANICAL" ? "Thermal Engineering" : "Structural Engineering"
    );
    assert.ok(
      ![...parentFaculty, ...otherFaculty].some(member =>
        ["Dr. T. Coumaressin", "Dr. A. Thiagarajan"].includes(member.full_name)
      )
    );
  }
});

test("department matching ignores case and surrounding whitespace", () => {
  const { parentFaculty, otherFaculty } = getQualifiedRacFaculty(
    " it ",
    "Machine Learning"
  );

  assert.ok(parentFaculty.length > 0);
  assert.ok(parentFaculty.every((member) => normalizeDepartment(member.department) === "IT"));
  assert.ok(otherFaculty.every((member) => normalizeDepartment(member.department) !== "IT"));
});

test("a specialty from the wrong department cannot be selected as a parent member", () => {
  const { parentFaculty } = getQualifiedRacFaculty("IT", "Artificial Intelligence");
  assert.ok(parentFaculty.every((member) => member.department === "IT"));
  assert.ok(!parentFaculty.some((member) => member.full_name === "Dr. K. Sathiyamurthy"));
});

test("IT cybersecurity adds explicitly related specialties to reach three per group", () => {
  const { parentFaculty, otherFaculty } = getQualifiedRacFaculty(
    "IT",
    "Cyber Security"
  );

  assert.ok(parentFaculty.length >= 3);
  assert.ok(otherFaculty.length >= 3);
  assert.ok(parentFaculty.some((member) => member.match_type === "related"));
  assert.ok(otherFaculty.some((member) => member.match_type === "related"));
  assert.ok(
    [...parentFaculty, ...otherFaculty].every((member) =>
      ["direct", "related"].includes(member.match_type)
    )
  );
});

test("related RAC faculty are added only to groups with fewer than three direct matches", () => {
  const { parentFaculty, otherFaculty } = getQualifiedRacFaculty(
    "IT",
    "Artificial Intelligence"
  );

  assert.ok(parentFaculty.length >= 3);
  assert.ok(otherFaculty.length >= 3);
  assert.ok(parentFaculty.every((member) => member.match_type === "direct"));
  assert.ok(otherFaculty.every((member) => member.match_type === "direct"));
});

test("configured RAC areas have three mappable nominees or are identified as unavailable", () => {
  const researchAreas = {
    IT: ["Artificial Intelligence", "Machine Learning", "Data Science", "Cyber Security", "Internet of Things"],
    CSE: ["Artificial Intelligence", "Computer Networks", "Database Systems", "Software Engineering", "Cloud Computing"],
    ECE: ["Digital Signal Processing", "VLSI Design", "Embedded Systems", "Communication Systems"],
    EEE: ["Power Systems", "Power Electronics", "Electrical Machines", "Smart Grid Technology"],
    EIE: ["Industrial Instrumentation", "Control Systems", "Embedded Systems", "Process Automation"],
    MECHATRONICS: ["Robotics", "Automation", "Embedded Systems", "Intelligent Manufacturing"],
    MECHANICAL: ["Thermal Engineering", "Manufacturing", "Design Engineering", "Industrial Engineering"],
    CIVIL: ["Structural Engineering", "Geotechnical Engineering", "Transportation Engineering", "Environmental Engineering"],
    CHEMICAL: ["Process Engineering", "Reaction Engineering", "Petrochemical Technology", "Environmental Process Engineering"]
  };

  const unavailableAreas = [];
  for (const [department, areas] of Object.entries(researchAreas)) {
    for (const area of areas) {
      const { parentFaculty, otherFaculty } = getQualifiedRacFaculty(department, area);
      if (parentFaculty.length < 3 || otherFaculty.length < 3) {
        unavailableAreas.push(`${department} / ${area}`);
        continue;
      }
      assert.ok(
        [...parentFaculty, ...otherFaculty].every(member =>
          !["Dr. T. Coumaressin", "Dr. A. Thiagarajan"].includes(member.full_name)
        ),
        `${department} / ${area} includes a faculty member without a configured PTU email ID`
      );
    }
  }
  assert.deepEqual(unavailableAreas, ["MECHANICAL / Thermal Engineering"]);
});

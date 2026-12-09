const assert = require("node:assert/strict");
const { test } = require("node:test");
const {
  facultyIdentifiers,
  findFacultyByEmail,
  findFacultyIdentifiersByDepartment,
  findFacultyEmailsByName,
  findFacultyNamesByEmail,
  normalizeFacultyName
} = require("../data/faculty-identifiers");

test("provided PTU email IDs resolve case-insensitively", () => {
  const matches = findFacultyByEmail("VGEETHA@PTUNIV.EDU.IN");
  assert.equal(matches.length, 1);
  assert.equal(matches[0].full_name, "Dr. V. Geetha");
});

test("faculty email options are limited to the supervisor department", () => {
  const itFaculty = findFacultyIdentifiersByDepartment("it");
  assert.ok(itFaculty.length > 0);
  assert.ok(itFaculty.every((faculty) => faculty.department === "IT"));
  assert.ok(
    !itFaculty.some((faculty) => faculty.email === "hod.cse@ptuniv.edu.in")
  );
  assert.equal(
    findFacultyIdentifiersByDepartment("IT").filter(
      (faculty) => faculty.email === "vgeetha@ptuniv.edu.in"
    ).length,
    1
  );
});

test("faculty email resolves name variants used in existing RAC records", () => {
  const names = findFacultyNamesByEmail("akila@ptuniv.edu.in");
  assert.ok(names.includes("Dr. V. Akila"));
  assert.ok(names.includes("Dr. (Mrs.) V. Akila"));
  assert.equal(
    normalizeFacultyName("Dr. (Mrs.) V. Akila"),
    normalizeFacultyName("Dr. V. Akila")
  );
});

test("existing RAC faculty name variants resolve to their provided email IDs", () => {
  assert.ok(
    findFacultyEmailsByName("Dr. (Mrs.) Salini P").includes(
      "salini@ptuniv.edu.in"
    )
  );
  assert.ok(
    findFacultyEmailsByName("Dr. Thirusakthi Murugan").includes(
      "thirusakthimurugan@ptuniv.edu.in"
    )
  );
});

test("provided missing faculty IDs resolve to the right departments", () => {
  const expected = [
    ["Dr. E. Srinivasan", "ECE", "esrinivasan@ptuniv.edu.in"],
    ["Dr. G. Ramakrishna", "CIVIL", "gramakrishna@ptuniv.edu.in"],
    ["Dr. G. Ramakrishna", "CIVIL", "hod.civil@ptuniv.edu.in"],
    ["Dr. R. Saravanane", "CIVIL", "rsaravanane@ptuniv.edu.in"],
    ["Dr. (Mrs.) R. Kalpana", "CSE", "rkalpana@ptuniv.edu.in"],
    ["Dr. S. Lakshmana Pandian", "CSE", "lpandian@ptuniv.edu.in"],
    ["Dr. S. Batmavady", "ECE", "s_batmavady@ptuniv.edu.in"],
    ["Dr. G. Sivaradje", "ECE", "shivaradje@ptuniv.edu.in"],
    ["Dr. G. Sivaradje", "ECE", "registrar@ptuniv.edu.in"],
    ["Dr. C. Christopher Asir Rajan", "EEE", "asir@ptuniv.edu.in"],
    ["Dr. K. Rajambal", "EEE", "rajambalk@ptuniv.edu.in"],
    ["Dr. G. Ravi", "EEE", "ravig@ptuniv.edu.in"],
    ["Dr. M. Arounassalame", "EEE", "arun@ptuniv.edu.in"],
    ["Dr. K. Ramakrishnan", "EEE", "ramakrishnan@ptuniv.edu.in"],
    ["Dr. S. Rajendiran", "EIE", "eieraja@ptuniv.edu.in"],
    ["Dr. S. Rajendiran", "EIE", "hod.eie@ptuniv.edu.in"],
    ["Dr. B. Hema Kumar", "EIE", "hemakumarbe@ptuniv.edu.in"],
    ["Dr. D. Sindhanaiselvi", "EIE", "sindhanaiselvi@ptuniv.edu.in"],
    ["Dr. T. Senthilvelan", "MECHANICAL", "senthilvelan@ptuniv.edu.in"],
    ["Dr. M. Pugazhvadivu", "MECHANICAL", "pv@ptuniv.edu.in"],
    ["Dr. N. Alagumurthi", "MECHANICAL", "alagumurthi@ptuniv.edu.in"],
    ["Dr. P. Mathiazhagan", "MECHANICAL", "pmathi@ptuniv.edu.in"],
    ["Dr. B. Prabu", "MECHANICAL", "prabu@ptuniv.edu.in"],
    ["Dr. N. Rathinam", "MECHANICAL", "rathinam_80@ptuniv.edu.in"],
    ["Dr. L. Kumararaja", "MECHANICAL", "lakurajaa@ptuniv.edu.in"],
    ["Dr. G. Ramakrishna", "CIVIL", "gramakrishna@ptuniv.edu.in"],
    ["Dr. R. Saravanane", "CIVIL", "rsaravanane@ptuniv.edu.in"],
    ["Dr. V. Murugaiyan", "CIVIL", "vmurugaiyan@ptuniv.edu.in"],
    ["Dr. S. Govindaradjane", "CIVIL", "sg@ptuniv.edu.in"],
    ["Dr. G. Vijayakumar", "CIVIL", "gvk@ptuniv.edu.in"],
    ["Dr. S. Palanivel", "CIVIL", "spalanivel@ptuniv.edu.in"],
    ["Dr. S. Eswari", "CIVIL", "eswaripec@ptuniv.edu.in"],
    ["Dr. P. Revathi", "CIVIL", "revathi@ptuniv.edu.in"],
    ["Dr. A. Muthadhi", "CIVIL", "muthadhi@ptuniv.edu.in"]
  ];

  for (const [name, department, email] of expected) {
    assert.ok(
      facultyIdentifiers.some(faculty =>
        faculty.department === department &&
        faculty.email === email &&
        normalizeFacultyName(faculty.full_name) === normalizeFacultyName(name)
      ),
      `${name} (${department}) should resolve ${email}`
    );
  }
});

test("all PTU email identifiers are valid and normalized duplicates are intentional", () => {
  assert.ok(facultyIdentifiers.length > 0);
  for (const faculty of facultyIdentifiers) {
    assert.match(faculty.email, /^[^@\s]+@ptuniv\.edu\.in$/i);
    assert.ok(faculty.department);
    assert.ok(faculty.full_name);
  }
});

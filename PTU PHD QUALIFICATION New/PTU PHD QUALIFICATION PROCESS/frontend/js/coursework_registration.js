const BASE_URL = window.location.protocol === 'file:'
  ? '/api'
  : `${window.location.protocol}//${window.location.host}/api`;
const usernameInput = document.getElementById('username');
const regNoInput = document.getElementById('regNo');
const deptSelect = document.getElementById('dept');
const broadAreaSelect = document.getElementById('broadArea');
const subjectsGrid = document.getElementById('subjectsGrid');
const confirmBtn = document.getElementById('confirmBtn');
const downloadBtn = document.getElementById('downloadBtn');
const saveStatus = document.getElementById('saveStatus');
let currentConfirmedCourseworks = [];

const departments = {
  IT: {
    'Artificial Intelligence': [
      { id: 'IT109', name: 'Artificial Intelligence' },
      { id: 'IT101', name: 'Machine Learning' },
      { id: 'IT110', name: 'Data Science' },
      { id: 'IT105', name: 'Advanced Algorithms' },
      { id: 'IT108', name: 'Software Engineering' }
    ],
    'Data Mining': [
      { id: 'IT102', name: 'Data Mining' },
      { id: 'IT103', name: 'Cloud Computing' },
      { id: 'IT110', name: 'Data Science' },
      { id: 'IT108', name: 'Software Engineering' },
      { id: 'IT105', name: 'Advanced Algorithms' }
    ],
    'Real Time Systems': [
      { id: 'IT107', name: 'Distributed Systems' },
      { id: 'IT106', name: 'Computer Networks' },
      { id: 'IT104', name: 'Cyber Security' },
      { id: 'IT103', name: 'Cloud Computing' },
      { id: 'IT108', name: 'Software Engineering' }
    ],
    'Cyber Security': [
      { id: 'IT104', name: 'Cyber Security' },
      { id: 'IT106', name: 'Computer Networks' },
      { id: 'IT103', name: 'Cloud Computing' },
      { id: 'IT109', name: 'Artificial Intelligence' },
      { id: 'IT108', name: 'Software Engineering' }
    ]
  },
  CSE: {
    'Artificial Intelligence': [
      { id: 'CSE208', name: 'Artificial Intelligence' },
      { id: 'CSE210', name: 'Machine Learning' },
      { id: 'CSE203', name: 'Web Technologies' },
      { id: 'CSE207', name: 'Software Engineering' },
      { id: 'CSE202', name: 'Databases' }
    ],
    'Data Mining': [
      { id: 'CSE202', name: 'Databases' },
      { id: 'CSE210', name: 'Machine Learning' },
      { id: 'CSE208', name: 'Artificial Intelligence' },
      { id: 'CSE205', name: 'Computer Networks' },
      { id: 'CSE203', name: 'Web Technologies' }
    ],
    'Real Time Systems': [
      { id: 'CSE205', name: 'Computer Networks' },
      { id: 'CSE206', name: 'Distributed Systems' },
      { id: 'CSE204', name: 'Compiler Design' },
      { id: 'CSE203', name: 'Web Technologies' },
      { id: 'CSE207', name: 'Software Engineering' }
    ],
    'Networks': [
      { id: 'CSE205', name: 'Computer Networks' },
      { id: 'CSE206', name: 'Distributed Systems' },
      { id: 'CSE203', name: 'Web Technologies' },
      { id: 'CSE207', name: 'Software Engineering' },
      { id: 'CSE210', name: 'Machine Learning' }
    ]
  },
  ECE: {
    'Artificial Intelligence': [
      { id: 'ECE310', name: 'Robotics' },
      { id: 'ECE304', name: 'Embedded Systems' },
      { id: 'ECE308', name: 'Control Systems' },
      { id: 'ECE303', name: 'Digital Communications' },
      { id: 'ECE302', name: 'Microelectronics' }
    ],
    'Data Mining': [
      { id: 'ECE303', name: 'Digital Communications' },
      { id: 'ECE302', name: 'Microelectronics' },
      { id: 'ECE304', name: 'Embedded Systems' },
      { id: 'ECE307', name: 'Communication Networks' },
      { id: 'ECE309', name: 'Power Electronics' }
    ],
    'Real Time Systems': [
      { id: 'ECE304', name: 'Embedded Systems' },
      { id: 'ECE307', name: 'Communication Networks' },
      { id: 'ECE308', name: 'Control Systems' },
      { id: 'ECE310', name: 'Robotics' },
      { id: 'ECE303', name: 'Digital Communications' }
    ],
    'Networks': [
      { id: 'ECE307', name: 'Communication Networks' },
      { id: 'ECE303', name: 'Digital Communications' },
      { id: 'ECE304', name: 'Embedded Systems' },
      { id: 'ECE305', name: 'VLSI Design' },
      { id: 'ECE306', name: 'Antennas' }
    ]
  },
  EEE: {
    'Power Systems': [
      { id: 'EEE401', name: 'Power Systems' },
      { id: 'EEE403', name: 'Electrical Machines' },
      { id: 'EEE404', name: 'Power Electronics' },
      { id: 'EEE405', name: 'Renewable Energy Systems' },
      { id: 'EEE406', name: 'High Voltage Engineering' }
    ],
    'Control Systems': [
      { id: 'EEE402', name: 'Control Systems' },
      { id: 'EEE407', name: 'Electric Drives' },
      { id: 'EEE408', name: 'Smart Grid' },
      { id: 'EEE401', name: 'Power Systems' },
      { id: 'EEE403', name: 'Electrical Machines' }
    ],
    'Renewable Energy': [
      { id: 'EEE405', name: 'Renewable Energy Systems' },
      { id: 'EEE404', name: 'Power Electronics' },
      { id: 'EEE406', name: 'High Voltage Engineering' },
      { id: 'EEE408', name: 'Smart Grid' },
      { id: 'EEE409', name: 'Energy Management' }
    ],
    'Networks': [
      { id: 'EEE408', name: 'Smart Grid' },
      { id: 'EEE409', name: 'Energy Management' },
      { id: 'EEE407', name: 'Electric Drives' },
      { id: 'EEE402', name: 'Control Systems' },
      { id: 'EEE401', name: 'Power Systems' }
    ]
  },
  EIE: {
    'Instrumentation': [
      { id: 'EIE501', name: 'Instrumentation' },
      { id: 'EIE502', name: 'Embedded Systems' },
      { id: 'EIE503', name: 'Sensors' },
      { id: 'EIE504', name: 'Biomedical Instrumentation' },
      { id: 'EIE505', name: 'Process Control' }
    ],
    'Automation': [
      { id: 'EIE506', name: 'Robotics' },
      { id: 'EIE507', name: 'MEMS' },
      { id: 'EIE508', name: 'Industrial Automation' },
      { id: 'EIE509', name: 'Signal Processing' },
      { id: 'EIE510', name: 'Control Engineering' }
    ],
    'Real Time Systems': [
      { id: 'EIE502', name: 'Embedded Systems' },
      { id: 'EIE506', name: 'Robotics' },
      { id: 'EIE508', name: 'Industrial Automation' },
      { id: 'EIE509', name: 'Signal Processing' },
      { id: 'EIE510', name: 'Control Engineering' }
    ],
    'Networks': [
      { id: 'EIE507', name: 'MEMS' },
      { id: 'EIE508', name: 'Industrial Automation' },
      { id: 'EIE509', name: 'Signal Processing' },
      { id: 'EIE501', name: 'Instrumentation' },
      { id: 'EIE505', name: 'Process Control' }
    ]
  },
  CIVIL: {
    'Structural Engineering': [
      { id: 'CIV601', name: 'Structural Analysis' },
      { id: 'CIV604', name: 'Concrete Technology' },
      { id: 'CIV607', name: 'Construction Management' },
      { id: 'CIV608', name: 'Hydraulics' },
      { id: 'CIV610', name: 'Building Materials' }
    ],
    'Environmental': [
      { id: 'CIV605', name: 'Environmental Engineering' },
      { id: 'CIV606', name: 'Transportation Engineering' },
      { id: 'CIV603', name: 'Fluid Mechanics' },
      { id: 'CIV609', name: 'Surveying' },
      { id: 'CIV602', name: 'Geotechnical Eng' }
    ],
    'Infrastructure': [
      { id: 'CIV607', name: 'Construction Management' },
      { id: 'CIV608', name: 'Hydraulics' },
      { id: 'CIV609', name: 'Surveying' },
      { id: 'CIV605', name: 'Environmental Engineering' },
      { id: 'CIV601', name: 'Structural Analysis' }
    ],
    'Networks': [
      { id: 'CIV606', name: 'Transportation Engineering' },
      { id: 'CIV608', name: 'Hydraulics' },
      { id: 'CIV609', name: 'Surveying' },
      { id: 'CIV607', name: 'Construction Management' },
      { id: 'CIV602', name: 'Geotechnical Eng' }
    ]
  },
  MECHANICAL: {
    'Thermal Systems': [
      { id: 'ME701', name: 'Thermodynamics' },
      { id: 'ME705', name: 'Heat Transfer' },
      { id: 'ME704', name: 'Fluid Mechanics' },
      { id: 'ME706', name: 'Robotics' },
      { id: 'ME709', name: 'Materials Science' }
    ],
    'Design Systems': [
      { id: 'ME702', name: 'Machine Design' },
      { id: 'ME703', name: 'Manufacturing' },
      { id: 'ME707', name: 'CAD/CAM' },
      { id: 'ME708', name: 'Automotive Engineering' },
      { id: 'ME710', name: 'Mechatronics' }
    ],
    'Real Time Systems': [
      { id: 'ME706', name: 'Robotics' },
      { id: 'ME707', name: 'CAD/CAM' },
      { id: 'ME708', name: 'Automotive Engineering' },
      { id: 'ME709', name: 'Materials Science' },
      { id: 'ME704', name: 'Fluid Mechanics' }
    ],
    'Networks': [
      { id: 'ME706', name: 'Robotics' },
      { id: 'ME702', name: 'Machine Design' },
      { id: 'ME710', name: 'Mechatronics' },
      { id: 'ME705', name: 'Heat Transfer' },
      { id: 'ME701', name: 'Thermodynamics' }
    ]
  },
  CHEMICAL: {
    'Process Systems': [
      { id: 'CH801', name: 'Process Eng' },
      { id: 'CH803', name: 'Reaction Engineering' },
      { id: 'CH804', name: 'Biochemical Engineering' },
      { id: 'CH807', name: 'Process Control' },
      { id: 'CH810', name: 'Energy Systems' }
    ],
    'Environmental Systems': [
      { id: 'CH806', name: 'Environmental Engineering' },
      { id: 'CH810', name: 'Energy Systems' },
      { id: 'CH805', name: 'Polymer Science' },
      { id: 'CH802', name: 'Chemical Thermo' },
      { id: 'CH808', name: 'Catalysis' }
    ],
    'Materials & Control': [
      { id: 'CH805', name: 'Polymer Science' },
      { id: 'CH808', name: 'Catalysis' },
      { id: 'CH809', name: 'Process Control' },
      { id: 'CH803', name: 'Reaction Engineering' },
      { id: 'CH801', name: 'Process Eng' }
    ],
    'Systems': [
      { id: 'CH810', name: 'Energy Systems' },
      { id: 'CH806', name: 'Environmental Engineering' },
      { id: 'CH804', name: 'Biochemical Engineering' },
      { id: 'CH802', name: 'Chemical Thermo' },
      { id: 'CH807', name: 'Process Control' }
    ]
  },
  MECHATRONICS: {
    'Intelligent Systems': [
      { id: 'MT908', name: 'Intelligent Systems' },
      { id: 'MT906', name: 'Mechatronic Design' },
      { id: 'MT907', name: 'Industrial Robotics' },
      { id: 'MT910', name: 'Smart Sensors' },
      { id: 'MT904', name: 'Embedded Systems' }
    ],
    'Automation': [
      { id: 'MT905', name: 'Automation' },
      { id: 'MT906', name: 'Mechatronic Design' },
      { id: 'MT901', name: 'Robotics' },
      { id: 'MT910', name: 'Smart Sensors' },
      { id: 'MT904', name: 'Embedded Systems' }
    ],
    'Real Time Systems': [
      { id: 'MT904', name: 'Embedded Systems' },
      { id: 'MT907', name: 'Industrial Robotics' },
      { id: 'MT901', name: 'Robotics' },
      { id: 'MT909', name: 'Machine Vision' },
      { id: 'MT908', name: 'Intelligent Systems' }
    ],
    'Networks': [
      { id: 'MT902', name: 'Control Systems' },
      { id: 'MT903', name: 'Sensors & Actuators' },
      { id: 'MT904', name: 'Embedded Systems' },
      { id: 'MT910', name: 'Smart Sensors' },
      { id: 'MT909', name: 'Machine Vision' }
    ]
  }
};

const currentUsername = localStorage.getItem('username') || '';
let registeredCourseworks = null;

function getBroadAreasForDepartment(department) {
  const departmentData = departments[department];
  return departmentData ? Object.keys(departmentData) : [];
}

const facultyByDepartmentAndBroadArea = {
  IT: {
    'Artificial Intelligence': 'Dr. Sharma',
    'Data Mining': 'Dr. Gupta',
    'Real Time Systems': 'Dr. Reddy',
    'Cyber Security': 'Dr. Kumar'
  },
  CSE: {
    'Artificial Intelligence': 'Dr. Banerjee',
    'Data Mining': 'Dr. Dutta',
    'Real Time Systems': 'Dr. Tripathi',
    Networks: 'Dr. Mohan'
  },
  ECE: {
    'Artificial Intelligence': 'Dr. Roy',
    'Data Mining': 'Dr. Nair',
    'Real Time Systems': 'Dr. Iyer',
    Networks: 'Dr. Rao'
  },
  EEE: {
    'Power Systems': 'Dr. Rao',
    'Control Systems': 'Dr. Menon',
    'Renewable Energy': 'Dr. Singh',
    Networks: 'Dr. Sharma'
  },
  EIE: {
    Instrumentation: 'Dr. Isaac',
    Automation: 'Dr. Chopra',
    'Real Time Systems': 'Dr. Reddy',
    Networks: 'Dr. Saxena'
  },
  CIVIL: {
    'Structural Engineering': 'Dr. Singh',
    Environmental: 'Dr. Verma',
    Infrastructure: 'Dr. Rao',
    Networks: 'Dr. Patel'
  },
  MECHANICAL: {
    'Thermal Systems': 'Dr. Mehta',
    'Design Systems': 'Dr. Patel',
    'Real Time Systems': 'Dr. Roy',
    Networks: 'Dr. Sinha'
  },
  CHEMICAL: {
    'Process Systems': 'Dr. Bhattacharya',
    'Environmental Systems': 'Dr. Desai',
    'Materials & Control': 'Dr. Iyer',
    Systems: 'Dr. Gupta'
  },
  MECHATRONICS: {
    'Intelligent Systems': 'Dr. Iyer',
    Automation: 'Dr. Malik',
    'Real Time Systems': 'Dr. Agarwal',
    Networks: 'Dr. Nair'
  }
};

function getAssignedFaculty(department, broadArea, subjectId) {
  const areaFaculty = (facultyByDepartmentAndBroadArea[department] || {})[broadArea];
  if (areaFaculty) return areaFaculty;

  const prefix = subjectId.match(/^[A-Z]+/);
  const prefixMap = {
    IT: 'Dr. Sharma',
    CSE: 'Dr. Banerjee',
    ECE: 'Dr. Roy',
    EEE: 'Dr. Rao',
    EIE: 'Dr. Isaac',
    CIV: 'Dr. Singh',
    ME: 'Dr. Mehta',
    CH: 'Dr. Bhattacharya',
    MT: 'Dr. Iyer'
  };
  return prefixMap[prefix ? prefix[0] : ''] || 'Dr. Faculty';
}

function renderDepartmentOptions(preselected) {
  deptSelect.innerHTML = '<option value="">-- Select Department --</option>' +
    Object.keys(departments).map(dept => `<option value="${dept}">${dept}</option>`).join('');
  if (preselected && Object.prototype.hasOwnProperty.call(departments, preselected)) {
    deptSelect.value = preselected;
  }
}

function renderBroadAreaOptions(department, preselected) {
  const broadAreas = getBroadAreasForDepartment(department);
  if (!broadAreas.length) {
    broadAreaSelect.innerHTML = '<option value="">-- Select Department First --</option>';
    broadAreaSelect.disabled = true;
    return;
  }
  broadAreaSelect.disabled = false;
  broadAreaSelect.innerHTML = '<option value="">-- Select Broad Area --</option>' +
    broadAreas.map(area => `<option value="${area}">${area}</option>`).join('');
  if (preselected && broadAreas.includes(preselected)) {
    broadAreaSelect.value = preselected;
  } else {
    broadAreaSelect.value = broadAreas[0];
  }
}

function renderSubjectsList(department, broadArea, confirmedSubjects = []) {
  const subjectList = (departments[department] && departments[department][broadArea]) || [];
  if (!department || !broadArea || !subjectList.length) {
    subjectsGrid.innerHTML = '<div class="notice warning">Choose a department and broad area to display confirmed courseworks.</div>';
    currentConfirmedCourseworks = [];
    if (confirmBtn) confirmBtn.disabled = true;
    return;
  }

  const subjectsToShow = confirmedSubjects.length === 5
    ? confirmedSubjects
    : subjectList.slice(0, 5).map((subject, index) => ({ ...subject, idx: index + 1 }));

  currentConfirmedCourseworks = subjectsToShow;
  subjectsGrid.innerHTML = subjectsToShow.map((subject) => `
      <div class="subject-card">
        <div style="font-weight:700; margin-bottom: 6px;">${subject.id}</div>
        <div>${subject.name}</div>
        <div class="small" style="margin-top:10px;color:#0f172a;font-weight:600;">Confirmed</div>
      </div>
    `).join('');

  if (downloadBtn) downloadBtn.disabled = confirmedSubjects.length !== 5;
}

function escapePdfText(text) {
  return String(text)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function downloadConfirmedCourseworks() {
  const scholarUsername = usernameInput.value.trim();
  const department = deptSelect.value;
  const broadArea = broadAreaSelect.value;
  if (!scholarUsername || !department || !broadArea || currentConfirmedCourseworks.length !== 5) {
    updateStatus('Please select a department and broad area so 5 courseworks can be auto-confirmed before downloading.', true);
    return;
  }

  const courseworks = currentConfirmedCourseworks.map((cw, index) => ({
    idx: index + 1,
    subjectId: cw.id,
    subjectName: cw.name,
    faculty: getAssignedFaculty(department, broadArea, cw.id)
  }));

  const lines = [];
  lines.push(`Scholar Username: ${escapePdfText(scholarUsername)}`);
  lines.push(`Department: ${escapePdfText(department)}`);
  lines.push(`Broad Area of Research: ${escapePdfText(broadArea)}`);
  lines.push('');
  lines.push('Confirmed Courseworks:');
  courseworks.forEach(cw => {
    lines.push(`${cw.idx}. ${escapePdfText(cw.subjectId)} - ${escapePdfText(cw.subjectName)} (${escapePdfText(cw.faculty)})`);
  });

  const content = [`BT`, `/F1 12 Tf`, `50 760 Td`];
  lines.forEach((line, index) => {
    const escaped = escapePdfText(line);
    content.push(`(${escaped}) Tj`);
    if (index < lines.length - 1) content.push('0 -18 Td');
  });
  content.push('ET');

  const stream = content.join('\n');
  const length = stream.length;

  const pdfParts = [];
  pdfParts.push('%PDF-1.3\n');
  pdfParts.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  pdfParts.push('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');
  pdfParts.push('3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n');
  pdfParts.push('4 0 obj\n<< /Length ' + length + ' >>\nstream\n');
  pdfParts.push(stream);
  pdfParts.push('\nendstream\nendobj\n');
  pdfParts.push('5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n');

  // build xref table; object offsets
  let currentOffset = 0;
  const offsets = [];
  pdfParts.forEach(part => {
    offsets.push(currentOffset);
    currentOffset += part.length;
  });
  const xrefLines = ['xref', '0 6', '0000000000 65535 f '];
  offsets.forEach(offset => {
    const padded = String(offset).padStart(10, '0');
    xrefLines.push(padded + ' 00000 n ');
  });
  const trailer = ['trailer', '<< /Size 6 /Root 1 0 R >>', 'startxref', String(currentOffset), '%%EOF'];

  pdfParts.push(xrefLines.join('\n') + '\n');
  pdfParts.push(trailer.join('\n'));

  const blob = new Blob(pdfParts, { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `confirmed-courseworks-${scholarUsername}.pdf`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
  updateStatus('Confirmed courseworks downloaded successfully as PDF. Upload the PDF file in the documents page if needed.');
}

async function autoConfirmCourseworks() {
  const scholarUsername = usernameInput.value.trim();
  const department = deptSelect.value;
  const broadArea = broadAreaSelect.value;
  if (!scholarUsername || !department || !broadArea || currentConfirmedCourseworks.length !== 5) {
    updateStatus('Please select a department and broad area so 5 courseworks can be auto-confirmed.', true);
    return;
  }

  const courseworks = currentConfirmedCourseworks.map((cw, index) => ({
    idx: index + 1,
    subjectId: cw.id,
    subjectName: cw.name,
    faculty: getAssignedFaculty(department, broadArea, cw.id)
  }));

  try {
    const response = await fetch(`${BASE_URL}/scholar/register-courseworks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        scholar_username: scholarUsername,
        registration_no: regNoInput ? regNoInput.value.trim() : undefined,
        department,
        broad_area: broadArea,
        courseworks
      }),
      mode: 'cors'
    });

    const resultText = await response.text();
    let result = {};
    try { result = JSON.parse(resultText); } catch (_) { result = { error: resultText || 'Invalid response' }; }

    if (!response.ok) {
      updateStatus(result.error || `Failed to confirm courseworks (${response.status})`, true);
      console.error('Auto-confirmation failed:', response.status, result);
      return;
    }

    updateStatus('Broad area confirmed and 4 courseworks auto-confirmed successfully. You may now download the PDF.', false);
    if (downloadBtn) downloadBtn.disabled = false;
  } catch (err) {
    console.error('Auto-confirmation network error:', err);
    updateStatus(`Network error while auto-confirming courseworks: ${err.message || err}`, true);
  }
}

function updateStatus(message, isError = false) {
  saveStatus.textContent = message;
  saveStatus.style.color = isError ? '#b91c1c' : '#0f172a';
}

async function fetchScholarProfile(username) {
  try {
    const response = await fetch(`${BASE_URL}/scholar/profile/${encodeURIComponent(username)}`);
    if (!response.ok) return null;
    return await response.json();
  } catch (err) {
    console.error('Profile fetch failed', err);
    return null;
  }
}

async function checkBackendHealth() {
  try {
    const response = await fetch(`${BASE_URL}/test`, { method: 'GET', mode: 'cors' });
    return response.ok;
  } catch (err) {
    console.error('Backend health check failed', err);
    return false;
  }
}

async function loadRegisteredCourseworks(username) {
  try {
    const response = await fetch(`${BASE_URL}/scholar/registered-courseworks/${encodeURIComponent(username)}`);
    if (!response.ok) return null;
    return await response.json();
  } catch (err) {
    console.error('Registered courseworks fetch failed', err);
    return null;
  }
}

function getSelectedCourseworks() {
  return Array.from(subjectsGrid.querySelectorAll('input[type="checkbox"]:checked')).map((checkbox) => {
    const [subjectId, subjectName] = checkbox.value.split('|');
    return { subjectId, subjectName };
  });
}

async function initializePage() {
  renderDepartmentOptions();
  renderBroadAreaOptions('');

  if (!currentUsername) {
    updateStatus('No logged-in scholar found. Please sign in before confirming courseworks.', true);
    if (confirmBtn) confirmBtn.disabled = true;
    return;
  }

  const backendOk = await checkBackendHealth();
  if (!backendOk) {
    updateStatus('Backend server is not reachable. Ensure  is running.', true);
    if (confirmBtn) confirmBtn.disabled = true;
    usernameInput.value = currentUsername;
    return;
  }

  usernameInput.value = currentUsername;

  const profile = await fetchScholarProfile(currentUsername);
  if (profile && profile.department) {
    deptSelect.value = profile.department;
    if (regNoInput && (profile.registration || profile.registration_no || profile.regNo)) {
      regNoInput.value = profile.registration || profile.registration_no || profile.regNo;
    }
    renderBroadAreaOptions(profile.department, profile.broad_area);
    renderSubjectsList(profile.department, broadAreaSelect.value);
  }

  const registration = await loadRegisteredCourseworks(currentUsername);
  if (registration && registration.scholar_username) {
    registeredCourseworks = registration;
    if (registration.department) {
      deptSelect.value = registration.department;
      deptSelect.disabled = true;  // Lock department selection
    }
    renderBroadAreaOptions(registration.department || deptSelect.value, registration.broad_area);
    if (registration.broad_area) {
      broadAreaSelect.value = registration.broad_area;
    }
    broadAreaSelect.disabled = true;  // Lock broad area selection

    const confirmedSubjects = [
      { id: registration.coursework_1_subject_id, name: registration.coursework_1_subject },
      { id: registration.coursework_2_subject_id, name: registration.coursework_2_subject },
      { id: registration.coursework_3_subject_id, name: registration.coursework_3_subject },
      { id: registration.coursework_4_subject_id, name: registration.coursework_4_subject }
    ].filter(s => s.id && s.name).map((subject, idx) => ({ ...subject, idx: idx + 1 }));

    renderSubjectsList(deptSelect.value, broadAreaSelect.value, confirmedSubjects);
    updateStatus('✅ Courseworks locked from Step 1: Document Upload. These courses cannot be changed.');
    
    // Show the lock notice
    const lockNotice = document.getElementById('lockNotice');
    if (lockNotice) lockNotice.style.display = 'block';
    
    return;
  }

  if (deptSelect.value && broadAreaSelect.value) {
    renderSubjectsList(deptSelect.value, broadAreaSelect.value);
    updateStatus('Select a broad area and confirm the auto-selected courseworks below.');
  } else if (deptSelect.value) {
    updateStatus('Please select a broad area to auto-confirm your courseworks.');
  } else {
    updateStatus('Please select a department and broad area to begin confirmation.');
  }
}

if (downloadBtn) {
  downloadBtn.addEventListener('click', downloadConfirmedCourseworks);
}

if (deptSelect) {
  deptSelect.addEventListener('change', () => {
    const department = deptSelect.value;
    renderBroadAreaOptions(department);
    renderSubjectsList(department, broadAreaSelect.value);
    updateStatus('Select a broad area to auto-confirm your courseworks.');
  });
}

if (broadAreaSelect) {
  broadAreaSelect.addEventListener('change', async () => {
    renderSubjectsList(deptSelect.value, broadAreaSelect.value);
    updateStatus('Broad area selected. Auto-confirming the 4 courseworks now...');
    await autoConfirmCourseworks();
  });
}

initializePage();


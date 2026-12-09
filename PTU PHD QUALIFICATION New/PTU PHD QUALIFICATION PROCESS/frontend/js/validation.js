// validation.js - QEC Scrutinizer dashboard logic

// Map QEC usernames to departments
const qecDeptMap = {
  qec_it: 'IT',
  qec_cse: 'CSE',
  qec_ece: 'ECE',
  qec_eee: 'EEE',
  qec_civil: 'CIVIL',
  qec_mech: 'MECHANICAL',
  qec_chemical: 'CHEMICAL'
};

const API_URL = '';

window.lastUploads = [];

function mapSubmissionToUpload(row) {
  return {
    id: row.id,
    scholar_username: row.scholar_username,
    scholar_name: row.scholar_name || row.scholar_username,
    registration_no: row.registration_no || row.regNo || row.scholar_username,
    programme: row.programme || '-',
    department: row.main_dept || row.department || '-',
    exam_date: row.exam_date || '-',
    submitted_at: row.submitted_at || row.created_at || row.uploaded_at || null,
    fees_status: row.fees_status || 'Pending',
    eligibility_status: row.eligibility_status || row.validation_status || 'Pending',
    validation_status: row.validation_status || 'Pending',
    courseworks: [
      { idx: 1, dept: row.subject1_dept, id: row.subject1_id, sname: row.subject1_name, marks: row.subject1_marks, grade: row.subject1_grade, file: row.subject1_markfile, year: row.subject1_year },
      { idx: 2, dept: row.subject2_dept, id: row.subject2_id, sname: row.subject2_name, marks: row.subject2_marks, grade: row.subject2_grade, file: row.subject2_markfile, year: row.subject2_year },
      { idx: 3, dept: row.subject3_dept, id: row.subject3_id, sname: row.subject3_name, marks: row.subject3_marks, grade: row.subject3_grade, file: row.subject3_markfile, year: row.subject3_year },
      { idx: 4, dept: row.subject4_dept, id: row.subject4_id, sname: row.subject4_name, marks: row.subject4_marks, grade: row.subject4_grade, file: row.subject4_markfile, year: row.subject4_year }
    ]
  };
}

window.onload = function() {
  const username = localStorage.getItem('username');
  const dept = qecDeptMap[username] || '';
  document.getElementById('scrutNameDisplay').textContent = username || 'Unknown';
  document.getElementById('scrutDeptDisplay').textContent = dept || 'Unknown';
  document.getElementById('loadDeptBtn').onclick = loadSubmissions;
  document.getElementById('loadConsolidatedBtn').onclick = loadConsolidatedSheet;
  const saveBtn = document.getElementById('saveConsolidatedBtn');
  if (saveBtn) saveBtn.onclick = saveConsolidatedScores;
};

function renderValidationResults(uploads) {
  const container = document.getElementById('validationResults');
  if (!uploads.length) {
    container.innerHTML = '<div class="no-results">No uploads found.</div>';
    return;
  }
  container.innerHTML = uploads.map(upload => `
    <div class="upload-card">
      <div class="upload-header">
        <div>
          <div class="upload-title">${upload.scholar_name}</div>
          <div class="upload-meta">Registration: ${upload.registration_no} | Programme: ${upload.programme} | Dept: ${upload.department}</div>
          <div class="upload-meta">Submitted: ${upload.submitted_at ? formatDate(upload.submitted_at) : '-'} | Exam Date: ${upload.exam_date}</div>
        </div>
        <div style="text-align:right; min-width:160px;">
          <div class="status-badge ${upload.eligibility_status === 'Eligible' ? 'badge-eligible' : upload.eligibility_status === 'Not eligible' ? 'badge-noteligible' : 'badge-pending'}">
            ${upload.eligibility_status || 'Pending Review'}
          </div>
          <div style="margin-top:12px; display:flex; gap:8px; flex-wrap:wrap; justify-content:flex-end;">
            <button class="btn btn-primary" onclick="openValidationPanel('${upload.scholar_username}')">Validate</button>
            <button class="btn btn-secondary" onclick="editUpload('${upload.scholar_username}')">View / Edit</button>
          </div>
        </div>
      </div>
      <table class="coursework-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Department</th>
            <th>Subject</th>
            <th>Marks</th>
            <th>Grade</th>
            <th>File</th>
          </tr>
        </thead>
        <tbody>
          ${upload.courseworks.map(cw => `
            <tr>
              <td>${cw.idx}</td>
              <td>${cw.dept || '-'}</td>
              <td>${cw.sname || '-'}</td>
              <td>${cw.marks != null ? cw.marks : '-'}</td>
              <td>${cw.grade || '-'}</td>
              <td>${cw.file ? `<a href="${API_URL}/uploads/${cw.file}" target="_blank">Download</a>` : '-'}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
      <div class="validation-summary">
        <strong>Validation Criteria</strong><br>
        • Verify that each uploaded document is complete and legible.<br>
        • Confirm coursework marks and grades satisfy the QEC standard.<br>
        • Approve only after reviewing all submitted files and scholar details.
      </div>
      <div id="validationPanel_${upload.scholar_username}" class="validation-panel">
        <label for="eligibility_${upload.scholar_username}">Eligibility Decision</label>
        <select id="eligibility_${upload.scholar_username}">
          <option value="">-- Select Decision --</option>
          <option value="Eligible">Eligible</option>
          <option value="Not eligible">Not eligible</option>
        </select>
        <label for="notes_${upload.scholar_username}">Evaluator Notes</label>
        <textarea id="notes_${upload.scholar_username}" placeholder="Enter remarks about the validation decision..."></textarea>
        <div class="panel-actions">
          <button class="btn btn-primary" onclick="submitValidation('${upload.scholar_username}')">Save Validation</button>
          <button class="btn btn-secondary" onclick="openValidationPanel('${upload.scholar_username}')">Close Panel</button>
        </div>
        <p class="helper-note">After validation, the scholar's status will be updated and the list refreshed.</p>
      </div>
    </div>
  `).join('');
}

function renderConsolidatedSheet(submissions) {
  const container = document.getElementById('consolidatedResults');
  if (!submissions.length) {
    container.innerHTML = '<div class="no-results">No validated scholars available yet.</div>';
    return;
  }

  window.consolidatedSubmissions = submissions;

  container.innerHTML = `
    <div class="upload-card">
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:12px;">
        <div>
          <div class="upload-title">Consolidated Assessment Sheet</div>
          <div class="upload-meta">Validated submissions from your department</div>
        </div>
        <button class="btn btn-primary" onclick="saveConsolidatedScores()">Save Consolidated Scores</button>
      </div>
      <div style="overflow-x:auto;">
        <table class="coursework-table" style="min-width:1100px;">
          <thead>
            <tr>
              <th>Sr. No.</th>
              <th>Registration No.</th>
              <th>Name of Scholar</th>
              <th>Eligibility</th>
              <th>Chairman</th>
              <th>Internal Expert 1</th>
              <th>Internal Expert 2</th>
              <th>Supervisor</th>
              <th>Average</th>
              <th>Consolidated Status</th>
            </tr>
          </thead>
          <tbody>
            ${submissions.map((submission, index) => {
              const regNo = submission.registration_no || '-';
              const eligibilityStatus = submission.eligibility_status || 'Pending';
              const isEligible = eligibilityStatus === 'Eligible';
              const fieldState = isEligible ? '' : 'disabled';
              const fieldStyle = isEligible ? 'width:80px;' : 'width:80px;background:#f8fafc;cursor:not-allowed;';
              const chairmanValue = submission.chairman_marks != null ? submission.chairman_marks : '';
              const internal1Value = submission.internal_expert_1_marks != null ? submission.internal_expert_1_marks : '';
              const internal2Value = submission.internal_expert_2_marks != null ? submission.internal_expert_2_marks : '';
              const supervisorValue = submission.supervisor_marks != null ? submission.supervisor_marks : '';
              const rowAverage = computeRowAverage({
                chairman_marks: submission.chairman_marks,
                internal_expert_1_marks: submission.internal_expert_1_marks,
                internal_expert_2_marks: submission.internal_expert_2_marks,
                supervisor_marks: submission.supervisor_marks
              });
              const consolidatedMessage = rowAverage !== '-' ? (parseFloat(rowAverage) >= 65 ? 'Eligible' : 'Not eligible') : 'Pending';
              return `
                <tr>
                  <td>${index + 1}</td>
                  <td>${regNo}</td>
                  <td>${submission.scholar_name || submission.scholar_username || '-'}</td>
                  <td>${eligibilityStatus}</td>
                  <td><input type="number" min="0" max="100" id="chairman_${index}" class="score-input" placeholder="0-100" style="${fieldStyle}" value="${chairmanValue}" ${fieldState} oninput="sanitizeScore(this); updateAverageForRow(${index})"></td>
                  <td><input type="number" min="0" max="100" id="internal1_${index}" class="score-input" placeholder="0-100" style="${fieldStyle}" value="${internal1Value}" ${fieldState} oninput="sanitizeScore(this); updateAverageForRow(${index})"></td>
                  <td><input type="number" min="0" max="100" id="internal2_${index}" class="score-input" placeholder="0-100" style="${fieldStyle}" value="${internal2Value}" ${fieldState} oninput="sanitizeScore(this); updateAverageForRow(${index})"></td>
                  <td><input type="number" min="0" max="100" id="supervisor_${index}" class="score-input" placeholder="0-100" style="${fieldStyle}" value="${supervisorValue}" ${fieldState} oninput="sanitizeScore(this); updateAverageForRow(${index})"></td>
                  <td><span id="average_${index}">${rowAverage}</span></td>
                  <td>${consolidatedMessage}</td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function sanitizeScore(input) {
  if (!input) return;
  let value = Number(input.value);
  if (Number.isNaN(value)) {
    input.value = '';
    return;
  }
  if (value > 100) value = 100;
  if (value < 0) value = 0;
  input.value = value;
}

function updateAverageForRow(index) {
  const ids = ['chairman', 'internal1', 'internal2', 'supervisor'];
  let total = 0;
  let count = 0;

  ids.forEach(id => {
    const el = document.getElementById(`${id}_${index}`);
    if (!el) return;
    const value = parseFloat(el.value);
    if (!Number.isNaN(value)) {
      total += value;
      count += 1;
    }
  });

  const avgEl = document.getElementById(`average_${index}`);
  if (!avgEl) return;
  avgEl.textContent = count ? (total / count).toFixed(2) : '-';
}

function computeRowAverage(values) {
  const marks = [
    Number(values.chairman_marks),
    Number(values.internal_expert_1_marks),
    Number(values.internal_expert_2_marks),
    Number(values.supervisor_marks)
  ].filter(v => Number.isFinite(v));
  if (!marks.length) return '-';
  const total = marks.reduce((sum, value) => sum + value, 0);
  return (total / marks.length).toFixed(2);
}

async function saveConsolidatedScores() {
  if (!window.consolidatedSubmissions || !window.consolidatedSubmissions.length) {
    alert('No consolidated submissions loaded to save.');
    return;
  }

  const scores = window.consolidatedSubmissions.map((submission, index) => {
    if (submission.eligibility_status !== 'Eligible') {
      return null;
    }
    return {
      scholar_username: submission.scholar_username,
      chairman_marks: parseScore(document.getElementById(`chairman_${index}`)),
      internal_expert_1_marks: parseScore(document.getElementById(`internal1_${index}`)),
      internal_expert_2_marks: parseScore(document.getElementById(`internal2_${index}`)),
      supervisor_marks: parseScore(document.getElementById(`supervisor_${index}`))
    };
  }).filter(item => item !== null);

  try {
    const resp = await fetch(`${API_URL}/api/scholar/consolidated-scores`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scores })
    });
    const text = await resp.text();
    let data = null;
    try {
      data = JSON.parse(text);
    } catch (parseErr) {
      data = { error: text || 'Server returned invalid response' };
    }

    if (resp.ok) {
      alert('Consolidated scores saved successfully.');
      await loadConsolidatedSheet();
    } else {
      alert(`Save failed: ${data.error || JSON.stringify(data)}`);
    }
  } catch (err) {
    alert('Network error: ' + err.message);
  }
}

function parseScore(el) {
  if (!el) return null;
  const value = parseFloat(el.value);
  return Number.isNaN(value) ? null : value;
}

function openValidationPanel(username) {
  const panel = document.getElementById(`validationPanel_${username}`);
  if (panel) {
    panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
    panel.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}

window.submitValidation = async function(username) {
  const eligibilityElement = document.getElementById(`eligibility_${username}`);
  const notesElement = document.getElementById(`notes_${username}`);
  const eligibility = eligibilityElement ? eligibilityElement.value : '';
  const notes = notesElement ? notesElement.value.trim() : '';

  if (!eligibility) {
    alert('Please choose Eligible or Not eligible before saving validation.');
    return;
  }

  const evaluatorName = localStorage.getItem('username') || 'QEC Evaluator';

  try {
    const startRes = await fetch(`${API_URL}/api/scholar/start-validation/${encodeURIComponent(username)}`, {
      method: 'PUT'
    });

    if (!startRes.ok) {
      const errorData = await startRes.json().catch(() => ({}));
      throw new Error(errorData.error || 'Failed to update validation progress');
    }

    const res = await fetch(`${API_URL}/api/scholar/complete-validation/${encodeURIComponent(username)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eligibility,
        qec_validated_by: evaluatorName,
        qec_notes: notes || 'Validation completed by QEC evaluator'
      })
    });

    const data = await res.json();
    if (res.ok) {
      alert(`✓ Validation saved for ${username}.\n\nEligibility: ${eligibility}`);
      await loadSubmissions();
    } else {
      alert('Error saving validation: ' + (data.error || 'Validation failed'));
    }
  } catch (err) {
    alert('Network error: ' + err.message);
  }
};

window.editUpload = async function(username) {
  const container = document.getElementById('validationResults');
  const status = document.getElementById('currentStatus');
  status.textContent = 'Loading submission details...';
  container.innerHTML = '<div class="no-results">Loading scholar details...</div>';

  try {
    const resp = await fetch(`${API_URL}/api/scholar/submission-status/${encodeURIComponent(username)}`);
    const data = await resp.json();
    if (!resp.ok) {
      container.innerHTML = `<div class="no-results">Unable to load submission: ${data.error || data.message || resp.statusText}</div>`;
      status.textContent = 'Error loading submission';
      return;
    }

    const courseworks = [
      { idx: 1, dept: data.coursework_1_dept, sname: data.coursework_1_subject, marks: data.coursework_1_marks, grade: data.coursework_1_grade, year: data.coursework_1_year },
      { idx: 2, dept: data.coursework_2_dept, sname: data.coursework_2_subject, marks: data.coursework_2_marks, grade: data.coursework_2_grade, year: data.coursework_2_year },
      { idx: 3, dept: data.coursework_3_dept, sname: data.coursework_3_subject, marks: data.coursework_3_marks, grade: data.coursework_3_grade, year: data.coursework_3_year },
      { idx: 4, dept: data.coursework_4_dept, sname: data.coursework_4_subject, marks: data.coursework_4_marks, grade: data.coursework_4_grade, year: data.coursework_4_year }
    ];

    container.innerHTML = `
      <div class="upload-card">
        <div class="upload-header">
          <div>
            <div class="upload-title">Edit Submission - ${data.scholar_name || data.scholar_username}</div>
            <div class="upload-meta">Username: ${data.scholar_username} | Reg No: ${data.registration_no || '-'}</div>
            <div class="upload-meta">Programme: ${data.programme || '-'} | Dept: ${data.department || '-'}</div>
          </div>
          <div class="status-badge badge-pending">Edit Mode</div>
        </div>
        <table class="coursework-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Department</th>
              <th>Subject</th>
              <th>Marks</th>
              <th>Grade</th>
              <th>Year</th>
            </tr>
          </thead>
          <tbody>
            ${courseworks.map(cw => `
              <tr>
                <td>${cw.idx}</td>
                <td>${cw.dept || '-'}</td>
                <td>${cw.sname || '-'}</td>
                <td><input id="marks_${cw.idx}" type="number" value="${cw.marks != null ? cw.marks : ''}" min="0" max="100" style="width:84px;padding:8px;border:1px solid #cbd5e1;border-radius:8px;" onchange="updateGrade(${cw.idx})"></td>
                <td>
                  <select id="grade_${cw.idx}" style="width:86px;padding:8px;border:1px solid #cbd5e1;border-radius:8px;">
                    <option value="S" ${cw.grade === 'S' ? 'selected' : ''}>S</option>
                    <option value="A" ${cw.grade === 'A' ? 'selected' : ''}>A</option>
                    <option value="B" ${cw.grade === 'B' ? 'selected' : ''}>B</option>
                    <option value="C" ${cw.grade === 'C' ? 'selected' : ''}>C</option>
                    <option value="D" ${cw.grade === 'D' ? 'selected' : ''}>D</option>
                    <option value="E" ${cw.grade === 'E' ? 'selected' : ''}>E</option>
                    <option value="F" ${cw.grade === 'F' ? 'selected' : ''}>F</option>
                  </select>
                </td>
                <td><input id="year_${cw.idx}" type="number" value="${cw.year != null ? cw.year : ''}" min="2000" max="2050" placeholder="YYYY" style="width:88px;padding:8px;border:1px solid #cbd5e1;border-radius:8px;"></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
        <div class="validation-summary">
          <strong>Note:</strong> Update marks and grade to match the uploaded documents before saving.
        </div>
        <div class="panel-actions">
          <button class="btn btn-primary" onclick="submitEditUpload('${data.scholar_username}')">Save Submission Edits</button>
          <button class="btn btn-secondary" onclick="loadSubmissions()">Cancel</button>
        </div>
      </div>
    `;
    status.textContent = 'Editing submission details';
  } catch (err) {
    container.innerHTML = `<div class="no-results">Failed to load submission: ${err.message}</div>`;
    status.textContent = 'Error loading submission';
    console.error('Edit load error', err);
  }
}

window.submitEditUpload = async function(username) {
  const payload = {
    coursework_1_marks: parseInt(document.getElementById('marks_1').value, 10) || 0,
    coursework_1_grade: document.getElementById('grade_1').value || '',
    coursework_1_year: parseInt(document.getElementById('year_1').value, 10) || null,
    coursework_2_marks: parseInt(document.getElementById('marks_2').value, 10) || 0,
    coursework_2_grade: document.getElementById('grade_2').value || '',
    coursework_2_year: parseInt(document.getElementById('year_2').value, 10) || null,
    coursework_3_marks: parseInt(document.getElementById('marks_3').value, 10) || 0,
    coursework_3_grade: document.getElementById('grade_3').value || '',
    coursework_3_year: parseInt(document.getElementById('year_3').value, 10) || null,
    coursework_4_marks: parseInt(document.getElementById('marks_4').value, 10) || 0,
    coursework_4_grade: document.getElementById('grade_4').value || '',
    coursework_4_year: parseInt(document.getElementById('year_4').value, 10) || null
  };

  try {
    const resp = await fetch(`${API_URL}/api/scholar/update-courseworks/${encodeURIComponent(username)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await resp.json();
    if (resp.ok) {
      alert('✅ Submission edits saved successfully.');
      await loadSubmissions();
    } else {
      alert(data.error || data.message || 'Error saving submission edits');
    }
  } catch (err) {
    alert('Network error: ' + err.message);
  }
};

async function loadSubmissions() {
  const username = localStorage.getItem('username');
  const dept = qecDeptMap[username] || '';
  const results = document.getElementById('validationResults');
  const status = document.getElementById('currentStatus');

  if (!dept) {
    results.innerHTML = '<div class="no-results">Unknown department for this user.</div>';
    status.textContent = 'Unable to determine department';
    return;
  }

  status.textContent = 'Loading department submissions...';
  results.innerHTML = '<div class="no-results">Loading department submissions...</div>';

  try {
    const resp = await fetch(`${API_URL}/api/scholar/submissions-for-qec/${encodeURIComponent(dept)}`);
    const data = await resp.json();
    if (!resp.ok) {
      results.innerHTML = `<div class="no-results">Error loading submissions: ${data.error || data.message || resp.statusText}</div>`;
      status.textContent = 'Error loading submissions';
      return;
    }

    if (!Array.isArray(data.submissions) || data.submissions.length === 0) {
      results.innerHTML = '<div class="no-results">No submissions found for this department.</div>';
      status.textContent = 'No submissions found';
      return;
    }

    window.lastUploads = data.submissions.map(mapSubmissionToUpload);
    renderValidationResults(window.lastUploads);
    status.textContent = `Loaded ${window.lastUploads.length} submission(s)`;
  } catch (err) {
    results.innerHTML = `<div class="no-results">Error fetching submissions: ${err.message}</div>`;
    status.textContent = 'Network error';
  }
}

async function loadConsolidatedSheet() {
  const username = localStorage.getItem('username');
  const dept = qecDeptMap[username] || '';
  const results = document.getElementById('consolidatedResults');
  const status = document.getElementById('currentStatus');

  if (!dept) {
    results.innerHTML = '<div class="no-results">Unknown department for this user.</div>';
    status.textContent = 'Unable to determine department';
    return;
  }

  status.textContent = 'Loading consolidated validated submissions...';
  results.innerHTML = '<div class="no-results">Loading consolidated sheet...</div>';

  try {
    const resp = await fetch(`${API_URL}/api/scholar/validated-submissions-for-qec/${encodeURIComponent(dept)}`);
    const data = await resp.json();
    if (!resp.ok) {
      results.innerHTML = `<div class="no-results">Error loading consolidated sheet: ${data.error || data.message || resp.statusText}</div>`;
      status.textContent = 'Error loading consolidated sheet';
      return;
    }

    window.consolidatedSubmissions = data.submissions || [];
    renderConsolidatedSheet(window.consolidatedSubmissions);
    status.textContent = `Loaded ${Array.isArray(data.submissions) ? data.submissions.length : 0} validated scholar(s)`;
  } catch (err) {
    results.innerHTML = `<div class="no-results">Error fetching consolidated sheet: ${err.message}</div>`;
    status.textContent = 'Network error';
  }
}

function refreshList() {
  loadSubmissions();
}

function goBackToResearchDirector() {
  const host = window.location.hostname || 'localhost'; window.location.href = 'http://' + host + ':8000/#rd';
}

function logout() {
  goBackToResearchDirector();
}

function computeGrade(marks) {
  marks = parseInt(marks, 10) || 0;
  if (marks >= 90) return 'S';
  if (marks >= 80) return 'A';
  if (marks >= 70) return 'B';
  if (marks >= 60) return 'C';
  if (marks >= 50) return 'D';
  if (marks >= 40) return 'E';
  return 'F';
}

function updateGrade(idx) {
  const marksInput = document.getElementById(`marks_${idx}`);
  const gradeSelect = document.getElementById(`grade_${idx}`);
  if (!marksInput || !gradeSelect) return;
  const grade = computeGrade(marksInput.value);
  gradeSelect.value = grade;
}

function formatDate(dateString) {
  if (!dateString) return '--';
  try {
    const date = new Date(dateString);
    return date.toLocaleDateString() + ' ' + date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return dateString;
  }
}

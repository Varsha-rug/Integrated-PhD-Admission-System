const BASE_URL = '/api';
const currentUsername = localStorage.getItem('username') || '';
let scholarProfile = null;

function $q(s){return document.querySelector(s)}
function $qa(s){return Array.from(document.querySelectorAll(s))}

async function init() {
    if (!currentUsername) {
        alert('No logged-in scholar found.');
        return;
    }

    $q('#username').value = currentUsername;

    try {
        // Fetch subjects for course name mapping and department lists
        const subjectsRes = await fetch(`${BASE_URL}/supervisor/available-courses`);
        const subjects = await subjectsRes.json();
        const courseMap = {};
        subjects.forEach(course => { courseMap[course.sid] = course.sname; });

        // build department list
        const depts = Array.from(new Set(subjects.map(s => s.dept))).sort();
        const deptSelect = $q('#dept');
        if (deptSelect) {
            deptSelect.innerHTML = '<option value="">Select Department</option>' + depts.map(d => `<option value="${d}">${d}</option>`).join('');
        }

        // populate each coursework dept select and subject select based on dept
        function populateDeptOptions() {
            $qa('.cw-dept').forEach(el => {
                el.innerHTML = '<option value="">Select Dept</option>' + depts.map(d => `<option value="${d}">${d}</option>`).join('');
            });
        }

        function populateSubjectOptionsFor(idx, dept) {
            const subSelect = $q(`.cw-subject[data-idx="${idx}"]`);
            if (!subSelect) return;
            const filtered = subjects.filter(s => s.dept === dept);
            subSelect.innerHTML = '<option value="">Select Subject</option>' + filtered.map(s => `<option value="${s.sname}" data-sid="${s.sid}">${s.sname}</option>`).join('');
        }

        populateDeptOptions();
        // attach change handlers to dept selects
        $qa('.cw-dept').forEach(el => {
            el.addEventListener('change', (e) => {
                const idx = e.target.getAttribute('data-idx');
                populateSubjectOptionsFor(idx, e.target.value);
            });
        });

        // Fetch scholar profile to get finalized courses
        const res = await fetch(`${BASE_URL}/scholar/profile/${currentUsername}`);
        scholarProfile = await res.json();

        if (scholarProfile) {
            $q('#scholarName').value = scholarProfile.full_name || '';
            $q('#regNo').value = scholarProfile.registration_number || '';
            $q('#programme').value = scholarProfile.programme || '';

            const rac = scholarProfile.rac_confirmation;
            if (rac) {
                $q('#racConfirmationPanel').hidden = false;
                $q('#confirmedInternalRac').value = rac.selected_parent_rac || '';
                $q('#confirmedExternalRac').value = rac.selected_other_rac || '';
                const momLink = $q('#confirmedRacMom');
                const momStatus = $q('#confirmedRacMomStatus');
                if (rac.mom_file) {
                    const momUrl = `${BASE_URL.replace(/\/api$/, '')}/uploads/${encodeURIComponent(rac.mom_file)}`;
                    momLink.href = momUrl;
                    momLink.hidden = false;
                    momStatus.hidden = true;
                } else {
                    momLink.hidden = true;
                    momStatus.textContent = 'Awaiting supervisor confirmation';
                }
                $q('#confirmedRacCourses').innerHTML = [1, 2, 3, 4].map(index => `
                    <tr>
                        <td>${escapeHtml(rac[`course_code_${index}`] || 'Pending supervisor confirmation')}</td>
                        <td>${escapeHtml(rac[`course_subject_${index}`] || 'Pending supervisor confirmation')}</td>
                    </tr>
                `).join('');
            }
            
            // Set course names from Step 9
            [1, 2, 3, 4].forEach(index => {
                const courseName = $q(`#cw${index}_name`);
                if (courseName) {
                    const courseCode = scholarProfile[`course_${index}`];
                    courseName.textContent = courseCode ? `${courseCode} - ${courseMap[courseCode] || 'Unknown'}` : 'Not Assigned';
                }
            });

            if (!scholarProfile.course_1) {
                const registrationNotice = $q('#registrationNotice');
                if (registrationNotice) registrationNotice.textContent = "Coursework not yet finalized by DC Committee (Step 9).";
                const submitButton = $q('#submitBtn');
                if (submitButton) submitButton.disabled = true;
            }
        }
    } catch (err) {
        console.error('Error loading profile:', err);
    }

    attachEvents();
}

function escapeHtml(value) {
    return String(value || '').replace(/[&<>"']/g, character => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[character]);
}

function evaluateEligibility() {
    const grades = $qa('.cw-grade-dropdown').map(sel => sel.value).filter(g => g);
    const el = $q('#eligibility');
    const fees = $q('#feesStatus') ? $q('#feesStatus').value : '';
    
    if (grades.length === 5) {
        const failMarks = grades.some(g => g === 'F');
        if (failMarks) {
            el.textContent = 'Not Eligible (Fail in one or more subjects)';
            el.className = 'not-eligible small';
        } else {
            if (fees && fees !== 'paid') {
                el.textContent = 'Not Eligible (Fees unpaid)';
                el.className = 'not-eligible small';
            } else {
                el.textContent = 'Eligible (Coursework Completed)';
                el.className = 'eligible small';
            }
        }
    } else {
        if (fees && fees !== 'paid') {
            el.textContent = 'Not Eligible (Fees unpaid)';
            el.className = 'not-eligible small';
        } else {
            el.textContent = 'Pending (Enter all 4 grades)';
            el.className = 'small';
        }
    }
}

function attachEvents() {
    $qa('.cw-grade-dropdown').forEach(el => el.addEventListener('change', evaluateEligibility));
    
    // Add credit input change listeners
    $qa('.cw-credits').forEach(el => {
        el.addEventListener('input', calculateTotalCredits);
    });
    
    // fees status handling
    const feesEl = $q('#feesStatus');
    if (feesEl) {
        feesEl.addEventListener('change', () => {
            const row = $q('#feeReceiptRow');
            if (feesEl.value === 'paid') {
                if (row) row.style.display = 'flex';
            } else {
                if (row) row.style.display = 'none';
            }
            evaluateEligibility();
        });
    }
    // auto grade when marks entered
    $qa('.cw-marks').forEach(inp => {
        inp.addEventListener('input', (e) => {
            const v = Number(e.target.value);
            const idx = e.target.getAttribute('data-idx');
            const grade = gradeFromMarks(v);
            const gradeSel = $q(`.cw-grade-dropdown[data-idx="${idx}"]`);
            if (gradeSel) gradeSel.value = grade;
            evaluateEligibility();
        });
    });
    
    $q('#submitBtn').addEventListener('click', async () => {
        const exam_date = $q('#dateExam').value;
        if (!exam_date) { alert('Please select date of examination'); return; }

        // Validate total credits first
        const validCredits = calculateTotalCredits();
        if (!validCredits) {
            alert('❌ Invalid Credits! The total must be between 15 and 17 credits. Please adjust your course credits.');
            return;
        }

        const courseworks = [];
        for (let i = 1; i <= 5; i++) {
            const dept = $q(`.cw-dept[data-idx="${i}"]`) ? $q(`.cw-dept[data-idx="${i}"]`).value : '';
            const subject = $q(`.cw-subject[data-idx="${i}"]`) ? $q(`.cw-subject[data-idx="${i}"]`).value : '';
            const marks = $q(`.cw-marks[data-idx="${i}"]`).value;
            const grade = $q(`.cw-grade-dropdown[data-idx="${i}"]`).value;
            const year = $q(`.cw-year[data-idx="${i}"]`).value;
            const credits = $q(`.cw-credits[data-idx="${i}"]`).value;
            const file = $q(`.cw-mark-upload[data-idx="${i}"]`).files[0];

            if (!marks || !grade || !year || !credits) { alert(`Please complete details for Course ${i}`); return; }
            courseworks.push({ dept, sid: '', sname: subject, marks: Number(marks), grade });
        }

        // handle fee receipt saving to localStorage (for admin validation)
        const feesStatus = $q('#feesStatus') ? $q('#feesStatus').value : '';
        const feeFile = $q('#feeReceipt') ? $q('#feeReceipt').files[0] : null;

        // handle publication files
        const publication1 = $q('#publication1') ? $q('#publication1').files[0] : null;
        const publication2 = $q('#publication2') ? $q('#publication2').files[0] : null;

        async function saveFeeReceipt() {
            if (!feeFile) return null;
            return new Promise((resolve) => {
                const reader = new FileReader();
                reader.onload = function(e) {
                    try {
                        const receipts = JSON.parse(localStorage.getItem('feeReceipts') || '{}');
                        receipts[currentUsername] = { filename: feeFile.name, dataUrl: e.target.result, validated: false, uploadedAt: new Date().toISOString() };
                        localStorage.setItem('feeReceipts', JSON.stringify(receipts));
                        resolve(true);
                    } catch (err) { resolve(false); }
                };
                reader.readAsDataURL(feeFile);
            });
        }

        async function savePublications() {
            const publications = {};
            if (publication1) {
                publications.pub1 = await new Promise((resolve) => {
                    const reader = new FileReader();
                    reader.onload = (e) => resolve({ filename: publication1.name, dataUrl: e.target.result });
                    reader.readAsDataURL(publication1);
                });
            }
            if (publication2) {
                publications.pub2 = await new Promise((resolve) => {
                    const reader = new FileReader();
                    reader.onload = (e) => resolve({ filename: publication2.name, dataUrl: e.target.result });
                    reader.readAsDataURL(publication2);
                });
            }
            if (Object.keys(publications).length > 0) {
                try {
                    const pubData = JSON.parse(localStorage.getItem('scholarPublications') || '{}');
                    pubData[currentUsername] = { ...publications, uploadedAt: new Date().toISOString() };
                    localStorage.setItem('scholarPublications', JSON.stringify(pubData));
                    return true;
                } catch (err) { return false; }
            }
            return true;
        }

        try {
            await saveFeeReceipt();
            await savePublications();

            const payload = {
                username: currentUsername,
                scholarName: $q('#scholarName').value,
                regNo: $q('#regNo').value,
                programme: $q('#programme').value,
                dateExam: exam_date,
                main_dept: $q('#dept') ? $q('#dept').value : '',
                cgpa: null,
                courseworks: JSON.stringify(courseworks),
                feesStatus
            };

            const res = await fetch(`${BASE_URL}/scholar/upload-docs`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            if (res.ok) {
                alert('✅ Grades submitted. Fee receipt and publications saved.');
                window.location.href = './scholar_dashboard.html';
            } else {
                const txt = await res.text();
                alert('Error uploading grades: ' + txt);
            }
        } catch (err) {
            console.error(err);
            alert('Server error during upload');
        }
    });

    $q('#generateReportBtn').addEventListener('click', () => {
        alert('Report Generated (Preview): Eligibility and Final Grades stored.');
    });
}

// grading mapping function
function gradeFromMarks(marks) {
    if (isNaN(marks)) return '';
    if (marks >= 91) return 'S';
    if (marks >= 81) return 'A';
    if (marks >= 71) return 'B';
    if (marks >= 61) return 'C';
    if (marks >= 51) return 'D';
    if (marks >= 41) return 'E';
    return 'F';
}
function calculateTotalCredits() {
    let total = 0;
    for (let i = 1; i <= 5; i++) {
        const creditsInput = $q(`.cw-credits[data-idx="${i}"]`);
        if (creditsInput && creditsInput.value) {
            total += parseInt(creditsInput.value) || 0;
        }
    }
    
    const totalDisplay = $q('#totalCreditsDisplay');
    const creditsStatus = $q('#creditsStatus');
    
    if (totalDisplay) totalDisplay.textContent = total;
    
    if (creditsStatus) {
        if (total >= 15 && total <= 17) {
            creditsStatus.textContent = `✓ Valid (${total} Credits)`;
            creditsStatus.style.background = '#dcfce7';
            creditsStatus.style.color = '#166534';
        } else if (total === 0) {
            creditsStatus.textContent = '⚠️ Minimum 15 credits';
            creditsStatus.style.background = '#fef3c7';
            creditsStatus.style.color = '#92400e';
        } else {
            creditsStatus.textContent = total < 15
                ? `❌ Invalid (Need ${15 - total} more)`
                : '❌ Invalid (Maximum 17 credits)';
            creditsStatus.style.background = '#fee2e2';
            creditsStatus.style.color = '#dc2626';
        }
    }
    
    return total >= 15 && total <= 17;
}
init();

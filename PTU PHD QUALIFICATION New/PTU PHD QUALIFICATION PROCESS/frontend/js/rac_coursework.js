const RAC_COURSEWORK_API = '/api';
const racScholarUsername = localStorage.getItem('username') || '';
let racCoursework = null;
let racCourseworkAvailable = false;
let courseworkSubmission = null;

function racElement(selector) {
    return document.querySelector(selector);
}

function escapeRacHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, character => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[character]);
}

function courseworkGrade(marks) {
    if (marks >= 91) return 'S';
    if (marks >= 81) return 'A';
    if (marks >= 71) return 'B';
    if (marks >= 61) return 'C';
    if (marks >= 51) return 'D';
    if (marks >= 41) return 'E';
    return 'F';
}

function courseworkLocked() {
    return courseworkSubmission?.status === 'PENDING_SUPERVISOR_REVIEW' ||
        courseworkSubmission?.status === 'PENDING_DEPARTMENT_SCRUTINY' ||
        courseworkSubmission?.status === 'PENDING_HOD_REVIEW' ||
        courseworkSubmission?.status === 'QUALIFIED';
}

function courseworkEntryDisabled() {
    return !racCourseworkAvailable || courseworkLocked() || racElement('#feesStatus')?.value !== 'paid';
}

function updateCourseworkFormGate() {
    const disabled = courseworkEntryDisabled();
    const feesStatus = racElement('#feesStatus')?.value || '';
    racElement('#feesStatus').disabled = !racCourseworkAvailable || courseworkLocked();
    const feeReceiptRow = racElement('#feeReceiptRow');
    if (feeReceiptRow) feeReceiptRow.style.display = feesStatus === 'paid' ? 'flex' : 'none';
    document.querySelectorAll('.rac-course-marks, .rac-course-year, .rac-course-file').forEach(input => {
        input.disabled = disabled;
    });
    ['#dateExam', '#feeReceipt', '#publication1', '#publication2', '#generateReportBtn', '#submitBtn']
        .forEach(selector => {
            const element = racElement(selector);
            if (element) element.disabled = disabled;
        });
    const notice = racElement('#feeGateNotice');
    if (notice) {
        notice.textContent = !racCourseworkAvailable
            ? 'Coursework entry will be enabled after your Research Director-approved RAC assignment is available.'
            : courseworkLocked()
                ? 'Your results are in the approval workflow and cannot be changed.'
            : feesStatus === 'paid'
                ? 'Fees marked Paid. Coursework entry and submission are enabled.'
                : 'Select Paid to enable grade entry and result uploads.';
    }
}

function renderRacCoursework(courses) {
    const rows = racElement('#racCourseworkRows');
    rows.innerHTML = [1, 2, 3, 4].map(index => {
        const course = courses[index - 1];
        const locked = courseworkEntryDisabled();
        const submitted = courseworkSubmission?.courses?.find(item => item.index === index);
        const marks = submitted?.marks ?? '';
        const grade = submitted?.grade ?? (marks === '' ? '' : courseworkGrade(Number(marks)));
        return `<tr>
            <td>${index}</td>
            <td>${escapeRacHtml(course.department)}</td>
            <td>${escapeRacHtml(course.code)} - ${escapeRacHtml(course.name)}</td>
            <td><input class="rac-course-marks" data-index="${index}" type="number" min="0" max="100" step="0.01" value="${escapeRacHtml(marks)}" ${locked ? 'disabled' : ''} required></td>
            <td><input class="rac-course-grade" data-index="${index}" value="${escapeRacHtml(grade)}" readonly aria-label="Calculated grade for course ${index}"></td>
            <td>${escapeRacHtml(course.credits)} credits</td>
            <td><input class="rac-course-year" data-index="${index}" type="number" min="2000" max="${new Date().getFullYear()}" value="${escapeRacHtml(submitted?.year ?? '')}" ${locked ? 'disabled' : ''} required></td>
            <td>${submitted?.file ? `<a href="/uploads/${encodeURIComponent(submitted.file)}" target="_blank" rel="noopener">Open submitted file</a><br>` : ''}<input class="rac-course-file" data-index="${index}" type="file" accept="application/pdf,image/jpeg,image/png" ${locked ? 'disabled' : ''} ${submitted?.file ? '' : 'required'}></td>
        </tr>`;
    }).join('');

    document.querySelectorAll('.rac-course-marks').forEach(input => {
        input.addEventListener('input', () => {
            const value = input.value;
            const grade = racElement(`.rac-course-grade[data-index="${input.dataset.index}"]`);
            grade.value = value === '' ? '' : courseworkGrade(Number(value));
            updateCourseworkEligibility();
        });
    });
}

function updateCourseworkEligibility() {
    const status = racElement('#eligibility');
    if (!status) return;
    const marks = [...document.querySelectorAll('.rac-course-marks')].map(input => input.value);
    if (racElement('#feesStatus')?.value !== 'paid') {
        status.textContent = 'Select Paid for fees before entering or submitting coursework results.';
        status.className = 'small';
        return;
    }
    if (marks.some(value => value === '')) {
        status.textContent = 'Enter marks for all four courses.';
        status.className = 'small';
        return;
    }
    const hasFail = marks.some(value => courseworkGrade(Number(value)) === 'F');
    status.textContent = hasFail ? 'At least one course has grade F; supervisor verification is still required.' : 'Marks and grades entered. Awaiting supervisor verification after submission.';
    status.className = hasFail ? 'not-eligible small' : 'small';
}

async function loadRacCoursework() {
    if (!racScholarUsername) throw new Error('No logged-in scholar found.');
    const registrationResponse = await fetch(
        `${RAC_COURSEWORK_API}/scholar/registered-courseworks/${encodeURIComponent(racScholarUsername)}`
    );
    const registration = await registrationResponse.json();
    if (!registrationResponse.ok) {
        throw new Error(registration.error || 'Complete course registration before opening Scholar Details.');
    }
    const response = await fetch(`${RAC_COURSEWORK_API}/scholar/coursework/${encodeURIComponent(racScholarUsername)}`);
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Could not load RAC-confirmed coursework.');
    racCoursework = result.rac;
    courseworkSubmission = result.coursework_submission;

    racElement('#username').value = racScholarUsername;
    racElement('#scholarName').value = racCoursework.full_name || '';
    racElement('#regNo').value = racCoursework.registration_number || '';
    racElement('#programme').value = racCoursework.programme || '';
    racElement('#dept').value = racCoursework.rac_department || '';
    racElement('#feesStatus').value = courseworkSubmission?.fees_status || '';

    const racPanel = racElement('#racConfirmationPanel');
    if (racPanel) {
        racPanel.hidden = false;
        racElement('#confirmedInternalRac').value = racCoursework.selected_parent_rac || '';
        racElement('#confirmedExternalRac').value = racCoursework.selected_other_rac || '';
        const momLink = racElement('#confirmedRacMom');
        if (racCoursework.mom_file) {
            momLink.href = `${RAC_COURSEWORK_API.replace(/\/api$/, '')}/uploads/${encodeURIComponent(racCoursework.mom_file)}`;
            momLink.hidden = false;
            racElement('#confirmedRacMomStatus').hidden = true;
        }
    }

    const courses = [1, 2, 3, 4].map(index => ({
        department: racCoursework.rac_department,
        code: racCoursework[`course_code_${index}`],
        name: racCoursework[`course_subject_${index}`],
        credits: racCoursework[`course_credit_${index}`]
    }));
    const registeredCredits = [1, 2, 3, 4].map(index =>
        Number(registration[`coursework_${index}_credits`])
    );
    if (courses.some((course, index) =>
        registration[`coursework_${index + 1}_subject_id`] !== course.code ||
        registration[`coursework_${index + 1}_subject`] !== course.name ||
        !registration[`coursework_${index + 1}_faculty`] ||
        registeredCredits[index] !== Number(course.credits)
    ) || registeredCredits.some(credit => ![3, 4].includes(credit)) ||
        registeredCredits.reduce((total, credit) => total + credit, 0) !== 15) {
        throw new Error('Complete registration for all four RAC-assigned courses and select a faculty member for each before opening Scholar Details.');
    }
    if (courses.some(course => !course.code || !course.name || !Number(course.credits))) {
        throw new Error('Your supervisor must select all four courses and assign their credits in RAC Confirmation before you can enter results.');
    }
    racCourseworkAvailable = true;
    renderRacCoursework(courses);

    const status = racElement('#racCourseworkStatus');
    const submitButton = racElement('#submitBtn');
    if (courseworkSubmission?.status === 'PENDING_SUPERVISOR_REVIEW') {
        status.textContent = 'Your coursework results and files are awaiting supervisor verification.';
        submitButton.disabled = true;
    } else if (courseworkSubmission?.status === 'PENDING_DEPARTMENT_SCRUTINY') {
        status.textContent = 'Your supervisor verified this submission. It is awaiting department scrutinizer review.';
        submitButton.disabled = true;
    } else if (courseworkSubmission?.status === 'PENDING_HOD_REVIEW') {
        status.textContent = 'Your supervisor and department scrutinizer verified this submission. It is awaiting HOD approval.';
        submitButton.disabled = true;
    } else if (courseworkSubmission?.status === 'QUALIFIED') {
        status.textContent = `Approved by your department HOD${courseworkSubmission.hod_reviewed_at ? ` on ${courseworkSubmission.hod_reviewed_at}` : ''}.`;
        submitButton.disabled = true;
    } else {
        if (courseworkSubmission?.status === 'REVISION_REQUESTED') {
            status.textContent = `Revision requested: ${courseworkSubmission.revision_notes || 'Please review the coursework and resubmit.'}`;
        }
        submitButton.disabled = false;
    }
    updateCourseworkFormGate();
}

async function submitRacCoursework() {
    if (racElement('#feesStatus').value !== 'paid') {
        racElement('#racCourseworkStatus').textContent = 'Select Paid for fees before submitting coursework results.';
        updateCourseworkFormGate();
        return;
    }
    const examDate = racElement('#dateExam').value;
    if (!examDate) {
        racElement('#racCourseworkStatus').textContent = 'Enter the examination date.';
        return;
    }
    const formData = new FormData();
    formData.append('username', racScholarUsername);
    formData.append('exam_date', examDate);
    formData.append('fees_status', racElement('#feesStatus').value);
    for (let index = 1; index <= 4; index += 1) {
        const marks = racElement(`.rac-course-marks[data-index="${index}"]`);
        const year = racElement(`.rac-course-year[data-index="${index}"]`);
        const file = racElement(`.rac-course-file[data-index="${index}"]`)?.files[0];
        if (!marks || marks.value === '' || Number(marks.value) < 0 || Number(marks.value) > 100 ||
            !year || !year.value || !file) {
            racElement('#racCourseworkStatus').textContent = `Enter valid marks and examination year and attach a result file for Course ${index}.`;
            return;
        }
        formData.append(`coursework_${index}_marks`, marks.value);
        formData.append(`coursework_${index}_year`, year.value);
        formData.append(`mark${index}`, file);
    }
    ['feeReceipt', 'publication1', 'publication2'].forEach(id => {
        const file = racElement(`#${id}`)?.files[0];
        if (file) formData.append(id, file);
    });

    const button = racElement('#submitBtn');
    const status = racElement('#racCourseworkStatus');
    button.disabled = true;
    status.textContent = 'Submitting coursework results for the approval workflow...';
    try {
        const response = await fetch(
            `${RAC_COURSEWORK_API}/scholar/coursework/submit?username=${encodeURIComponent(racScholarUsername)}`,
            { method: 'POST', body: formData }
        );
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Coursework submission failed.');
        status.textContent = result.message;
        await loadRacCoursework();
    } catch (error) {
        status.textContent = error.message;
        button.disabled = false;
    }
}

racElement('#submitBtn').addEventListener('click', submitRacCoursework);
racElement('#feesStatus').addEventListener('change', () => {
    updateCourseworkFormGate();
    updateCourseworkEligibility();
});
racElement('#generateReportBtn')?.addEventListener('click', () => {
    alert('Coursework summary is ready to submit for department approval.');
});

loadRacCoursework().catch(error => {
    racElement('#racCourseworkStatus').textContent = error.message;
    racElement('#racCourseworkStatus').className = 'error';
    racElement('#submitBtn').disabled = true;
    updateCourseworkFormGate();
});

const BASE_URL = '/api';
let currentUsername = localStorage.getItem('username') || '';

document.addEventListener('DOMContentLoaded', function() {
    if (!currentUsername || localStorage.getItem('role') !== 'scholar') {
        window.location.href = '../index.html';
        return;
    }
    loadDashboardStatus();
    loadResearchDirectorApprovalNotice();
    loadCourseworkQualificationNotice();
});

async function loadCourseworkQualificationNotice() {
    const notice = document.getElementById('courseworkQualificationNotice');
    if (!notice) return;
    try {
        const response = await fetch(`${BASE_URL}/coursework-notifications/${encodeURIComponent(currentUsername)}`);
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Could not load coursework qualification alerts.');
        const notification = (result.notifications || []).find(item => item.notification_type === 'COURSEWORK_QUALIFIED');
        notice.textContent = notification
            ? notification.message
            : 'No coursework qualification alerts yet. Your important alerts will appear here.';
    } catch (error) {
        notice.textContent = `Coursework alerts unavailable: ${error.message}`;
    }
}

async function loadResearchDirectorApprovalNotice() {
    const notice = document.getElementById('directorApprovalNotice');
    if (!notice) return;
    try {
        const response = await fetch(`${BASE_URL}/scholar/coursework/${encodeURIComponent(currentUsername)}`);
        if (response.ok) {
            notice.textContent = 'Approved by Research Director';
            notice.style.color = '#166534';
            return;
        }
        if (response.status === 404) {
            notice.textContent = 'Awaiting Research Director approval';
            notice.style.color = '#92400e';
            return;
        }
        const result = await response.json();
        throw new Error(result.error || 'Could not check Research Director approval.');
    } catch (error) {
        notice.textContent = `Approval status unavailable: ${error.message}`;
        notice.style.color = '#b91c1c';
    }
}

async function updateCourseRegistrationGate(username, qualified) {
      const button = document.getElementById('scholarDetailsButton');
      const notice = document.getElementById('scholarDetailsGateNotice');
      if (!button || !notice) return false;

      button.disabled = true;
      try {
          const response = await fetch(`${BASE_URL}/scholar/registered-courseworks/${encodeURIComponent(username)}`);
          if (response.status === 404) {
              notice.textContent = qualified
                  ? 'You have been qualified by the HOD. Your scholar account is now read-only.'
                  : 'Complete course registration and examination process to enable Scholar Details.';
              notice.style.color = qualified ? '#166534' : '#92400e';
              return false;
          }
          const registration = await response.json();
          if (!response.ok) throw new Error(registration.error || 'Could not verify coursework registration.');

          const credits = [1, 2, 3, 4].map(index => Number(registration[`coursework_${index}_credits`]));
          const complete = [1, 2, 3, 4].every(index =>
              registration[`coursework_${index}_subject_id`] &&
              registration[`coursework_${index}_subject`] &&
              registration[`coursework_${index}_faculty`] &&
              [3, 4, 5].includes(credits[index - 1])
          ) && credits.reduce((total, value) => total + value, 0) >= 15 &&
              credits.reduce((total, value) => total + value, 0) <= 17;

          if (qualified) {
              notice.textContent = 'You have been qualified by the HOD. Your scholar account is now read-only.';
              notice.style.color = '#166534';
          } else if (complete) {
              notice.textContent = 'Course registration is complete. Scholar Details is now enabled.';
              notice.style.color = '#166534';
              button.disabled = false;
          } else {
              notice.textContent = 'Complete all four course registrations, select a faculty member for each, and confirm the assigned credits to enable Scholar Details.';
              notice.style.color = '#92400e';
          }
          return complete;
      } catch (error) {
          notice.textContent = `Course registration status unavailable: ${error.message}`;
          notice.style.color = '#b91c1c';
          return false;
      } finally {
          if (qualified) {
              document.querySelectorAll('.scholar-write-action').forEach(action => {
                  if (action.tagName === 'A') {
                      action.setAttribute('aria-disabled', 'true');
                      action.style.pointerEvents = 'none';
                      action.style.opacity = '0.55';
                  } else {
                      action.disabled = true;
                  }
              });
          }
      }
}

function lockQualifiedScholarDashboard() {
      document.querySelectorAll('.scholar-write-action').forEach(action => {
          if (action.tagName === 'A') {
              action.setAttribute('aria-disabled', 'true');
              action.style.pointerEvents = 'none';
              action.style.opacity = '0.55';
          } else {
              action.disabled = true;
          }
      });
}

function goToProfile() {
    window.location.href = "./scholar_profile.html";
}

function goToStatus() {
    window.location.href = "./status.html";
}

function goToUpload() {
    window.location.href = "./scholar_details.html";
}

function goToRegistration() {
    window.location.href = "./coursework_registration.html";
}

function goToNotifications() {
    window.location.href = "./notifications.html";
}

function goBackToResearchDirector() {
    const host = window.location.hostname || 'localhost'; window.location.href = 'http://' + host + ':8000/#rd';
}

function logout() {
    goBackToResearchDirector();
}

// Generate and Download PDF Document in Official Format
async function generateDocumentPDF() {
    try {
        const script = document.createElement('script');
        script.src = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
        script.onload = async function() {
            const { jsPDF } = window.jspdf;
            const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

            const renderPdfContent = async (startY) => {
                const leftCol = 15;
                const fieldCol = 70;
                const lineHeight = 7;
                let yPos = startY;

                doc.setFontSize(10);
                doc.setFont(undefined, 'normal');

                let profileData = {
                    name: 'N/A',
                    registration: 'N/A',
                    programme: 'N/A',
                    broadArea: 'N/A',
                    researchTitle: 'N/A',
                    department: 'N/A'
                };
                let submissionData = null;
                let gradesData = null;
                let examDate = 'N/A';
                let cgpaValue = 'N/A';
                let consolidatedAvg = null;
                let consolidatedEligible = false;
                let courseworkEligible = false;
                let overallEligible = false;
                let courseworkRows = [];

                try {
                    const submissionRes = await fetch(`${BASE_URL}/scholar/submission-status/${currentUsername}`);
                    if (submissionRes.ok) {
                        submissionData = await submissionRes.json();
                    } else {
                        const gradesRes = await fetch(`${BASE_URL}/scholar/grades/${currentUsername}`);
                        if (gradesRes.ok) {
                            gradesData = await gradesRes.json();
                        }
                    }
                } catch (error) {
                    console.error('Error fetching submission data:', error);
                }

                try {
                    if (submissionData) {
                        profileData = {
                            name: submissionData.scholar_name || 'N/A',
                            registration: submissionData.registration_no || 'N/A',
                            programme: submissionData.programme || 'N/A',
                            broadArea: submissionData.broad_area || submissionData.department || 'N/A',
                            researchTitle: submissionData.research_title || 'N/A',
                            department: submissionData.department || 'N/A'
                        };
                    } else {
                        const profileRes = await fetch(`${BASE_URL}/scholar/profile/${currentUsername}`);
                        if (profileRes.ok) {
                            const profile = await profileRes.json();
                            profileData = {
                                name: profile.full_name || 'N/A',
                                registration: profile.registration_number || 'N/A',
                                programme: profile.programme || 'N/A',
                                broadArea: profile.broad_area || 'N/A',
                                researchTitle: profile.research_title || 'N/A',
                                department: profile.department || 'N/A'
                            };
                        }
                    }
                } catch (error) {
                    console.error('Error fetching profile:', error);
                }

                const departmentHeading = (() => {
                    const broad = (profileData.broadArea || '').toString().trim();
                    if (!broad) return 'DEPARTMENT OF INFORMATION TECHNOLOGY';
                    const lower = broad.toLowerCase();
                    if (lower === 'cse' || lower.includes('computer science')) {
                        return 'DEPARTMENT OF COMPUTER SCIENCE AND ENGINEERING';
                    }
                    return `DEPARTMENT OF ${broad.toUpperCase()}`;
                })();

                doc.setFontSize(11);
                doc.setFont(undefined, 'bold');
                doc.text(departmentHeading, 105, yPos, { align: 'center' });
                yPos += 5;
                doc.setFontSize(10);
                doc.text('PUDUCHERRY TECHNOLOGICAL UNIVERSITY', 105, yPos, { align: 'center' });
                yPos += 5;
                doc.text('PUDUCHERRY - 605014', 105, yPos, { align: 'center' });
                yPos += 8;
                const yearLabel = new Date().getFullYear();
                doc.text(`QUALIFYING EXAMINATION - NOVEMBER ${yearLabel}`, 105, yPos, { align: 'center' });
                yPos += 5;
                doc.text('INDIVIDUAL EVALUATION SHEET', 105, yPos, { align: 'center' });
                yPos += 5;
                doc.setDrawColor(0);
                doc.line(15, yPos, 195, yPos);

                yPos += 10;
                doc.setFontSize(10);
                doc.setFont(undefined, 'normal');

                const gradePoints = { S: 10, A: 9, B: 8, C: 7, D: 6, E: 5, F: 0 };
                const eligibilityRank = { S: 1, A: 2, B: 3, C: 4, D: 5, E: 6, F: 7 };
                let courseworkGrades = [];

                if (submissionData) {
                    examDate = submissionData.exam_date || examDate;
                    courseworkGrades = [
                        submissionData.coursework_1_grade,
                        submissionData.coursework_2_grade,
                        submissionData.coursework_3_grade,
                        submissionData.coursework_4_grade
                    ];
                    courseworkRows = [
                        { dept: submissionData.coursework_1_dept, subject: submissionData.coursework_1_subject, marks: submissionData.coursework_1_marks, grade: submissionData.coursework_1_grade, year: submissionData.coursework_1_year },
                        { dept: submissionData.coursework_2_dept, subject: submissionData.coursework_2_subject, marks: submissionData.coursework_2_marks, grade: submissionData.coursework_2_grade, year: submissionData.coursework_2_year },
                        { dept: submissionData.coursework_3_dept, subject: submissionData.coursework_3_subject, marks: submissionData.coursework_3_marks, grade: submissionData.coursework_3_grade, year: submissionData.coursework_3_year },
                        { dept: submissionData.coursework_4_dept, subject: submissionData.coursework_4_subject, marks: submissionData.coursework_4_marks, grade: submissionData.coursework_4_grade, year: submissionData.coursework_4_year }
                    ];
                    const points = courseworkGrades
                        .map(g => gradePoints[String(g || '').toUpperCase()] ?? null)
                        .filter(v => v !== null);
                    if (points.length === 4) {
                        cgpaValue = (points.reduce((sum, v) => sum + v, 0) / points.length).toFixed(2);
                    }
                    courseworkEligible = courseworkGrades.every(g => (eligibilityRank[String(g || '').toUpperCase()] || 99) <= 4);

                    const consolidatedMarks = [
                        submissionData.chairman_marks,
                        submissionData.internal_expert_1_marks,
                        submissionData.internal_expert_2_marks,
                        submissionData.supervisor_marks
                    ]
                        .map(mark => Number(mark))
                        .filter(mark => !isNaN(mark));
                    if (consolidatedMarks.length === 4) {
                        consolidatedAvg = (consolidatedMarks.reduce((sum, v) => sum + v, 0) / consolidatedMarks.length).toFixed(2);
                        consolidatedEligible = parseFloat(consolidatedAvg) >= 65;
                    }
                } else if (gradesData) {
                    examDate = gradesData.dateExam || examDate;
                    courseworkGrades = [
                        gradesData.subject1_grade,
                        gradesData.subject2_grade,
                        gradesData.subject3_grade,
                        gradesData.subject4_grade
                    ];
                    courseworkRows = [
                        { dept: gradesData.subject1_dept || 'N/A', subject: gradesData.subject1_name || 'N/A', marks: gradesData.subject1_marks || 'N/A', grade: gradesData.subject1_grade || 'N/A', year: gradesData.subject1_year || 'N/A' },
                        { dept: gradesData.subject2_dept || 'N/A', subject: gradesData.subject2_name || 'N/A', marks: gradesData.subject2_marks || 'N/A', grade: gradesData.subject2_grade || 'N/A', year: gradesData.subject2_year || 'N/A' },
                        { dept: gradesData.subject3_dept || 'N/A', subject: gradesData.subject3_name || 'N/A', marks: gradesData.subject3_marks || 'N/A', grade: gradesData.subject3_grade || 'N/A', year: gradesData.subject3_year || 'N/A' },
                        { dept: gradesData.subject4_dept || 'N/A', subject: gradesData.subject4_name || 'N/A', marks: gradesData.subject4_marks || 'N/A', grade: gradesData.subject4_grade || 'N/A', year: gradesData.subject4_year || 'N/A' }
                    ];
                    const points = courseworkGrades
                        .map(g => gradePoints[String(g || '').toUpperCase()] ?? null)
                        .filter(v => v !== null);
                    if (points.length === 4) {
                        cgpaValue = (points.reduce((sum, v) => sum + v, 0) / points.length).toFixed(2);
                    }
                    courseworkEligible = courseworkGrades.every(g => (eligibilityRank[String(g || '').toUpperCase()] || 99) <= 4);
                }

                overallEligible = courseworkEligible && consolidatedEligible;

                const renderField = (label, value) => {
                    doc.setFont(undefined, 'bold');
                    doc.text(label, leftCol, yPos);
                    doc.setFont(undefined, 'normal');
                    doc.text(`: ${value}`, fieldCol, yPos);
                    yPos += lineHeight;
                };

                renderField('Name of the Scholar', profileData.name);
                renderField('Registration Number', profileData.registration);
                renderField('Programme', profileData.programme);
                renderField('Broad Area of Research', profileData.broadArea);
                renderField('Title of Research', profileData.researchTitle);
                renderField('Date of Examination', examDate);

                yPos += 4;
                doc.setFontSize(9);
                doc.setFont(undefined, 'bold');
                doc.text('Coursework Details', leftCol, yPos);
                yPos += 6;
                doc.setFont(undefined, 'bold');
                doc.setFontSize(8);
                const headers = ['Dept', 'Subject', 'Marks', 'Grade', 'Year'];
                const cols = [leftCol + 1, leftCol + 40, leftCol + 105, leftCol + 140, leftCol + 170];
                headers.forEach((text, index) => doc.text(text, cols[index], yPos));
                yPos += 4;
                doc.setLineWidth(0.2);
                const courseworkBoxTop = yPos - 6;
                const rowHeight = 5;
                const courseworkBoxHeight = 4 + courseworkRows.length * rowHeight + 4;
                doc.rect(leftCol - 2, courseworkBoxTop - 2, 180, courseworkBoxHeight);

                courseworkRows.forEach((row) => {
                    doc.setFont(undefined, 'normal');
                    doc.text(row.dept || 'N/A', cols[0], yPos);
                    doc.text(String(row.subject || 'N/A'), cols[1], yPos);
                    doc.text(String(row.marks !== undefined && row.marks !== null ? row.marks : 'N/A'), cols[2], yPos);
                    doc.text(String(row.grade || 'N/A'), cols[3], yPos);
                    doc.text(String(row.year || 'N/A'), cols[4], yPos);
                    yPos += 5;
                });

                yPos += 6;
                doc.setFontSize(9);
                doc.setFont(undefined, 'bold');
                doc.text('Coursework Eligibility', leftCol, yPos);
                yPos += 5;
                doc.setFont(undefined, 'normal');
                doc.text(`Scholar is eligible in coursework: ${courseworkEligible ? 'YES' : 'NO'}`, leftCol, yPos);

                yPos += 12;
                doc.setFont(undefined, 'bold');
                doc.text('CGPA', leftCol, yPos);
                doc.setFont(undefined, 'normal');
                const cgpaString = `${cgpaValue}`;
                const cgpaStartX = leftCol + 20;
                for (let i = 0; i < Math.max(5, cgpaString.length); i++) {
                    const x = cgpaStartX + i * 10;
                    doc.rect(x, yPos - 5, 8, 8);
                    if (i < cgpaString.length) {
                        doc.text(cgpaString[i], x + 2.5, yPos + 2.5);
                    }
                }

                yPos += 14;
                doc.setFont(undefined, 'bold');
                doc.text('Consolidated Mark', leftCol, yPos);
                doc.setFont(undefined, 'normal');
                const consolidatedMarkText = consolidatedAvg !== null ? `${consolidatedAvg}` : 'N/A';
                doc.text(`: ${consolidatedMarkText}`, fieldCol, yPos);

                yPos += 8;
                doc.setFont(undefined, 'normal');
                doc.text(`Scholar is eligible in consolidated: ${consolidatedEligible ? 'YES' : 'NO'}`, leftCol, yPos);

                yPos += 12;
                doc.setFontSize(9);
                doc.setFont(undefined, 'bold');
                doc.text('Overall Qualifying Examination Status', leftCol, yPos);
                yPos += 5;
                doc.setFont(undefined, 'normal');
                const finalEligibleText = overallEligible ? 'Eligible' : 'Not eligible';
                doc.text(`Final result: ${finalEligibleText}`, leftCol, yPos);
                yPos += 8;
                const yesX = leftCol;
                const noX = leftCol + 70;
                doc.rect(yesX, yPos - 3, 5, 5);
                doc.text('YES', yesX + 8, yPos + 1);
                doc.rect(noX, yPos - 3, 5, 5);
                doc.text('NO', noX + 8, yPos + 1);

                if (overallEligible) {
                    doc.setFillColor(0, 0, 0);
                    doc.rect(yesX, yPos - 3, 5, 5, 'F');
                    doc.setTextColor(255, 255, 255);
                    doc.text('✓', yesX + 1, yPos + 3);
                    doc.setTextColor(0, 0, 0);
                } else {
                    doc.setFillColor(0, 0, 0);
                    doc.rect(noX, yPos - 3, 5, 5, 'F');
                    doc.setTextColor(255, 255, 255);
                    doc.text('✓', noX + 1, yPos + 3);
                    doc.setTextColor(0, 0, 0);
                }

                yPos += 15;
                doc.setFontSize(8);
                const noteText = '*The Ph.D. scholar is required to secure a minimum score of 60 out of 100 in the Qualifying Examination to be eligible for confirmation of Provisional Registration.';
                const noteWrapped = doc.splitTextToSize(noteText, 180);
                doc.text(noteWrapped, leftCol, yPos);

                yPos += noteWrapped.length * 5 + 20;
                const pageHeight = doc.internal.pageSize.getHeight ? doc.internal.pageSize.getHeight() : doc.internal.pageSize.height;
                const bottomMargin = 20;
                const lineGap = 16;
                doc.setFontSize(9);
                doc.setFont(undefined, 'bold');
                const signatures = [
                    'SIGNATURE OF THE INTERNAL EXPERT MEMBER 1',
                    'SIGNATURE OF THE INTERNAL EXPERT MEMBER 2',
                    'SIGNATURE OF THE SUPERVISOR',
                    'SIGNATURE OF THE EXTERNAL EXPERT MEMBER',
                    'SIGNATURE OF THE CHAIRMAN'
                ];

                signatures.forEach((label, index) => {
                    if (yPos + lineGap > pageHeight - bottomMargin) {
                        doc.addPage();
                        yPos = 20;
                        doc.setFontSize(9);
                        doc.setFont(undefined, 'bold');
                    }
                    doc.text(label, leftCol, yPos);
                    yPos += lineGap;
                    yPos += 6;
                });

                doc.save(`Evaluation_Sheet_${currentUsername}_${new Date().toISOString().split('T')[0]}.pdf`);
                alert('Evaluation sheet generated and downloaded successfully!');
            };

            const logoImage = new Image();
            logoImage.src = '../images/PTU_logo.jpeg';
            logoImage.onload = async () => {
                doc.addImage(logoImage, 'JPEG', 85, 10, 40, 40);
                await renderPdfContent(55);
            };
            logoImage.onerror = async () => {
                console.warn('PDF logo image failed to load. Rendering without logo.');
                await renderPdfContent(20);
            };
        };

        document.head.appendChild(script);
    } catch (error) {
        console.error('Error generating PDF:', error);
        alert('Error generating PDF: ' + error.message);
    }
}

// Fetch and show latest submission status for a scholar (Updated for 12-step flow)
async function loadDashboardStatus() {
    const username = localStorage.getItem('username') || '';
    if (!username) return;
    
    try {
        const res = await fetch(`${BASE_URL}/scholar/profile/${username}`);
        if (!res.ok) return;
        const scholar = await res.json();
        const qualified = String(scholar.coursework_status || '').toUpperCase() === 'QUALIFIED' ||
            String(scholar.overall_status || '').toUpperCase() === 'QUALIFIED';
        const registrationComplete = await updateCourseRegistrationGate(username, qualified);
        if (qualified) lockQualifiedScholarDashboard();
        
        // Update Status Card
        const statusDetails = document.getElementById('statusDetails');
        if (statusDetails) {
            statusDetails.innerHTML = `
                <strong>Status:</strong> ${scholar.overall_status || 'Initial'}<br/>
                <strong>Doc Status:</strong> ${scholar.document_status || 'None'}<br/>
                <strong>Interview:</strong> ${scholar.interview_status || 'Pending'}${qualified ? '<br/><strong>Coursework qualification:</strong> HOD approved — read-only account' : ''}
            `;
        }

        // Update Progress Bar (Steps 1 to 12)
        const totalSteps = 12;
        let currentStep = 0;
        
        // Mapping overall_status to the 12-step flow
        if (scholar.overall_status === 'Pending Scrutiny' || scholar.document_status === 'Uploaded') currentStep = 1;
        if (scholar.overall_status === 'Eligible for Interview' || scholar.document_status === 'Verified') currentStep = 2;
        if (scholar.interview_status === 'Completed') currentStep = 3;
        if (scholar.overall_status === 'Selection Done') currentStep = 4;
        if (scholar.dc_status === 'Scheduled' || scholar.overall_status === 'DC Scheduled') currentStep = 5;
        if (scholar.coursework_status === 'Suggested') currentStep = 7;
        if (scholar.coursework_status === 'Approved' || scholar.overall_status === 'Approved') currentStep = 9;
        if (scholar.coursework_status === 'Assigned' || scholar.overall_status === 'Coursework Assigned') currentStep = 10;
        if (qualified || scholar.overall_status === 'Qualified') currentStep = 11;
        if (scholar.overall_status === 'PhD Qualification Complete') currentStep = 12;

        const progressLine = document.getElementById('progress-line');
        if (progressLine) {
            const width = ((currentStep - 1) / (totalSteps - 1)) * 100;
            progressLine.style.width = `${Math.max(0, width)}%`;
        }

        document.querySelectorAll('.step-dot').forEach((dot) => {
            const stepNum = parseInt(dot.getAttribute('data-step'));
            const dotDiv = dot.querySelector('div');
            if (stepNum <= currentStep) {
                dotDiv.style.background = '#004aad';
                dotDiv.style.color = 'white';
            } else {
                dotDiv.style.background = '#e2e8f0';
                dotDiv.style.color = '#475569';
            }
        });

        // Special Phase 4 message (Step 4 Requirement)
        if (scholar.overall_status === 'Selection Done' || currentStep >= 4) {
            if (statusDetails && !statusDetails.innerHTML.includes('Verification Done')) {
                statusDetails.innerHTML += `<div id="msg-step4" style="color: #059669; font-weight: bold; margin-top: 10px; padding: 10px; background: #ecfdf5; border-radius: 8px; border-left: 4px solid #10b981;">✓ Verification Done and Validation Complete</div>`;
            }
        }
        
        // Special Step 12 message
        if (scholar.overall_status === 'PhD Qualification Complete' || currentStep === 12) {
             if (statusDetails && !statusDetails.innerHTML.includes('All works completed')) {
                statusDetails.innerHTML += `<div id="msg-step12" style="color: #1d4ed8; font-weight: bold; margin-top: 10px; padding: 10px; background: #eff6ff; border-radius: 8px; border-left: 4px solid #3b82f6;">🎓 All works completed..proceed for the next process</div>`;
             }
        }


        // Enable/Disable buttons
        const btnFinalUpload = document.getElementById('btn-final-upload');
        const step11Card = document.getElementById('step11-card');
        const step1Card = document.getElementById('step1-card');

        if (scholar.coursework_status === 'Assigned' && registrationComplete) {
            btnFinalUpload.disabled = false;
            if (step11Card) {
                step11Card.style.opacity = '1';
                // Update step 11 content to show approved courseworks (from Step 1 registration)
                if (scholar.course_1) {
                    step11Card.innerHTML = `
                        <h3>11. Coursework Results</h3>
                        <p>Submit your exam scores for the following courseworks (selected in Step 1):</p>
                        <ul style="padding-left: 20px; text-align: left; font-size: 0.9rem;">
                            <li>${scholar.course_1 || ''} - ${scholar.course_1_name || ''}</li>
                            <li>${scholar.course_2 || ''} - ${scholar.course_2_name || ''}</li>
                            <li>${scholar.course_3 || ''} - ${scholar.course_3_name || ''}</li>
                            <li>${scholar.course_4 || ''} - ${scholar.course_4_name || ''}</li>
                        </ul>
                        <button class="btn" id="btn-final-upload" onclick="goToUpload()">Upload Scores</button>
                    `;
                }
            }
        }

        if (step1Card) {
            const step1Btn = step1Card.querySelector('.btn');
            if (step1Btn) {
                step1Btn.textContent = (scholar.document_status === 'Uploaded' || scholar.document_status === 'Verified' || scholar.overall_status === 'Rejected for DC Meeting' || scholar.overall_status === 'Pending Scrutiny')
                    ? 'Upload / Re-upload Documents'
                    : 'Upload Documents';
                step1Btn.disabled = false;
                step1Btn.style.background = '#004aad';
            }

            if (qualified) {
                lockQualifiedScholarDashboard();
            }
        }

        // Show assigned coursework if available (from Step 1 registration)
        if (scholar.course_1 || scholar.course_1_name) {
            const card = document.getElementById('assigned-coursework-card');
            const list = document.getElementById('assigned-list');
            if (card && list) {
                card.style.display = 'block';
                list.innerHTML = `
                    <div style="margin-bottom: 10px;"><strong>📚 Registered in Step 1:</strong></div>
                    <ul style="padding-left: 20px;">
                        <li>Course 1: ${scholar.course_1 || ''} - ${scholar.course_1_name || ''}</li>
                        <li>Course 2: ${scholar.course_2 || ''} - ${scholar.course_2_name || ''}</li>
                        <li>Course 3: ${scholar.course_3 || ''} - ${scholar.course_3_name || ''}</li>
                        <li>Course 4: ${scholar.course_4 || ''} - ${scholar.course_4_name || ''}</li>
                    </ul>
                `;
            }
        }

    } catch (e) {
        console.error('Error loading status:', e);
    }
}

function downloadApprovedCourseworks(username, course1, course2, course3, course4) {
    const lines = [];
    lines.push(`Scholar Username: ${username}`);
    lines.push('Approved Courseworks:');
    lines.push(`1. ${course1}`);
    lines.push(`2. ${course2}`);
    lines.push(`3. ${course3}`);
    lines.push(`4. ${course4}`);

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
    anchor.download = `approved-courseworks-${username}.pdf`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
}

function escapePdfText(text) {
    return text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

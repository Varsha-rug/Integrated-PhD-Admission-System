console.log('✓ supervisor.js loaded successfully');

const BASE_URL = '/api';
let supervisorUsername = localStorage.getItem('username');
let supervisorData = {};

// Initialize on page load
document.addEventListener('DOMContentLoaded', function() {
    loadSupervisorDashboard();
});

async function loadSupervisorDashboard() {
    try {
        const storedRole = localStorage.getItem('role');
        if (!supervisorUsername || storedRole !== 'supervisor') {
            console.warn('Invalid supervisor session:', { username: supervisorUsername, role: storedRole });
            localStorage.removeItem('username');
            localStorage.removeItem('role');
            alert('You must log in as a supervisor to use this page. Redirecting to login.');
            window.location.href = '/index.html';
            return;
        }

        // Verify supervisor and get their info
        const response = await fetch(`${BASE_URL}/supervisor/verify/${supervisorUsername}`);
        if (!response.ok) {
            throw new Error('Failed to verify supervisor');
        }

        supervisorData = await response.json();
        document.getElementById('supervisorName').textContent = supervisorData.full_name;
        document.getElementById('supervisorDept').textContent = supervisorData.department || 'Not assigned';

        // Load MyScholars count
        loadMyScholarsCount();
        loadDocumentsCount();
        loadDeptScholarsCount();
    } catch (error) {
        console.error('Error loading supervisor dashboard:', error);
        document.getElementById('supervisorName').textContent = 'Error';
        document.getElementById('supervisorDept').textContent = 'Error';
    }
}

async function loadMyScholarsCount() {
    try {
        const response = await fetch(`${BASE_URL}/supervisor/${supervisorUsername}/scholars`);
        if (response.ok) {
            const scholars = await response.json();
            document.getElementById('myScholarsCount').textContent = scholars.length;
        }
    } catch (error) {
        console.error('Error loading scholars count:', error);
    }
}

async function loadDocumentsCount() {
    try {
        const response = await fetch(`${BASE_URL}/scholar/guide/${supervisorUsername}/documents`);
        if (response.ok) {
            const documents = await response.json();
            document.getElementById('documentsCount').textContent = documents.length;
        }
    } catch (error) {
        console.error('Error loading documents count:', error);
    }
}

async function loadDeptScholarsCount() {
    try {
        const department = supervisorData.department;
        if (!department) return;
        
        const response = await fetch(`${BASE_URL}/scholar/department/${department}/scholars`);
        if (response.ok) {
            const scholars = await response.json();
            document.getElementById('deptScholarsCount').textContent = scholars.length;
        }
    } catch (error) {
        console.error('Error loading department scholars count:', error);
    }
}

// MY SCHOLARS MODAL
async function openMyScholarsModal() {
    document.getElementById('myScholarsModal').style.display = 'block';
    await populateMyScholarsTable();
}

function closeMyScholarsModal() {
    document.getElementById('myScholarsModal').style.display = 'none';
    const detailModal = document.getElementById('scholarDetailModal');
    if (detailModal && detailModal.style.display === 'block') {
        detailModal.style.display = 'none';
    }
}

async function populateMyScholarsTable() {
    try {
        const response = await fetch(`${BASE_URL}/supervisor/${supervisorUsername}/scholars`);
        if (!response.ok) throw new Error('Failed to load scholars');

        const scholars = await response.json();
        const tbody = document.getElementById('myScholarsTableBody');

        if (scholars.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" class="empty-state"><div class="empty-state-icon">📚</div>No scholars assigned</td></tr>';
            return;
        }

        tbody.innerHTML = scholars.map(scholar => `
            <tr>
                <td><strong>${scholar.full_name}</strong></td>
                <td>${scholar.registration_number || 'N/A'}</td>
                <td>${scholar.programme || 'PhD'}</td>
                <td style="font-size: 12px;">${scholar.broad_area || 'Not specified'}</td>
                <td style="font-size: 12px; color: #666;">${scholar.research_title || 'Not specified'}</td>
                <td style="text-align: center;">
                    <button class="action-btn view" onclick="viewScholarDetail('${scholar.username}')">View</button>
                </td>
            </tr>
        `).join('');
    } catch (error) {
        console.error('Error loading scholars:', error);
        document.getElementById('myScholarsTableBody').innerHTML = `<tr><td colspan="6" class="empty-state">Error: ${error.message}</td></tr>`;
    }
}

async function viewScholarDetail(scholarUsername) {
    try {
        closeMyScholarsModal();
        document.getElementById('scholarDetailModal').style.display = 'block';
        document.getElementById('scholarDetailContent').innerHTML = '<div class="empty-state"><div class="empty-state-icon">⏳</div>Loading scholar details...</div>';

        const response = await fetch(`${BASE_URL}/supervisor/${supervisorUsername}/view-scholar-card/${scholarUsername}`);
        if (!response.ok) throw new Error('Failed to load scholar details');

        const data = await response.json();
        const scholar = data.scholar;
        const docs = data.documents || [];

        let html = `
            <div class="scholar-card-detail">
                <h3>${scholar.full_name} - Full Profile & Documents</h3>
                <div class="profile-grid">
                    <div class="profile-field">
                        <label>Full Name</label>
                        <p>${scholar.full_name}</p>
                    </div>
                    <div class="profile-field">
                        <label>Registration Number</label>
                        <p>${scholar.registration_number || 'N/A'}</p>
                    </div>
                    <div class="profile-field">
                        <label>Department</label>
                        <p>${scholar.department || 'N/A'}</p>
                    </div>
                    <div class="profile-field">
                        <label>Programme</label>
                        <p>${scholar.programme || 'PhD'}</p>
                    </div>
                    <div class="profile-field">
                        <label>Broad Area of Research</label>
                        <p>${scholar.broad_area || 'Not specified'}</p>
                    </div>
                    <div class="profile-field">
                        <label>Guide (Supervisor)</label>
                        <p>${scholar.guide_username}</p>
                    </div>
                    <div class="profile-field" style="grid-column: 1 / -1;">
                        <label>Research Title</label>
                        <p>${scholar.research_title || 'Not specified'}</p>
                    </div>
                </div>

                <div class="documents-section">
                    <h4>📄 Submitted Documents (${docs.length})</h4>
                    ${docs.length === 0 ? 
                        '<div class="empty-state" style="padding: 20px;">No documents submitted yet</div>' :
                        docs.map(doc => `
                            <div class="document-item">
                                <div class="doc-info">
                                    <div class="doc-name">📎 ${doc.document_name}</div>
                                    <div class="doc-date">Uploaded: ${new Date(doc.uploaded_at).toLocaleDateString()}</div>
                                    <div class="doc-size">Size: ${doc.file_size || 'N/A'}</div>
                                </div>
                                <div class="btn-group">
                                    <a href="../uploads/${doc.document_path}" download class="action-btn view">Download</a>
                                </div>
                            </div>
                        `).join('')
                    }
                </div>
            </div>
        `;

        document.getElementById('scholarDetailContent').innerHTML = html;
    } catch (error) {
        console.error('Error loading scholar detail:', error);
        document.getElementById('scholarDetailContent').innerHTML = `<div class="empty-state"><div class="empty-state-icon">❌</div>${error.message}</div>`;
    }
}

function closeScholarDetailModal() {
    document.getElementById('scholarDetailModal').style.display = 'none';
}

// DOCUMENTS MODAL
function openDocumentsModal() {
    document.getElementById('documentsModal').style.display = 'block';
    populateDocumentsTable();
}

function closeDocumentsModal() {
    document.getElementById('documentsModal').style.display = 'none';
}

async function populateDocumentsTable() {
    try {
        const response = await fetch(`${BASE_URL}/scholar/guide/${supervisorUsername}/documents`);
        if (!response.ok) throw new Error('Failed to load documents');

        const documents = await response.json();
        const tbody = document.getElementById('documentsTableBody');

        if (documents.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" class="empty-state"><div class="empty-state-icon">📋</div>No documents submitted yet</td></tr>';
            return;
        }

        tbody.innerHTML = documents.map(doc => `
            <tr>
                <td><strong>${doc.scholar_username}</strong></td>
                <td>${doc.document_name}</td>
                <td>${doc.document_type || 'General'}</td>
                <td>${doc.file_size || 'N/A'}</td>
                <td>${new Date(doc.uploaded_at).toLocaleDateString()}</td>
                <td>
                    <a href="../uploads/${doc.document_path}" download class="action-btn view">Download</a>
                </td>
            </tr>
        `).join('');
    } catch (error) {
        console.error('Error loading documents:', error);
        document.getElementById('documentsTableBody').innerHTML = `<tr><td colspan="6" class="empty-state">Error: ${error.message}</td></tr>`;
    }
}

// DEPARTMENT SCHOLARS MODAL
function openDeptScholarsModal() {
    document.getElementById('deptScholarsModal').style.display = 'block';
    populateDeptScholarsTable();
}

function closeDeptScholarsModal() {
    document.getElementById('deptScholarsModal').style.display = 'none';
}

async function populateDeptScholarsTable() {
    try {
        const department = supervisorData.department;
        const response = await fetch(`${BASE_URL}/scholar/department/${department}/scholars`);
        if (!response.ok) throw new Error('Failed to load department scholars');

        const scholars = await response.json();
        const tbody = document.getElementById('deptScholarsTableBody');

        if (scholars.length === 0) {
            tbody.innerHTML = `<tr><td colspan="6" class="empty-state"><div class="empty-state-icon">🏫</div>No scholars in ${department} department</td></tr>`;
            return;
        }

        tbody.innerHTML = scholars.map(scholar => `
            <tr>
                <td><strong>${scholar.full_name}</strong></td>
                <td>${scholar.registration_number || 'N/A'}</td>
                <td>${scholar.programme || 'PhD'}</td>
                <td>${scholar.guide_username}</td>
                <td style="font-size: 12px;">${scholar.research_title || 'Not specified'}</td>
                <td style="text-align: center;">
                    ${scholar.guide_username === supervisorUsername ? 
                        '<span class="status-badge status-active">Your Scholar</span>' :
                        '<span class="status-badge status-inactive">Other Guide</span>'
                    }
                </td>
            </tr>
        `).join('');
    } catch (error) {
        console.error('Error loading department scholars:', error);
        document.getElementById('deptScholarsTableBody').innerHTML = `<tr><td colspan="6" class="empty-state">Error: ${error.message}</td></tr>`;
    }
}

// Close modals on outside click
window.onclick = function(event) {
    const modals = [
        document.getElementById('myScholarsModal'),
        document.getElementById('scholarDetailModal'),
        document.getElementById('documentsModal'),
        document.getElementById('deptScholarsModal'),
        document.getElementById('suggestModal')
    ];
    
    modals.forEach(modal => {
        if (event.target === modal) modal.style.display = 'none';
    });
};

// ============================================================================
// SUGGEST COURSEWORK - COMPLETE WORKING IMPLEMENTATION
// ============================================================================

function openSuggestModal() {
    console.log('🎓 Opening Suggest Modal');
    const modal = document.getElementById('suggestModal');
    modal.style.display = 'block';
    
    // Important: Load data when modal opens
    loadSuggestList();
}

function closeSuggestModal() {
    document.getElementById('suggestModal').style.display = 'none';
}

async function loadSuggestList() {
    console.log('📦 loadSuggestList() - Fetching scholars and courses...');
    
    try {
        const supervisorUsername = localStorage.getItem('username');
        console.log(`👤 Supervisor: ${supervisorUsername}`);
        if (!supervisorUsername) {
            throw new Error('No supervisor username found in localStorage.');
        }
        
        // STEP 1: Fetch all scholars for this supervisor
        console.log(`🔄 Fetching ${BASE_URL}/supervisor/${supervisorUsername}/scholars`);
        const scholarsResponse = await fetch(`${BASE_URL}/supervisor/${supervisorUsername}/scholars`);
        
        if (!scholarsResponse.ok) {
            throw new Error(`Scholars API failed: ${scholarsResponse.status}`);
        }
        
        const scholars = await scholarsResponse.json();
        console.log(`✅ Got ${scholars.length} scholar(s):`, scholars);
        
        // STEP 2: Fetch all available courses
        console.log(`🔄 Fetching ${BASE_URL}/supervisor/available-courses`);
        const coursesResponse = await fetch(`${BASE_URL}/supervisor/available-courses`);
        
        if (!coursesResponse.ok) {
            throw new Error(`Courses API failed: ${coursesResponse.status}`);
        }
        
        const courses = await coursesResponse.json();
        console.log(`✅ Got ${courses.length} course(s):`, courses);
        
        // STEP 3: Store in global variables
        window.allScholars = scholars;
        window.allAvailableCourses = courses;
        console.log('📍 Stored in window.allScholars and window.allAvailableCourses');
        
        // STEP 4: Populate the scholar dropdown
        const scholarSelect = document.getElementById('suggestScholarSelect');
        scholarSelect.innerHTML = '<option value="">-- Select a Scholar --</option>';
        
        scholars.forEach(scholar => {
            const option = document.createElement('option');
            option.value = scholar.username;
            option.textContent = `${scholar.full_name} (${scholar.registration_number}) - ${scholar.department}`;
            scholarSelect.appendChild(option);
            console.log(`  + Added scholar: ${scholar.full_name}`);
        });
        
        console.log(`✅ Dropdown populated with ${scholars.length} scholar(s)`);
        
    } catch (error) {
        console.error('❌ ERROR in loadSuggestList:', error);
        alert(`Failed to load scholars: ${error.message}`);
    }
}

function displayScholarDetails() {
    console.log('👀 displayScholarDetails() called');
    
    try {
        const scholarSelect = document.getElementById('suggestScholarSelect');
        const selectedUsername = scholarSelect.value;
        
        console.log(`Selected username: ${selectedUsername}`);
        console.log(`Scholars available: ${window.allScholars ? window.allScholars.length : 0}`);
        console.log(`Courses available: ${window.allAvailableCourses ? window.allAvailableCourses.length : 0}`);
        
        if (!selectedUsername) {
            document.getElementById('scholarDetailsDisplay').style.display = 'none';
            console.log('No scholar selected, hiding details');
            return;
        }
        
        if (!window.allScholars || window.allScholars.length === 0) {
            console.error('❌ No scholars in window.allScholars');
            alert('No scholars data available. Please try again.');
            return;
        }
        
        // Find the scholar
        const scholar = window.allScholars.find(s => s.username === selectedUsername);
        console.log('Found scholar:', scholar);
        
        if (!scholar) {
            console.error(`❌ Scholar not found in allScholars: ${selectedUsername}`);
            return;
        }
        
        // DISPLAY ALL SCHOLAR DETAILS
        console.log('📋 Displaying scholar details...');
        const detailsDiv = document.getElementById('scholarDetailsDisplay');
        
        document.getElementById('displayScholarName').textContent = scholar.full_name || 'N/A';
        document.getElementById('displayScholarRegNo').textContent = scholar.registration_number || 'N/A';
        document.getElementById('displayScholarDept').textContent = scholar.department || 'N/A';
        document.getElementById('displayScholarUsername').textContent = scholar.username || 'N/A';
        document.getElementById('displayScholarProgramme').textContent = scholar.programme || 'Ph.D';
        document.getElementById('displayScholarResearchTitle').textContent = scholar.research_title || 'Not specified';
        document.getElementById('displayScholarBroadArea').textContent = scholar.broad_area || 'Not specified';
        document.getElementById('displayScholarAverageMarks').textContent = scholar.average_marks || 'N/A';
        
        detailsDiv.style.display = 'block';
        console.log('✅ Scholar details displayed');
        
        // POPULATE COURSES FOR THIS DEPARTMENT
        console.log(`🎯 Populating courses for department: ${scholar.department}`);
        populateCoursesForDepartment(window.allAvailableCourses, scholar.department);
        
    } catch (error) {
        console.error('❌ ERROR in displayScholarDetails:', error);
    }
}

function populateCoursesForDepartment(allCourses, department) {
    console.log(`📚 populateCoursesForDepartment - Department: ${department}`);
    
    try {
        if (!allCourses || allCourses.length === 0) {
            console.error('❌ No courses available');
            return;
        }
        
        // Filter courses for this department
        const deptCourses = allCourses.filter(c => c.dept === department);
        console.log(`Found ${deptCourses.length} courses for ${department}:`, deptCourses);
        
        if (deptCourses.length === 0) {
            console.warn(`⚠️  No courses found for department: ${department}`);
            return;
        }
        
        // Populate all 4 course dropdowns
        const dropdownIds = ['suggestCourse1', 'suggestCourse2', 'suggestCourse3', 'suggestCourse4'];
        
        dropdownIds.forEach(id => {
            const select = document.getElementById(id);
            select.innerHTML = '<option value="">-- Select Course --</option>';
            
            deptCourses.forEach(course => {
                const option = document.createElement('option');
                option.value = course.sid;
                option.textContent = `${course.sid} - ${course.sname}`;
                select.appendChild(option);
            });
            
            console.log(`  ✅ Populated #${id} with ${deptCourses.length} courses`);
        });
        
        console.log('✅ All 4 course dropdowns populated');
        
    } catch (error) {
        console.error('❌ ERROR in populateCoursesForDepartment:', error);
    }
}

function submitSuggestion() {
    console.log('📤 submitSuggestion() called');
    
    try {
        const scholarUsername = document.getElementById('suggestScholarSelect').value;
        const course1 = document.getElementById('suggestCourse1').value;
        const course2 = document.getElementById('suggestCourse2').value;
        const course3 = document.getElementById('suggestCourse3').value;
        const course4 = document.getElementById('suggestCourse4').value;
        
        console.log('Form values:', { scholarUsername, course1, course2, course3, course4 });
        
        if (!scholarUsername) {
            alert('❌ Please select a scholar');
            return;
        }
        if (!course1 || !course2 || !course3 || !course4) {
            alert('❌ Please select all 4 courses');
            return;
        }
        
        const data = {
            username: scholarUsername,
            courses: [course1, course2, course3, course4]
        };
        
        console.log('Submitting:', data);
        
        fetch(`${BASE_URL}/supervisor/suggest-courses`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        })
        .then(response => response.json())
        .then(result => {
            console.log('Response:', result);
            if (result.error) {
                alert(`❌ Error: ${result.error}`);
                return;
            }
            alert('✅ Courses suggested successfully!');
            closeSuggestModal();
        })
        .catch(error => {
            console.error('❌ Submission error:', error);
            alert(`❌ Failed: ${error.message}`);
        });
        
    } catch (error) {
        console.error('❌ ERROR in submitSuggestion:', error);
    }
}

function logout() {
    if (confirm('Are you sure you want to logout?')) {
        localStorage.removeItem('username');
        localStorage.removeItem('role');
        window.location.href = '../index.html';
    }
}

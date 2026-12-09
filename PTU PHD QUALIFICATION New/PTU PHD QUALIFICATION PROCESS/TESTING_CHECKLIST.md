# Testing Checklist & User Guide

## Quick Start Verification

Use this checklist to verify all features are working correctly.

---

## ✅ Database & Backend Setup

- [ ] Database created: `backend/database.db`
- [ ] Upload directory exists: `backend/uploads/`
- [ ] Server starts without errors: `node server.js`
- [ ] Port 5000 is accessible
- [ ] CORS headers present in backend
- [ ] Multer configured for file uploads

---

## ✅ Scholar Login & Dashboard

### Test Scholar: `scholar1` / `ptu123`

1. **Login Test**
   - [ ] Navigate to login page
   - [ ] Enter username: `scholar1`
   - [ ] Enter password: `ptu123`
   - [ ] Click login
   - [ ] Redirected to scholar dashboard

2. **Dashboard Cards (Order)**
   - [ ] Card 1: "Profile" (NEW)
   - [ ] Card 2: "Upload Documents"
   - [ ] Card 3: "Qualifying Exam Status"
   - [ ] Card 4: "Notifications"

3. **Profile Card**
   - [ ] Click "View Profile"
   - [ ] Navigates to `scholar_profile.html`
   - [ ] Load profile information
   - [ ] Shows fields: Name, Reg#, Dept, Programme, Research Title, Guide
   - [ ] Can click "Edit Profile"
   - [ ] Can modify and save changes
   - [ ] Back button returns to dashboard

4. **Verify Scholar Data**
   | Field | Value |
   |-------|-------|
   | Username | scholar1 |
   | Name | Rahul Kumar |
   | Registration | REG-001 |
   | Department | IT |
   | Programme | PhD |
   | Guide | supervisor_it_1 |

---

## ✅ Supervisor Login & Dashboard

### Test Supervisor: `supervisor_it_1` / `ptu123`

1. **Login Test**
   - [ ] Enter username: `supervisor_it_1`
   - [ ] Enter password: `ptu123`
   - [ ] Redirected to supervisor dashboard

2. **Dashboard Info Bar**
   - [ ] Shows: Supervisor: Dr. Sharma
   - [ ] Shows: Department: IT
   - [ ] Shows: Your Scholars: 2 (scholar1 and Scholar6)

3. **View My Scholars Card**
   - [ ] Click "View Scholars"
   - [ ] Table opens with scholars
   - [ ] Shows columns: Name, Reg#, Dept, Programme, Topic, Documents
   - [ ] Lists: Rahul Kumar (scholar1), Vikas Sharma (scholar6)
   - [ ] Each row has "View Card" button

4. **View Scholar Card (Full Profile)**
   - [ ] Click "View Card" for scholar1
   - [ ] Opens scholar detail modal
   - [ ] Shows full profile:
     - Name: Rahul Kumar
     - Reg#: REG-001
     - Department: IT
     - Programme: PhD
     - Broad Area: Artificial Intelligence
     - Research Title: Deep Learning for Image Classification
     - Guide: supervisor_it_1
   - [ ] Documents section below (initially empty)
   - [ ] Back button returns to scholars list
   - [ ] Authorization: Only supervisor_it_1 can view this

5. **View Documents Card**
   - [ ] Click "View Documents"
   - [ ] Shows table with columns: Scholar Name, Doc Name, Type, Size, Date, Download
   - [ ] Initially shows: "No documents submitted yet"

6. **Department Scholars Card**
   - [ ] Click "Browse All"
   - [ ] Shows all IT department scholars
   - [ ] Columns: Name, Reg#, Programme, Assigned Guide, Topic
   - [ ] Shows badge for "Your Scholar" vs "Other Guide"
   - [ ] Lists all 3 IT scholars (scholar1, scholar2, scholar6)

---

## ✅ Cross-Supervisor Authorization Test

### Test Unauthorized Access: `supervisor_ece_1` / `ptu123`

1. **Login with Different Department Supervisor**
   - [ ] Login as `supervisor_ece_1`
   - [ ] Dashboard shows Department: ECE
   - [ ] Your Scholars: 2 (scholar3, scholar4)

2. **Verify Cannot Access IT Scholars**
   - [ ] Cannot see scholar1 in "My Scholars"
   - [ ] Department Scholars shows ECE scholars only
   - [ ] No "View Card" button for IT scholars

3. **API Authorization Test (Optional)**
   - [ ] Try to access: `http://localhost:5000/api/supervisor/supervisor_ece_1/view-scholar-card/scholar1`
   - [ ] Should return: "Not authorized - You can only view your assigned scholars"

---

## ✅ Department Supervisor Assignment

### IT Department Supervisors
- [ ] supervisor_it_1 / ptu123 → Dr. Sharma
- [ ] supervisor_it_2 / ptu123 → Dr. Gupta
- [ ] ... through ...
- [ ] supervisor_it_10 / ptu123 → Dr. Verma

### ECE Department Supervisors
- [ ] supervisor_ece_1 / ptu123 → Dr. Roy
- [ ] supervisor_ece_2 / ptu123 → Dr. Nair
- [ ] ... through ...
- [ ] supervisor_ece_10 / ptu123 → Dr. Kulkarni

### CSE Department Supervisors
- [ ] supervisor_cse_1 / ptu123 → Dr. Banerjee
- [ ] supervisor_cse_2 / ptu123 → Dr. Dutta
- [ ] ... through ...
- [ ] supervisor_cse_10 / ptu123 → Dr. Mohan

---

## ✅ Document Upload Flow (QEC Validation Workflow)

### Step 1: Scholar Uploads Coursework Documents

1. **Scholar Login & Navigation**
   - [ ] Login as `scholar1` / `ptu123`
   - [ ] Click "Upload Documents" on dashboard
   - [ ] Page loads with upload form

2. **Fill Scholar Information**
   - [ ] Scholar Username: Auto-fill or enter `scholar1`
   - [ ] Name: `Rahul Kumar`
   - [ ] Registration No: `REG-001`
   - [ ] Programme: `PhD`
   - [ ] Date of Examination: Select any date
   - [ ] Your Department: Select `IT`

3. **Enter Coursework Details (4 Courseworks Required)**
   
   **CourseWork 1 (Same Department)**
   - [ ] Department: IT
   - [ ] Subject: Select from dropdown (e.g., Machine Learning)
   - [ ] Marks: Enter 75-85
   - [ ] Grade: Auto-calculated based on marks
   - [ ] Upload marks file: Select document

   **CourseWork 2 (Same Department)**
   - [ ] Department: IT
   - [ ] Subject: Select different subject (e.g., Data Mining)
   - [ ] Marks: Enter 70-80
   - [ ] Grade: Auto-calculated
   - [ ] Upload marks file: Select document

   **CourseWork 3 (Same Department)**
   - [ ] Department: IT
   - [ ] Subject: Select different subject (e.g., Cloud Computing)
   - [ ] Marks: Enter 75-85
   - [ ] Grade: Auto-calculated
   - [ ] Upload marks file: Select document

   **CourseWork 4 (Different Department) ⭐ REQUIRED**
   - [ ] Department: Select DIFFERENT dept (e.g., ECE)
   - [ ] Subject: Select from ECE subjects
   - [ ] Marks: Enter 70-80
   - [ ] Grade: Auto-calculated
   - [ ] Upload marks file: Select document
   - [ ] ⚠️ **IMPORTANT**: At least 1 coursework must be from another department

4. **Submit Documents**
   - [ ] Check "Overall Eligibility" status calculated
   - [ ] Click "Submit" button
   - [ ] Success message: "Documents submitted successfully!"
   - [ ] Redirected to scholar dashboard
   - [ ] Status shown: "Validation pending"

5. **Verify Data Saved**
   - [ ] Database table `document_submissions` contains record
   - [ ] All 4 courseworks saved with marks and grades
   - [ ] Submission timestamp recorded

---

### Step 2: QEC Scrutinizer Validates Documents

1. **QEC Scrutinizer Login**
   - [ ] Login as `qec_it` / `ptu123` (IT Department QEC)
   - [ ] Dashboard loads with 2 tabs
   - [ ] Current tab: "Document Submissions"

2. **View Pending Submissions**
   - [ ] Tab shows "📋 Document Validation - Submissions Pending Review"
   - [ ] Lists scholar1's submission
   - [ ] Shows:
     * Scholar name: `Rahul Kumar`
     * Registration: `REG-001`
     * Programme: `PhD`
     * Department: `IT`
     * Exam Date: (from submission)
     * Submission Date: (timestamp)
     * Status Badge: "Validation pending"

3. **Review Coursework Details**
   - [ ] Coursework table shows all 4 courseworks
   - [ ] Columns: #, Department, Subject, Marks, Grade
   - [ ] All marks and grades visible
   - [ ] Cross-department coursework plainly shown in row 4

4. **Check Validation Criteria**
   - [ ] Minimum score required: 65 out of 100 ✓
   - [ ] Student grades must be competitive (A or better recommended) ✓
   - [ ] At least one coursework from another department ✓

5. **Make Validation Decision**
   - [ ] Click Eligibility Decision dropdown
   - [ ] Choose one:
     * ✅ Eligible - Meets all criteria
     * ❌ Not Eligible - Does not meet criteria
   - [ ] (Optional) Add evaluator notes in textarea
   - [ ] Click either:
     * "✓ Approve (Eligible)" button
     * "✗ Reject (Not Eligible)" button

6. **Validation Complete**
   - [ ] Success message: "Validation completed!"
   - [ ] Shows scholar username and eligibility status
   - [ ] Database updates:
     * Validation status: "Validation Complete"
     * Eligibility status: "Eligible" or "Not eligible"
     * QEC validator name: `qec_it`
     * Validated timestamp: Current time
     * Notes saved

7. **Submission Disappears**
   - [ ] Reload page
   - [ ] Submission no longer in "Document Submissions" tab
   - [ ] Only pending submissions shown
   - [ ] Tab title updates validation count

---

### Step 3: Scholar Checks Validation Status

1. **Scholar Login**
   - [ ] Login as `scholar1` / `ptu123`
   - [ ] Go to "Qualifying Exam Status" card

2. **View Validation Result**
   - [ ] Status shows: "Validation Complete"
   - [ ] Eligibility: "Eligible" or "Not Eligible"
   - [ ] Validated by: `qec_it`
   - [ ] Validation date shown
   - [ ] (If notes added) QEC notes displayed

---

### Testing Different Scenarios

#### Scenario A: Eligible Submission
- [ ] Test with all marks ≥ 65
- [ ] Test with grades A or S
- [ ] Approve as Eligible
- [ ] Verify database reflects Eligible status

#### Scenario B: Not Eligible Submission
- [ ] Test with some marks < 65
- [ ] Test with grades below B
- [ ] Reject as Not Eligible
- [ ] Verify database reflects Not Eligible status
- [ ] Add notes explaining reason
- [ ] Notes saved and available to scholar

#### Scenario C: Multi-Department QEC
- [ ] Test QEC staff from different departments
- [ ] `qec_it` sees only IT department scholars
- [ ] `qec_ece` sees only ECE department scholars
- [ ] `qec_cse` sees only CSE department scholars
- [ ] Cannot validate scholars from other departments

#### Scenario D: Multiple Scholars
- [ ] Scholar2 uploads different courseworks
- [ ] Scholar3 uploads with intentionally low marks
- [ ] QEC validates all submissions
- [ ] Each scholar sees their own validation result only

---

## ✅ Feature Completeness Checklist

### Dashboard Features
- [ ] Scholar dashboard shows Profile card first
- [ ] Upload Documents card shows second
- [ ] Status and Notifications cards show after
- [ ] All navigation buttons functional

### Profile Features
- [ ] Profile read-only mode shows all fields
- [ ] Edit mode allows modification
- [ ] Save functionality works
- [ ] Back button returns to dashboard
- [ ] Profile data persists after refresh

### Supervisor Features
- [ ] Supervisor sign-in updates department
- [ ] View Scholars shows only assigned scholars
- [ ] View Scholar Card shows full profile
- [ ] Documents section shows uploaded files
- [ ] Department Scholars shows all dept scholars
- [ ] Authorization prevents unauthorized access

### Data Relationships
- [ ] Scholar linked to guide (supervisor)
- [ ] Documents linked to guide
- [ ] Department filters working correctly
- [ ] 10 supervisors per department present

---

## 🐛 Common Issues & Solutions

### Issue: "Cannot read property 'username' of null"
**Solution**: Ensure localStorage has username set after login
```javascript
localStorage.setItem('username', 'scholar1');
```

### Issue: Dashboard shows "Loading..." forever
**Solution**: 
- Check backend server is running
- Verify API endpoint URL is correct
- Check browser console for CORS errors
- Verify database.db exists

### Issue: Supervisor can see all scholars
**Solution**:
- Check `guide_username` in scholars table
- Verify supervisor username format
- Clear browser cache and reload

### Issue: Documents upload fails
**Solution**:
- Check `backend/uploads/` directory exists
- Verify multer middleware configured
- Check file size limits
- Check file permissions

### Issue: "Not authorized" for scholar profile
**Solution**:
- Verify supervisor is the guide for that scholar
- Check guide_username in database
- Check authorization code in supervisorController.js

### Issue: Logout doesn't work
**Solution**:
- Verify localStorage is properly cleared
- Check redirect path is correct
- Clear browser cache

---

## 🔄 API Testing Commands

### Verify Backend is Running
```bash
curl http://localhost:5000/api/scholar/profile/scholar1
```

### Get All Supervisors in IT
```bash
curl "http://localhost:5000/api/scholar/department/IT/scholars" | grep guide_username
```

### Get Specific Supervisor Info
```bash
curl http://localhost:5000/api/supervisor/verify/supervisor_it_1
```

### Get Supervisor's Scholars
```bash
curl http://localhost:5000/api/supervisor/supervisor_it_1/scholars
```

### Test Authorization Denial
```bash
curl http://localhost:5000/api/supervisor/supervisor_ece_1/view-scholar-card/scholar1
```
Expected response: "Not authorized - You can only view your assigned scholars"

---

## 📊 Test Scenarios

### Scenario 1: Scholar Profile Workflow
1. Login as scholar1
2. View dashboard
3. Click Profile
4. Review current profile
5. Click Edit
6. Modify one field
7. Save
8. Verify changes persisted
9. Return to dashboard
✅ **Expected**: All actions work, no errors

### Scenario 2: Supervisor Guide-Based Access
1. Login as supervisor_it_1
2. Click "View Scholars"
3. See scholar1 and scholar6
4. Click "View Card" for scholar1
5. See full profile with all details
6. Logout
7. Login as supervisor_ece_1
8. Try to access scholar1 data
✅ **Expected**: Cannot access IT scholar while logged in as ECE supervisor

### Scenario 3: Department Browsing
1. Login as supervisor_it_1
2. Click "Department Scholars"
3. See all IT department scholars (3 total)
4. Verify guide assignments shown
5. Identify "Your Scholar" vs "Other Guide"
✅ **Expected**: See all 3 IT scholars with correct guides

### Scenario 4: Document Management (When Implemented)
1. Scholar uploads document
2. File stored in backend/uploads/
3. Supervisor views documents
4. Download works
5. Document metadata shows correctly
✅ **Expected**: Full document lifecycle functional

---

## ✅ Sign-Off Checklist

When all items below are checked, implementation is complete:

- [ ] All features implemented
- [ ] All APIs functional
- [ ] All dashboards display correctly
- [ ] Authorization working (guides only see their scholars)
- [ ] Database tables created
- [ ] Default data populated
- [ ] 10 supervisors per department created
- [ ] Scholar-guide relationships established
- [ ] Profile functionality working
- [ ] Department filtering working
- [ ] No console errors
- [ ] Responsive design maintained
- [ ] Mobile-friendly layouts work
- [ ] Navigation buttons functional
- [ ] Logout functionality working
- [ ] Session persistence working

---

## 📞 Support

For issues or questions:
1. Check console logs (F12)
2. Check network tab for API responses
3. Verify database.db exists
4. Restart backend server
5. Clear browser cache
6. Check file permissions

---

**All tests passed? Great! You're ready to deploy!** 🎉

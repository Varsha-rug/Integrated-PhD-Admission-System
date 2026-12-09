# PUDUCHERRY TECHNOLOGICAL UNIVERSITY
## Ph.D. Online Exam Conduction and Result Publishing System (POE-RP)
### Official User Manual: Administrator and Candidate Operational Guide

**Academic Year:** 2026–27  
**Document Code:** PTU-POE-RP-MANUAL-V1  
**Target Roles:** University Examination Administrators & Ph.D. Entrance Examination Candidates  

---

## PART I: ADMINISTRATOR MANUAL

### 1. System Access & Authentication
1. Open the university examination portal URL: `http://127.0.0.1:5173` (or the deployed campus intranet address).
2. On the **Common Login** landing page, select **University Administrator**.
3. Input the institutional administrator username and password.
4. Click **Sign In as Administrator**.
5. The system issues an 8-hour cryptographic session token and redirects to the **Admin Dashboard**.

---

### 2. Timetable Generation & Publishing (Component I)

#### 2.1 Generating a Clash-Free Schedule
1. In the left navigation sidebar, click **Timetable Management**.
2. Click **Generate Timetable**.
3. The server executes a backtracking Constraint Satisfaction Problem (CSP) search:
   - Scans candidate discipline choices from the admission repository (read-only).
   - Assigns all 13 departments across 8 discrete slots (2 weekends, 4 days: 09:00–12:00 and 14:00–17:00).
   - Enforces zero examination clashes for candidates appearing in up to 3 examinations.
   - Enforces slot capacity $\le 2$ departments per slot.
   - Prevents discipline cluster conflicts (Computing, Mechanical, Circuits).
4. Review the generated schedule grid in the **Validation Panel**. Ensure all 13 departments display green checkmarks with zero violations reported.

#### 2.2 Publishing the Official Timetable
1. Click **Publish Timetable** at the top right of the timetable interface.
2. The timetable status advances to `PUBLISHED`.
3. Candidate examination dates and slots are now officially locked.

#### 2.3 Formal Amendment Workflow
1. If an emergency rescheduling is mandated by university authorities, click **Unpublish & Amend**.
2. A required justification dialog will appear. Enter the official administrative reason (e.g., *"Rescheduling CE examination due to campus convocation ceremony"*).
3. Confirm the action. The timetable is demoted to `GENERATED (Revision N+1)` and the justification is permanently stored in the institutional amendment audit log. Silent edits are strictly prevented.

---

### 3. Question Paper Management & Sealing (Component I)

#### 3.1 Authoring Questions
1. In the sidebar, click **Question Papers**.
2. Select the relevant department card (e.g., *Information Technology* or *Civil Engineering*).
3. Click **Add Question** or edit existing draft items:
   - Enter question text clearly.
   - Define four distinct option choices: Option A, Option B, Option C, and Option D.
   - Select the single correct answer radio button.
4. Ensure all 30 questions are entered.

#### 3.2 Quota Validation & Sealing
1. Click **Validate & Seal Paper**.
2. The system checks the strict quota requirements:
   - Exactly 30 questions.
   - Exactly 4 options per question.
   - Exactly 1 correct answer per question.
   - Total marks equal to 30.
3. If compliant, the paper is sealed with status **Ready**.
4. *Important Security Feature*: Any subsequent modification to a sealed paper automatically reverts its status to **Draft**, requiring re-validation prior to examination conduction.

---

### 4. Examination Conduction Oversight (Component II)

#### 4.1 Initializing and Opening Sessions
1. On the scheduled examination day, navigate to **Exam Conduction**.
2. Check the active date and slot window.
3. Verify that the scheduled department question paper is marked **Ready**.
4. Click **Open Session**.
5. The session transitions from `SCHEDULED` to `ACTIVE`. Candidates are now authorized to begin their attempts.

#### 4.2 Live Monitoring
1. The **Live Conduction Console** provides real-time counts:
   - Registered Candidates.
   - Attempts In Progress.
   - Finalized Submissions.
2. Active attempts display elapsed time and remaining server countdown timers.

#### 4.3 Concluding Sessions & Auto-Submission
1. Once the 3-hour examination window ends, click **Close Session**.
2. The status transitions to `CONCLUDED`.
3. The server's background auto-submit sweep finalizes any unfinished candidate attempts as `AUTO_EXPIRED` and triggers automated scoring.

---

### 5. Results Processing, Verification & Publication (Component III)

#### 5.1 Verifying Automated Evaluations
1. Navigate to **Results Management**.
2. Click **Pending Verification**.
3. Inspect candidate attempts and automated marks (+1 for correct, 0 for incorrect/unanswered).
4. If the marking is verified, click **Verify Evaluation**.
5. If a discrepancy is detected (e.g., an erroneous answer key was corrected), click **Correct Evaluation**, enter the corrected key and mandatory reason, and recompute the score.

#### 5.2 Processing Institutional Results
1. Click **Process Results**.
2. The engine tabulates final percentages and department merit ranks for all verified evaluations. *Note: Unverified evaluations are strictly blocked from entry into official results.*

#### 5.3 Global Result Publication
1. In the **Consolidated Review** view, inspect metrics across all 13 departments.
2. Click **Publish Final Results**.
3. A confirmation prompt will warn that this action globally releases scores to candidates. Click **Confirm Release**.
4. Results are now globally marked `PUBLISHED`.

#### 5.4 Downloading Institutional Merit Lists
1. Click **Download Consolidated PDF**.
2. The server streams a cryptographically verified, high-resolution binary PDF containing the complete institutional merit list.

---

## PART II: CANDIDATE USER MANUAL

### 1. Logging In to the Portal
1. Arrive at the designated examination lab workstation.
2. In the browser, navigate to the examination portal URL.
3. On the login screen, select **Ph.D. Candidate Login**.
4. Enter your **Application ID** (e.g., `26IT2001` or `PHD20260012-IT`) and your registered password.
5. Click **Login**.

---

### 2. Entering an Examination Session
1. Upon successful login, your registered examination schedule will appear.
2. If the session has not yet opened, the start button is disabled with the label *"Session Not Yet Active"*.
3. Once the administrator opens the session, click **Start Examination**.
4. Review the instructions:
   - 30 Multiple Choice Questions.
   - 180 Minutes (3 Hours).
   - +1 Mark for Correct Answer; 0 Marks for Incorrect or Unanswered Questions.
   - No Negative Marking.
5. Click **Begin Examination**.

---

### 3. Taking the Examination
1. **Screen Layout**:
   - **Header**: Shows remaining time (counting down from 180:00).
   - **Left Pane**: Question text and 4 choices (A, B, C, D).
   - **Right Palette**: 30 numbered buttons showing question statuses:
     - Gray: Unvisited.
     - Red: Visited but Unanswered.
     - Green: Answered.
     - Purple: Marked for Review.
2. **Recording Answers**:
   - Select an option radio button.
   - Click **Save & Next** to record your choice and move to the next question.
3. **Marking for Review**:
   - Click **Mark for Review** if you want to reconsider your answer before submission.
4. **Session Resilience**:
   - If your workstation loses power or the browser accidentally closes, notify the invigilator, reboot the workstation, and log back in immediately. Your saved answers and question presentation order are fully preserved on the server.

---

### 4. Final Submission
1. After completing all 30 questions, click **Submit Examination**.
2. An answer summary popup will display your counts (e.g., *27 Answered, 3 Unanswered*).
3. Click **Confirm Final Submission**.
4. Your attempt is permanently finalized and locked against further edits.
5. *Automatic Submission*: If the 180-minute countdown reaches 00:00, the system automatically finalizes and submits your examination safely.

---

### 5. Checking Results & Downloading Scorecard
1. Log in to the portal after official university result announcement dates.
2. Prior to publication, the dashboard displays *"Results Awaiting University Publication"*.
3. Once results are published, your verified score, maximum marks (30), percentage, and qualifying status will be displayed.
4. Click **Download Official Scorecard PDF** to download and save your official university scorecard.

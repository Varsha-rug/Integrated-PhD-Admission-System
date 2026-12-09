# Setup & Integration Guide

## Import eligible candidates from MongoDB

The backend fetches candidate records from the read-only `feci` MongoDB database
in Atlas, using each `consolidated_<department>` collection (for example,
`consolidated_ce`). The collection suffix determines the candidate department,
and each record's `name` and `applicantId` supply the RAC registration name and
application ID. The unrelated `consolidated_collection` is excluded. Only the
name and identifiers needed by the portal are copied into the local SQLite
cache.

Configure the dedicated read-only source URI in `backend/.env` as
`ELIGIBLE_CANDIDATES_MONGODB_URI`. The database defaults to `feci`; override it
with `ELIGIBLE_CANDIDATES_DATABASE_NAME` only if the source database changes.

The backend refreshes its local candidate cache from Atlas at startup. To run
the sync manually from the `backend` directory:

```bash
npm run sync:eligible-candidates
```

Candidate records are stored as minimal JSON in the local
`eligible_candidates_cache` table in `backend/database.db`. The sync replaces
the cache snapshot and prints collection and candidate totals only; it does not
print candidate details or expose a new unauthenticated API.

The supervisor RAC registration form lists and validates candidates only from
the logged-in supervisor's department collection. It displays the candidate
name with the source `applicantId`; unrelated local scholar rows cannot add
other names to the dropdown or be submitted. HOD-qualified candidates remain
visible in the dropdown, are marked as qualified, and cannot be selected or
submitted again. `CE`, `CHE`, and `ME` collection suffixes map to the portal's
`CIVIL`, `CHEMICAL`, and `MECHANICAL` department names.

## RAC coursework credits

Each RAC course has a catalog credit value. The confirmation form fills the
credit field when a course is selected; coursework I and II are the two
four-credit defaults. Select coursework III and IV so the four selected courses
total exactly 15 credits. The backend verifies each value against the course
catalog, and course registration reuses the confirmed credits.

## Prerequisites

Ensure you have the following installed:
- Node.js (v12+)
- npm or yarn
- SQLite3

## Required Dependencies

If not already installed, add these packages to your `backend`:

```bash
npm install express sqlite3 multer body-parser cors
```

## File Structure Verification

Ensure your project has this structure:

```
backend/
├── config/
│   ├── db.js
│   └── mailer.js
├── controllers/
│   ├── adminController.js
│   ├── authController.js
│   ├── scholarController.js
│   ├── scholarProfileController.js (NEW)
│   ├── supervisorController.js (UPDATED)
│   └── ...
├── routes/
│   ├── scholarRoutes.js (UPDATED)
│   ├── supervisorRoutes.js (UPDATED)
│   └── ...
├── uploads/ (ENSURE EXISTS)
│   └── [uploaded files will be stored here]
├── db.js (UPDATED)
├── server.js
└── package.json

frontend/
├── dashboards/
│   ├── scholar_dashboard.html (UPDATED)
│   ├── scholar_profile.html (NEW)
│   ├── supervisor_dashboard.html (UPDATED)
│   └── ...
└── ...
```

## Backend Server Configuration

### 1. Create Upload Directory

Make sure the `backend/uploads/` directory exists:

```bash
mkdir -p backend/uploads
```

### 2. Update `backend/server.js`

Add these lines if not already present:

```javascript
const express = require('express');
const cors = require('cors');
const path = require('path');
const multer = require('multer');

const app = express();

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve uploaded files statically
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Routes
const scholarRoutes = require('./routes/scholarRoutes');
const supervisorRoutes = require('./routes/supervisorRoutes');

app.use('/api/scholar', scholarRoutes);
app.use('/api/supervisor', supervisorRoutes);

// Start server
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
```

### 3. Multer Configuration in Routes

The document upload is already configured in `scholarRoutes.js`:

```javascript
const multer = require('multer');
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, path.join(__dirname, '../uploads'));
    },
    filename: (req, file, cb) => {
        const timestamp = Date.now();
        cb(null, `${timestamp}-${file.originalname}`);
    }
});

const upload = multer({ storage });

// Use in route
router.post('/upload-document', upload.single('document'), scholarProfileController.uploadDocument);
```

## Database Initialization

### 1. When Server Starts

The database tables are created automatically in `backend/db.js`:
- `users` (with department and full_name fields)
- `scholars` (new)
- `scholar_documents` (new)

### 2. Default Data Inserted

10 supervisors per department (IT, ECE, CSE) are automatically created with usernames:
- `supervisor_it_1` through `supervisor_it_10`
- `supervisor_ece_1` through `supervisor_ece_10`
- `supervisor_cse_1` through `supervisor_cse_10`

Scholar accounts are provisioned from the local eligible-candidate cache when the backend starts. No demo scholar profiles are created.

### 3. To Reset Database

Do not delete `database.db` to reset the application: it contains real scholar, RAC, and workflow data. Back it up before any intentional database reset or migration.

## RAC Registration Approval Flow

The RAC registration form requires the scholar's registration number and verifies it against the scholar's department record. The supervisor submits three internal and three external RAC nominees, and submissions follow this approval sequence:

1. The Research Director reviews the supervisor's proposal.
2. The approved proposal is routed to the Associate Dean for the supervisor's department.
3. The Associate Dean selects two different members, one from each proposed RAC list.
4. The Research Director verifies the two selections and returns the confirmed RAC to the submitting supervisor.

The RAC table is migrated automatically on server startup to store registration numbers and Director review details. A `research_director` role is available in the login form.

Once the Research Director verifies the final two members, they appear in both Scholar Details and Document Upload. The meeting PDF and four confirmed courses appear after the supervisor submits the RAC confirmation and the Research Director verifies its digitally signed PDF. Document submission remains unavailable until this verification is complete; the verified PDF is then attached to the scholar's documents automatically. ID proof and academic-certificate uploads are not part of this page.

In RAC Confirmation, the supervisor assigns credits to each of the four selected courses. Scholar Details fetches those four course names, departments, and credits as read-only values. Scholars must select **Paid** before entering the exam date, marks, years, receipts, or result attachments; the backend also rejects unpaid submissions. Fee receipts and optional publications are stored with the result submission.

Coursework results move through three ordered approvals: the assigned supervisor, the department scrutinizer, then the department HOD. A reviewer can approve to forward the submission or request a revision; revisions return to the supervisor queue. Only HOD-approved submissions are marked **Qualified**. On HOD approval, the portal creates a persistent in-app notification for the scholar and every account assigned to that department. Scholars see the latest qualification alert on their dashboard; department accounts can view alerts from the Notifications page linked from the supervisor, QEC scrutinizer, Associate Dean, and coursework-review dashboards. Supervisors and the department scrutinizer/HOD can also view and download their department's qualified-scholar list in the Coursework Approval Workflow dashboard. Notifications are in-app, not email.

The login page has common **Department Scrutinizer** and **Department HOD** role options. Department accounts are seeded as `scrutinizer_<department>` and `hod_<department>` for IT, CSE, ECE, EEE, EIE, Mechatronics, Mechanical, Civil, and Chemical; they use the existing shared staff password. The dashboard scopes each queue to its account's department. Course Registration's Faculty dropdown is populated from the verified, department-matched names in `backend/data/faculty-identifiers.js`, and the backend validates the selected names against that department.

The Scholar Dashboard's Upload Documents card displays **Approved by Research Director** once the verified RAC assignment is available. The legacy Upload Scores page and submission endpoints are retired; those links lead to Scholar Details so results cannot skip the three-stage review.

After the supervisor submits an RAC confirmation and its PDF, the PDF enters the Supervisor Dashboard's **Digital Signature Approval** queue. Signatures are collected in order: selected internal RAC member, selected external RAC member, then the submitting supervisor. Each PTU email ID sees only submissions that name that faculty member for the current approval stage. The first approver's preview is generated in the current RAC confirmation form from the stored submission data, rather than reusing a potentially outdated uploaded PDF; later approvers see the signed PDF forwarded by the previous stage. Each approver uploads a JPG/JPEG signature, and the signed PDF is forwarded to the next approval stage.

After the supervisor signs, the PDF moves to the Research Director Dashboard's **Signed RAC confirmations awaiting verification** queue. The Director must review the PDF and select the verification checkbox; the system stamps a verification tick and Director identity/time onto the PDF. Only then is the workflow completed and the verified PDF and confirmed course details made available to the scholar. Faculty email-to-name mappings are maintained in `backend/data/faculty-identifiers.js`; missing individual mappings are logged at startup and those workflows cannot proceed until the directory is updated. Department supervisor accounts are shared, so selecting a PTU email ID identifies the intended queue entry but does not independently authenticate the individual faculty member. Configure individual faculty accounts or an email verification flow before treating this selection as proof of signer identity. The current backend environment does not have `EMAIL_USER` and `EMAIL_PASS` configured, so approvals are routed through the in-portal queue rather than email notifications.

Candidates in the `consolidated_<department>` collections in the `feci` database can log in with `applicantId` (for example, `PHD20260001`) as the username and the current initial password `ptu123`. Candidate profiles and scholar accounts are synchronized from the local cache after the backend fetches the latest department collections from Atlas at startup. Existing seeded demo scholar profiles (`scholar1`–`scholar10`) and their `REG-001`–`REG-010` login accounts are removed at startup; staff accounts and RAC/workflow history are retained. Because the same application ID can have multiple department applications, the login page asks which department application to open when necessary. The selected profile username is then used for the existing scholar APIs.

### RAC Faculty Specialization Filtering

The RAC registration form filters its three parent-department nominees and three nominees from other departments by the selected research area. Direct specialization matches are listed first. When a group has fewer than three direct matches, an explicit related-specialty mapping can add candidates; these options are marked “Related specialty” in the dropdown. The backend applies the same candidate rules when a supervisor submits the form, and only faculty with a department-matched PTU email ID can be offered for selection/signature. A research area is omitted if it cannot provide three email-mapped nominees in each group. Faculty specializations are maintained in `backend/data/faculty-specializations.js`, related terms in `backend/services/rac-faculty.js`, and PTU email IDs in `backend/data/faculty-identifiers.js`. The Mechanical Engineering Thermal Engineering option is currently unavailable because the directory lists only two matching faculty with configured PTU email IDs; add a verified third nominee and email before enabling it.

The scholar-registration dropdown reads the local SQLite `scholars` table, which is populated at backend startup from the eligible-candidate cache. The candidate sync must complete successfully before those profiles are available.

In the supervisor dashboard's completed RAC assignment view, the PTU email suggestions are limited to the signed-in supervisor's department, and the backend rejects email IDs from another department. Email-to-name mappings are maintained in `backend/data/faculty-identifiers.js` to account for name-format differences in older RAC records. This remains a filter within the current supervisor's assignments, not faculty authentication: entering an email address alone does not establish identity or grant access to other supervisors' records.

## Frontend Configuration

### 1. API Endpoint

The frontend uses same-origin API and upload paths, so you do not need to configure an
API host on each laptop. If you change the backend port, set `PORT` in `backend/.env`
and open the application on that port.

### 2. Login Persistence

The system uses `localStorage` to store username:
```javascript
localStorage.getItem('username') // Get current user
```

This is already integrated in the dashboards.

## Testing the Implementation

### 1. Test Scholar Profile

```bash
# Replace PROFILE_USERNAME with `username` from the scholar login response.
curl http://localhost:5000/api/scholar/profile/PROFILE_USERNAME
```

### 2. Test Supervisor Features

```bash
# Get supervisor info
curl http://localhost:5000/api/supervisor/verify/supervisor_it_1

# Get assigned scholars
curl http://localhost:5000/api/supervisor/supervisor_it_1/scholars

# View scholar card (replace PROFILE_USERNAME with the selected scholar profile username)
curl http://localhost:5000/api/supervisor/supervisor_it_1/view-scholar-card/PROFILE_USERNAME

# Get documents from guide's scholars
curl http://localhost:5000/api/scholar/guide/supervisor_it_1/documents
```

### 3. Test Document Upload

Use the Scholar Profile page in the frontend to upload documents.

The endpoint expects:
```
POST /api/scholar/upload-document
Body: FormData with:
  - document (file)
  - scholar_username (text)
  - guide_username (text)
  - document_type (text, optional)
```

## Troubleshooting

### Documents Not Uploading

1. Check `backend/uploads/` directory exists
2. Verify multer configuration in `scholarRoutes.js`
3. Check console for multer errors
4. Ensure file permissions allow writing

### Supervisor Can't See Scholars

1. Verify supervisor username format: `supervisor_<dept>_<number>`
2. Check scholar's `guide_username` matches supervisor username
3. Verify department matches

### "Not Authorized" Error

1. Check if supervisor is the guide for that scholar
2. Only assigned guides can view full profiles
3. Department supervisors can see all scholars but not docs without being guide

### Database Errors

1. Delete `database.db` to reset
2. Restart server to reinitialize
3. Check file permissions on database.db

## Environment Variables (Optional)

Create `.env` file in backend root:

```
PORT=5000
DATABASE_PATH=./database.db
NODE_ENV=development
```

Load in server.js:
```javascript
require('dotenv').config();
const PORT = process.env.PORT || 5000;
```

## Running the Application

### Start Backend Server
```bash
cd backend
npm install  # If dependencies not installed
node server.js
```

### Access Frontend
Open in browser:
```
http://localhost:5000/
OR
http://localhost/frontend/login.html  # If using Apache/IIS
```

### Share the application with another laptop on the same Wi-Fi/LAN

1. Start the backend on the host laptop. It listens on all network interfaces by
   default and prints a `LAN access: http://<IPv4-address>:5000` address.
2. Connect both laptops to the same trusted Wi-Fi/LAN. On the host, allow Node.js
   or TCP port 5000 through Windows Defender Firewall for **Private networks only**.
   Do not expose the app through a Public network or router port forwarding.
3. On the second laptop, open the exact LAN address printed by the host, for example
   `http://192.168.1.25:5000/`. Do not use `localhost` on the second laptop.
4. Keep the backend running on the host. Both laptops then use the same backend and
   local SQLite database; starting another copy on the second laptop will not share
   its data.

## API Documentation

### Scholar Endpoints
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/scholar/profile/:username` | Get scholar profile |
| POST | `/api/scholar/profile` | Create/Update profile |
| POST | `/api/scholar/upload-document` | Upload document |
| GET | `/api/scholar/documents/:scholar_username` | Get scholar's documents |
| GET | `/api/scholar/guide/:guide_username/documents` | Get docs from guide's scholars |
| GET | `/api/scholar/department/:department/scholars` | Get dept scholars |

### Supervisor Endpoints
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/supervisor/verify/:username` | Get supervisor info |
| GET | `/api/supervisor/:username/scholars` | Get assigned scholars |
| GET | `/api/supervisor/:username/view-scholar-card/:scholar_username` | View full profile & docs |

## Security Notes

1. **Authorization**: Only assigned guides can view complete scholar data
2. **Department**: Supervisors can only work with their department
3. **File Access**: Documents accessible only through guide relationship
4. **File Storage**: Store outside web root for production

## Next Steps

1. Test all endpoints with the provided test credentials
2. Configure authentication (if needed)
3. Set up file size limits for uploads
4. Add virus scanning for uploaded files
5. Configure HTTPS for production
6. Add email notifications
7. Set up backup procedures

## Support Resources

- SQLite Documentation: https://www.sqlite.org/
- Express.js: https://expressjs.com/
- Multer: https://github.com/expressjs/multer
- CORS: https://enable-cors.org/

---

**Setup Complete!** You're ready to use the full-featured PTU PhD Portal system.

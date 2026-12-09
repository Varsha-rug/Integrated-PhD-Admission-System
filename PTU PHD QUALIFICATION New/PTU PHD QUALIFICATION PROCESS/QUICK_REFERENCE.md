# Quick Reference: Default Credentials & Setup

## 🚀 Server Startup

```bash
cd backend
node server.js
```

Server runs on: **http://localhost:5000**
Frontend access: **http://localhost:5000/frontend/login.html**

---

## 👨‍🎓 Scholar Credentials

All scholars use password: **`ptu123`**

| Username | Name | Reg# | Department | Assigned Guide | Status |
|----------|------|------|------------|-----------------|--------|
| scholar1 | Rahul Kumar | REG-001 | IT | supervisor_it_1 | ✅ Active |
| scholar2 | Priya Singh | REG-002 | IT | supervisor_it_2 | ✅ Active |
| scholar3 | Amit Patel | REG-003 | ECE | supervisor_ece_1 | ✅ Active |
| scholar4 | Neha Gupta | REG-004 | ECE | supervisor_ece_2 | ✅ Active |
| scholar5 | Vikram Rao | REG-005 | CSE | supervisor_cse_1 | ✅ Active |
| scholar6 | Vikas Sharma | REG-006 | IT | supervisor_it_1 | ✅ Active |

---

## 👨‍🏫 Supervisor Credentials

All supervisors use password: **`ptu123`**

Username format: `supervisor_<department>_<number>` (e.g., `supervisor_it_1`)

### IT Department Supervisors (10)
```
supervisor_it_1 through supervisor_it_10
Each can view: 2-3 scholars assigned to them
```

### ECE Department Supervisors (10)
```
supervisor_ece_1 through supervisor_ece_10
Each can view: 2-3 scholars assigned to them
```

### CSE Department Supervisors (10)
```
supervisor_cse_1 through supervisor_cse_10
Each can view: 2-3 scholars assigned to them
```

**Total**: 30 supervisors (10 per department)

---

## 🗄️ Database Structure

**Database File**: `backend/database.db` (auto-created on first run)

### Tables

#### users
```
- id: INTEGER PRIMARY KEY
- username: TEXT (UNIQUE)
- password: TEXT (hashed)
- role: TEXT ('scholar' or 'supervisor')
- department: TEXT
- full_name: TEXT
```

#### scholars
```
- username: TEXT (PRIMARY KEY)
- full_name: TEXT
- registration_number: TEXT
- department: TEXT
- programme: TEXT
- broad_area: TEXT
- research_title: TEXT
- guide_username: TEXT (FOREIGN KEY → users.username)
```

#### scholar_documents
```
- id: INTEGER PRIMARY KEY
- scholar_username: TEXT (FOREIGN KEY → scholars.username)
- guide_username: TEXT (FOREIGN KEY → users.username)
- document_name: TEXT
- document_path: TEXT
- document_type: TEXT
- file_size: INTEGER
- uploaded_at: TIMESTAMP
```

---

## 📁 Directory Structure

```
backend/
├── server.js                 (Main Express server)
├── database.db              (SQLite database - auto-created)
├── db.js                    (Database initialization)
├── package.json             (Dependencies)
├── config/
│   ├── db.js               (DB connection)
│   └── mailer.js           (Email config)
├── controllers/
│   ├── authController.js
│   ├── scholarController.js
│   ├── scholarProfileController.js  (NEW)
│   ├── supervisorController.js      (UPDATED)
│   └── ...
├── routes/
│   ├── authRoutes.js
│   ├── scholarRoutes.js    (UPDATED)
│   ├── supervisorRoutes.js (UPDATED)
│   └── ...
└── uploads/                (Document storage directory)
    ├── document files here
    └── (Create this directory if missing)

frontend/
├── login.html
├── index.html
├── css/
│   ├── style.css
│   └── dashboard.css
├── js/
│   ├── auth.js
│   ├── scholar.js
│   └── ...
└── dashboards/
    ├── scholar_dashboard.html       (UPDATED)
    ├── scholar_profile.html         (NEW)
    ├── supervisor_dashboard.html    (UPDATED)
    └── ...
```

---

## 🔑 Authorization Model

**Core Principle**: Guides (supervisors) can ONLY view scholars assigned to them.

**Implementation**: 
- `scholars.guide_username = supervisor.username`
- API queries filter: `WHERE guide_username = ?`
- Returns 403 Unauthorized if mismatch

**Example**:
```javascript
// supervisor_it_1 tries to view scholar1
// Scholar1 has guide_username = "supervisor_it_1" ✅ ALLOWED
// Scholar3 has guide_username = "supervisor_ece_1" ❌ DENIED (403)
```

---

## 🎨 UI Pages & Features

### Scholar Pages
| Page | URL | Features |
|------|-----|----------|
| Login | `/frontend/login.html` | Username/password input |
| Scholar Dashboard | `/frontend/dashboards/scholar_dashboard.html` | Profile, Upload, Status, Notifications |
| Scholar Profile | `/frontend/dashboards/scholar_profile.html` | View/Edit full profile |
| Upload Documents | `scholar_dashboard.html` → Upload Card | File upload form (via modal) |

### Supervisor Pages
| Page | URL | Features |
|------|-----|----------|
| Login | `/frontend/login.html` | Username/password (auto-detects supervisor) |
| Supervisor Dashboard | `/frontend/dashboards/supervisor_dashboard.html` | My Scholars, Documents, Department Scholars |

---

## 🔗 Key API Endpoints

### Scholar Profile APIs
```
GET  /api/scholar/profile/:username
POST /api/scholar/profile
PUT  /api/scholar/profile/:username
```

### Scholar Document APIs
```
POST /api/scholar/upload-document
GET  /api/scholar/:username/documents
GET  /api/scholar/guide/:guide_username/documents
```

### Supervisor APIs
```
GET  /api/supervisor/verify/:username
GET  /api/supervisor/:username/scholars
GET  /api/supervisor/:username/view-scholar-card/:scholar_username ⭐ (Authorization)
GET  /api/supervisor/:username/department/:department/scholars
```

---

## 🧪 Quick Test Commands

### Test 1: Verify Backend Running
```bash
curl http://localhost:5000/api/scholar/profile/scholar1
```

### Test 2: Get Supervisor Info
```bash
curl http://localhost:5000/api/supervisor/verify/supervisor_it_1
```

### Test 3: Get Supervisor's Scholars
```bash
curl http://localhost:5000/api/supervisor/supervisor_it_1/scholars
```

### Test 4: Test Authorization (Should Fail)
```bash
curl http://localhost:5000/api/supervisor/supervisor_ece_1/view-scholar-card/scholar1
# Expected: "Not authorized - You can only view your assigned scholars"
```

---

## ⚙️ Installation & Setup

### 1. Install Backend Dependencies
```bash
cd backend
npm install
```

### 2. Create Upload Directory
```bash
mkdir backend/uploads
```

### 3. Start Server
```bash
cd backend
node server.js
```

### 4. Access Application
- Open browser: `http://localhost:5000/frontend/login.html`
- Use scholar credentials (e.g., scholar1 / ptu123)
- Or use supervisor credentials (e.g., supervisor_it_1 / ptu123)

---

## 🐛 Troubleshooting

| Issue | Solution |
|-------|----------|
| Port 5000 already in use | Kill process: `lsof -ti:5000 \| xargs kill -9` |
| Cannot find module 'sqlite3' | Run: `npm install` in backend directory |
| Documents folder error | Create: `mkdir -p backend/uploads` |
| Unauthorized access error | Verify supervisor.guide_username matches scholar.guide_username |
| Profile not loading | Check `localStorage('username')` is set |
| CORS errors | Verify backend CORS headers enabled |

---

## 📊 Default Scholar-Guide Assignments

```
IT Department:
├── supervisor_it_1 (Dr. Sharma)
│   ├── scholar1 (Rahul Kumar)
│   └── scholar6 (Vikas Sharma)
├── supervisor_it_2 (Dr. Gupta)
│   └── scholar2 (Priya Singh)
└── supervisor_it_[3-10]: (No scholars assigned yet)

ECE Department:
├── supervisor_ece_1 (Dr. Roy)
│   └── scholar3 (Amit Patel)
├── supervisor_ece_2 (Dr. Nair)
│   └── scholar4 (Neha Gupta)
└── supervisor_ece_[3-10]: (No scholars assigned yet)

CSE Department:
├── supervisor_cse_1 (Dr. Banerjee)
│   └── scholar5 (Vikram Rao)
└── supervisor_cse_[2-10]: (No scholars assigned yet)
```

---

## 📝 Scholar Profile Fields

Each scholar has:
1. **Name** (e.g., Rahul Kumar)
2. **Registration Number** (e.g., REG-001)
3. **Department** (IT, ECE, or CSE)
4. **Programme** (PhD)
5. **Broad Area of Research** (e.g., Artificial Intelligence)
6. **Research Title** (e.g., Deep Learning for Image Classification)
7. **Assigned Guide** (Supervisor username)

---

## 🔐 Authorization Features

✅ **Implemented**:
- Only assigned guide can view scholar profile
- Only assigned guide can view scholar documents
- Department supervisors see all dept scholars (but only access their assigned ones)
- Login redirect based on role
- Session management via localStorage
- API authorization checks with 403 responses

---

## 🎯 Next Steps

1. ✅ Start server: `node server.js`
2. ✅ Test scholar login: `scholar1 / ptu123`
3. ✅ Test supervisor login: `supervisor_it_1 / ptu123`
4. ✅ Verify profile functionality
5. ✅ Test authorization (denied access for other supervisors)
6. ✅ Review TESTING_CHECKLIST.md for detailed testing

---

**Implementation Status**: ✅ **COMPLETE**

All features requested have been implemented and are ready for testing.

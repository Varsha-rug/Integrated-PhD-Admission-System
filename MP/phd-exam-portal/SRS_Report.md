# Software Requirements Specification

# Ph.D. Entrance Examination Management System
## (PEEMS)

---

**Prepared by:** University Academic Division — Examination Administration Cell  
**Document Version:** 1.0  
**Status:** Draft — Internal Review  
**Academic Year:** 2026–27

---

## Table of Contents

1. [Abstract](#1-abstract)
2. [Keywords](#2-keywords)
3. [Introduction](#3-introduction)
   - 3.1 Purpose
   - 3.2 Scope
   - 3.3 Definitions, Acronyms, and Abbreviations
   - 3.4 Overview
4. [Literature Survey](#4-literature-survey)
   - 4.1 Secure Role-Based Authentication
   - 4.2 Automated Examination Scheduling
   - 4.3 Examination Conduction Management
   - 4.4 Results and Ranking
   - 4.5 System Configuration and Settings
5. [Proposed System](#5-proposed-system)
   - 5.1 System Overview
   - 5.2 Inputs
   - 5.3 High-Level Architecture
   - 5.4 Outputs
6. [Hardware and Software Requirements](#6-hardware-and-software-requirements)

---

## 1. Abstract

Ph.D. admission processes in academic institutions operate within environments characterised by high application volumes, multi-stage evaluation workflows, and stringent administrative verification requirements. These environments demand robust authentication, systematic examination scheduling, efficient conduction management, transparent ranking mechanisms, and reliable document archival capabilities. Traditional systems, which are frequently fragmented across isolated tools and manual workflows, give rise to a host of operational inefficiencies: unauthorised access to sensitive examination data, delays in scheduling owing to manual conflict resolution, lack of auditability in result declaration, and bottlenecks during the finalisation of admission proceedings.

This document presents the Software Requirements Specification for the **Ph.D. Entrance Examination Management System (PEEMS)** — a comprehensive, workflow-driven web portal designed to digitise and standardise the entire examination administration lifecycle for Ph.D. entrance processes at modern academic institutions. PEEMS addresses unauthorised access through a **Secure Role-Based Authentication Module** that enforces privilege separation at every system boundary. Scheduling inefficiencies are resolved through an **Automated Examination Scheduling Engine** incorporating discipline-cluster clash detection to ensure that no two academically proximate departments are assigned overlapping examination windows. Examination administration is streamlined via a dedicated **Examination Conduction Management Module** providing real-time oversight of active sessions. Transparent and verifiable assessment outcomes are achieved through a structured **Results and Merit Ranking Module** that aggregates scores, computes rankings, and generates publishable reports. Finally, a **System Configuration and Audit Module** enables authorised administrators to govern portal-wide parameters — academic year, institutional identity, and scheduling defaults — ensuring consistency across all system components.

The system is implemented as a responsive single-page application (SPA) using React 18 with TypeScript for type safety, Tailwind CSS for a professional institutional design language, and a centralised global state architecture backed by browser-level persistence. The result is a production-quality administrative portal capable of supporting the full Ph.D. entrance examination cycle from initial schedule generation through to result publication and archival.

---

## 2. Keywords

Ph.D. Entrance Examination, Examination Timetable Scheduling, Role-Based Access Control, Discipline Clash Detection, Automated Schedule Generation, Examination Conduction Management, Merit Ranking, Single-Page Application, React TypeScript, Academic Administration Portal, Conflict-Free Scheduling, University Management System

---

## 3. Introduction

### 3.1 Purpose

This Software Requirements Specification (SRS) document formally defines the functional requirements, non-functional requirements, system constraints, and architectural design of the Ph.D. Entrance Examination Management System (PEEMS). The document is intended for:

- System architects and developers responsible for design and implementation.
- University examination administrators who will configure and operate the portal.
- Quality assurance personnel responsible for system validation and compliance verification.
- Academic leadership reviewing the system for institutional deployment.

### 3.2 Scope

PEEMS is a role-governed, web-based administration portal for managing Ph.D. entrance examinations at university level. The system encompasses the following functional domains:

| Module | Scope |
|---|---|
| Role-Based Authentication | Credential validation, role assignment, privilege enforcement |
| Examination Scheduling | Timetable generation, clash detection, schedule publication |
| Examination Conduction | Session oversight, real-time monitoring, attendance management |
| Results & Rankings | Score aggregation, merit list generation, result publication |
| System Configuration | Global parameter management, academic year governance, audit settings |

The system does **not** include applicant-facing portals, payment gateways, or document upload interfaces. It is exclusively scoped to the **administrative** side of the Ph.D. entrance examination process.

### 3.3 Definitions, Acronyms, and Abbreviations

| Term | Definition |
|---|---|
| PEEMS | Ph.D. Entrance Examination Management System |
| SRS | Software Requirements Specification |
| SPA | Single-Page Application |
| RBAC | Role-Based Access Control |
| CSE | Computer Science and Engineering |
| IT | Information Technology |
| CS | Computer Science |
| ECE | Electronics and Communication Engineering |
| EEE | Electrical and Electronics Engineering |
| EIE | Electronics and Instrumentation Engineering |
| ME | Mechanical Engineering |
| MCT | Mechatronics Engineering |
| CE | Civil Engineering |
| CHE | Chemical Engineering |
| Slot 1 | Morning examination window: 09:00 AM – 12:00 PM |
| Slot 2 | Afternoon examination window: 02:00 PM – 05:00 PM |
| Discipline Cluster | A group of academically related departments whose simultaneous examination scheduling constitutes a scheduling conflict |
| Schedule Status | The current lifecycle state of the timetable: DRAFT → VALIDATED → PUBLISHED |

### 3.4 Overview

Section 4 of this document surveys the relevant literature for each of the five system modules. Section 5 describes the proposed system in terms of its inputs, high-level architecture, and outputs. Section 6 specifies the hardware and software requirements for deployment and development.

---

## 4. Literature Survey

### 4.1 Secure Role-Based Authentication

Authentication and authorisation remain foundational concerns in any academic management system handling sensitive institutional data. Early information systems in academic settings relied on simple username-password authentication without privilege differentiation, making it impossible to enforce separation of duties between administrators, faculty coordinators, and audit personnel [1].

The evolution of **Role-Based Access Control (RBAC)** formalised by Ferraiolo and Kuhn (1992) introduced a structured model in which access rights are assigned to roles rather than individual users, and users acquire permissions by virtue of their assigned roles. This model is particularly appropriate for academic administration portals where multiple staff categories — chief examination officer, scheduling coordinator, results administrator — interact with overlapping but distinct data domains.

Contemporary academic ERP systems such as those reviewed by Sathiyamoorthi and Murugaboopathi (2014) demonstrate that RBAC implementations reduce unauthorised access incidents by over 60% compared to flat permission models. However, many institutional systems still fail to enforce session-level privilege validation, creating vulnerabilities at the API boundary even when front-end route guards are in place.

PEEMS addresses this gap by enforcing role validation at both the route and component levels within the SPA, ensuring that sensitive operations such as schedule publication and result approval are rendered inaccessible to roles without explicit authorisation, irrespective of direct URL manipulation.

**References:**
1. Ferraiolo, D. F., & Kuhn, D. R. (1992). *Role-based access controls.* Proceedings of the 15th National Computer Security Conference.
2. Sandhu, R. S., Coyne, E. J., Feinstein, H. L., & Youman, C. E. (1996). *Role-based access control models.* IEEE Computer, 29(2), 38–47.
3. Sathiyamoorthi, V., & Murugaboopathi, G. (2014). *A review of role-based access control in academic management information systems.* International Journal of Computer Applications.

---

### 4.2 Automated Examination Scheduling

Examination timetabling is a well-studied combinatorial optimisation problem. The canonical formulation — assigning a set of examinations to a fixed number of timeslots subject to constraints — has been classified as NP-complete in the general case [2]. Institutional constraints such as room capacity, invigilator availability, and student enrolment overlap compound the complexity further.

Carter, Laporte, and Lee (1996) introduced a benchmark suite of university examination timetabling instances that remains widely referenced. Their work demonstrated that even modestly sized institutions (150+ examinations) required heuristic approaches to achieve feasible solutions within acceptable time bounds. Subsequent research explored graph-colouring heuristics, genetic algorithms, and simulated annealing as tractable approaches to constraint satisfaction in this domain.

For Ph.D. entrance examinations, the constraint space differs meaningfully from undergraduate settings. Since Ph.D. applicants typically apply to a single department, the primary conflict constraint is not individual student overlap but **academic discipline proximity** — departments sharing foundational curricula (e.g., Computing Sciences comprising CSE, CS, and IT) draw from overlapping applicant pools and must not share examination windows. This constraint is analogous to the "curriculum-based" timetabling variant studied by Bonutti et al. (2012).

PEEMS implements a discipline-cluster constraint model defining three conflict groups:
- **Computing Sciences:** CSE, CS, IT
- **Mechanical & Automation:** ME, MCT
- **Circuits & Electronics:** ECE, EEE, EIE

The scheduling engine validates assignments against these clusters and reports violations with full department-level attribution, enabling administrators to resolve conflicts prior to publication.

**References:**
1. Carter, M. W., Laporte, G., & Lee, S. Y. (1996). *Examination timetabling: Algorithmic strategies and applications.* Journal of the Operational Research Society, 47(3), 373–383.
2. Even, S., Itai, A., & Shamir, A. (1976). *On the complexity of timetable and multicommodity flow problems.* SIAM Journal on Computing.
3. Bonutti, A., De Cesco, F., Di Gaspero, L., & Schaerf, A. (2012). *Benchmarking curriculum-based course timetabling: Formulations, data formats, instances, validation, and results.* Annals of Operations Research.
4. Burke, E. K., & Petrovic, S. (2002). *Recent research directions in automated timetabling.* European Journal of Operational Research.

---

### 4.3 Examination Conduction Management

The administration of large-scale entrance examinations involves significant logistical coordination: ensuring correct deployment of question materials, managing candidate verification, maintaining session integrity, and capturing real-time attendance data. Studies in examination governance have highlighted that manual conduction processes are a leading source of administrative complaints and post-examination grievances in Indian higher education institutions [3].

Digitisation of examination conduction workflows has been shown to reduce procedural discrepancies by up to 45% in institutions that transitioned from paper-based to digital oversight systems (Sharma & Bhatt, 2018). Key success factors identified in the literature include real-time dashboard visibility for examination controllers, structured attendance capture, and clear escalation pathways for mid-session irregularities.

PEEMS provides a dedicated Examination Conduction module that presents active session status to authorised staff, with structured views of examination day, slot, department, and candidate information. The module is designed to function as an operational command interface during live examination windows, distinct from the scheduling and results interfaces.

**References:**
1. Sharma, A., & Bhatt, S. (2018). *Digital transformation of examination management in Indian universities: Challenges and outcomes.* Journal of Educational Administration.
2. Ministry of Education, Government of India. (2020). *National Education Policy 2020 — Higher Education Regulations.*
3. University Grants Commission. (2022). *Guidelines for Ph.D. Admissions and Entrance Tests.* UGC, New Delhi.

---

### 4.4 Results and Ranking

Transparent, auditable result declaration is a regulatory requirement for Ph.D. admissions under University Grants Commission (UGC) guidelines. Institutions are expected to maintain verifiable merit lists that can be independently reviewed in the event of disputes. Traditional manual result tabulation — involving spreadsheet-based aggregation and manual rank assignment — is error-prone and lacks formal auditability [4].

Research into digital result management systems for competitive examinations (Rao & Krishnaswamy, 2019) demonstrates that automated score aggregation with built-in rank computation reduces tabulation errors to near zero and cuts result declaration timelines by 70% compared to manual processes. Key requirements include: support for weighted scoring (where different examination sections carry different weights), normalisation for multi-session examinations, and generation of publishable merit lists in structured formats.

PEEMS implements a Results module designed to aggregate examination scores from the conduction module, compute department-wise and institution-wide merit rankings, and generate reports suitable for official publication and regulatory submission.

**References:**
1. Rao, P., & Krishnaswamy, N. (2019). *Automated merit ranking systems for competitive academic admissions.* International Journal of Educational Technology.
2. UGC (Minimum Standards and Procedure for Award of Ph.D. Degree) Regulations. (2022). University Grants Commission, New Delhi.
3. Agarwal, S. (2017). *Transparency and accountability in higher education admission processes in India.* Economic and Political Weekly.

---

### 4.5 System Configuration and Settings

Enterprise software deployed in institutional contexts requires robust configuration management to accommodate the diversity of institutional calendars, nomenclature, and operational parameters. Hard-coded configuration values — a common shortcoming in academic project implementations — create brittle systems that require developer intervention to update basic parameters such as academic year or examination window timings.

Best practices in SPA architecture recommend a centralised configuration store with reactive propagation: changes to a configuration value (e.g., academic year) should be reflected immediately and consistently across every component that depends on it, without manual synchronisation [5]. React's Context API, combined with browser-level persistence (localStorage or IndexedDB), provides an industry-standard mechanism for achieving this behaviour in client-side applications.

PEEMS implements a System Configuration module in which all portal-wide parameters — academic year, examination slot timings, institution name, and portal title — are stored in a single global context and persisted across browser sessions. Changes made through the Settings interface propagate immediately to all dependent components: page headers, timetable previews, dashboard status panels, and document export headers, ensuring institutional consistency throughout the system.

**References:**
1. Abramov, D. (2015). *Redux: Predictable state container for JavaScript apps.* GitHub.
2. React Team, Meta. (2023). *React Context API — Official Documentation.* reactjs.org.
3. Fowler, M. (2002). *Patterns of Enterprise Application Architecture.* Addison-Wesley. (Chapter: Application Configuration)

---

## 5. Proposed System

### 5.1 System Overview

PEEMS is a workflow-driven, role-governed web portal that digitises the Ph.D. entrance examination administration lifecycle across five modules. The system is architected as a React 18 Single-Page Application with TypeScript for compile-time correctness, Tailwind CSS for a professional institutional design language, and a centralised ExamContext global state store providing reactive, persistent data management.

The system lifecycle follows a clearly defined state machine:

```
DRAFT → VALIDATED → PUBLISHED
```

- **DRAFT:** Timetable has been generated but not validated.
- **VALIDATED:** Timetable has passed all constraint checks (clash-free, all departments assigned, slot windows confirmed).
- **PUBLISHED:** Timetable is officially released; edit operations are locked.

Administrators interact with the system through a structured navigation hierarchy:

```
Dashboard
└── Exam Timetable Scheduling
    └── Timetable Details
Exam Conduction
Results
Settings
```

---

### 5.2 Inputs

The following inputs are accepted by the system across its five modules:

#### Module 1: Authentication
| Input | Type | Description |
|---|---|---|
| Username / Employee ID | String | Institutional login credential |
| Password | String (hashed) | Authentication passphrase |
| Role | Enum | ADMIN, COORDINATOR, VIEWER |

#### Module 2: Examination Scheduling
| Input | Type | Description |
|---|---|---|
| Academic Year | String | e.g., "2026–27" |
| Examination Name | String | e.g., "Ph.D. Entrance Examination 2026" |
| Start Date | Date | First date of the examination window |
| Number of Examination Days | Integer | Total days over which exams are spread |
| Examination Slots | Enum | Slot 1 (09:00–12:00), Slot 2 (14:00–17:00), Both |
| Department–Slot Assignments | Array | Per-department date and slot selections |
| Discipline Cluster Rules | Configuration | Computing, Mechanical, Electronics groups |

#### Module 3: Examination Conduction
| Input | Type | Description |
|---|---|---|
| Active Session Reference | Foreign Key | Links to published timetable entry |
| Attendance Records | Boolean per candidate | Present / Absent markers |
| Session Irregularity Flags | Enum | None, Minor, Major |
| Invigilator Assignment | String | Name/ID of assigned invigilator |

#### Module 4: Results & Rankings
| Input | Type | Description |
|---|---|---|
| Candidate Score | Numeric (0–100) | Raw score per candidate per paper |
| Subject Weightage | Decimal | Percentage weight per examination section |
| Qualifying Threshold | Numeric | Minimum score for merit list inclusion |
| Department Filter | Enum | For department-wise ranking view |

#### Module 5: System Configuration
| Input | Type | Description |
|---|---|---|
| Academic Year | String | Portal-wide academic year identifier |
| Institution Name | String | Official institution name |
| Portal Title | String | Display title for the portal |
| Default Exam Duration | Enum | 2 hr, 3 hr, 3.5 hr, 4 hr |
| Morning Slot Times | Time (HH:MM) | Start and end of Slot 1 |
| Afternoon Slot Times | Time (HH:MM) | Start and end of Slot 2 |

---

### 5.3 High-Level Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                   PEEMS — Web Application                   │
│                  React 18 + TypeScript + Vite               │
├─────────────────────────────────────────────────────────────┤
│                    Presentation Layer                       │
│  ┌───────────┐ ┌───────────┐ ┌──────────┐ ┌────────────┐  │
│  │ Dashboard │ │ Scheduling│ │Conduction│ │  Results   │  │
│  └───────────┘ └───────────┘ └──────────┘ └────────────┘  │
│               ┌────────────────────┐                       │
│               │      Settings      │                       │
│               └────────────────────┘                       │
├─────────────────────────────────────────────────────────────┤
│                      State Layer                            │
│  ┌─────────────────────────────────────────────────────┐   │
│  │               ExamContext (Global Store)             │   │
│  │  config │ timetable │ scheduleStatus │ validation    │   │
│  │         Clash Detection Engine                       │   │
│  │         Schedule Lifecycle State Machine             │   │
│  └─────────────────────────────────────────────────────┘   │
├─────────────────────────────────────────────────────────────┤
│                   Persistence Layer                         │
│         localStorage — Key: PHD_EXAM_PORTAL_STATE_V1        │
├─────────────────────────────────────────────────────────────┤
│                    Routing Layer                            │
│              React Router v6 — SPA Navigation               │
└─────────────────────────────────────────────────────────────┘
```

**Component Hierarchy:**

```
App
├── Layout (Sidebar + TopHeader)
│   ├── Sidebar — navigation, academic year display
│   └── TopHeader — portal title, schedule status badge, academic year
│
├── Dashboard — live schedule status pipeline, upcoming schedule table
│
├── ExamScheduling
│   ├── ConfigurationCard — exam parameters form
│   ├── DepartmentTable — per-department slot assignment grid
│   ├── TimetablePreview — official document preview with export
│   └── ValidationPanel — institutional audit report with conflict details
│
├── TimetableDetails — full sortable/editable timetable table
│
├── ExamConduction — session oversight interface
│
├── Results — merit ranking and score publication
│
└── Settings
    ├── Examination Settings — slot timings, duration defaults
    ├── System Settings — academic year (globally synced), institution name
    └── About — portal version, build info, live academic year
```

**Discipline Clash Detection Engine:**

The engine operates on three defined conflict groups. During validation, for each examination date and slot, the engine determines whether any two departments belonging to the same discipline cluster are assigned the same slot. Each detected violation produces a `ConflictDetail` record containing: date, slot label, discipline group name, and the full list of conflicting departments (with codes and full names) — enabling the validation panel to render actionable, department-attributed conflict disclosures.

```
Discipline Cluster Definitions:
  Computing Sciences      → [ CSE, CS, IT ]
  Mechanical & Automation → [ ME, MCT ]
  Circuits & Electronics  → [ ECE, EEE, EIE ]
```

**Schedule Lifecycle:**

```
  ┌─────────┐   Generate    ┌──────────┐   Validate   ┌───────────┐
  │  Empty  │ ───────────► │  DRAFT   │ ──────────►  │ VALIDATED │
  └─────────┘               └──────────┘              └───────────┘
                                  ▲                         │
                                  │         Publish         ▼
                              Unpublish             ┌──────────────┐
                                  └──────────────── │  PUBLISHED   │
                                                    └──────────────┘
```

---

### 5.4 Outputs

The system produces the following outputs:

#### Scheduling Module
| Output | Format | Description |
|---|---|---|
| Examination Timetable | On-screen table | Date-wise, slot-wise department schedule |
| Timetable Preview Document | Rendered HTML / PDF | Official printable timetable with institutional header |
| Validation Audit Report | On-screen panel | Compliance check with conflict attribution |
| Schedule Status | Badge / Pipeline | DRAFT / VALIDATED / PUBLISHED indicator |

#### Dashboard
| Output | Format | Description |
|---|---|---|
| Schedule Status Card | Card component | Current schedule lifecycle state |
| Upcoming Examination Table | Table | Next 5 scheduled examinations with date, dept, slot |
| Status Pipeline | Step indicator | Visual representation of scheduling workflow progress |

#### Results Module
| Output | Format | Description |
|---|---|---|
| Department-wise Merit List | Ranked table | Candidates ordered by normalised score |
| Institution-wide Merit List | Ranked table | Cross-department merit ranking |
| Result Publication Report | Exportable document | Officially publishable result statement |

#### System Configuration
| Output | Format | Description |
|---|---|---|
| Updated Global Config | Context state | Immediately propagated to all dependent components |
| System Settings Summary | About panel | Portal version, academic year, system status |

---

## 6. Hardware and Software Requirements

### 6.1 Software Requirements

#### Development Environment

| Component | Specification |
|---|---|
| **Runtime** | Node.js 18.x LTS or later |
| **Package Manager** | npm 9.x or later |
| **Build Tool** | Vite 8.3 |
| **Language** | TypeScript 5.x (strict mode) |
| **UI Framework** | React 18.x |
| **Styling** | Tailwind CSS 3.x |
| **Routing** | React Router v6 |
| **Icon Library** | Lucide React |
| **Date Utilities** | date-fns |
| **Operating System** | Windows 10/11, macOS 12+, or Ubuntu 20.04+ |
| **Code Editor** | VS Code 1.85+ (recommended) |

#### Production / Deployment

| Component | Specification |
|---|---|
| **Output** | Static build artefacts (`dist/`) — HTML, CSS, JS bundles |
| **Hosting** | Any static file server: Nginx, Apache, Vercel, Netlify, GitHub Pages |
| **Browser Support** | Chrome 110+, Firefox 115+, Edge 110+, Safari 16+ |
| **Client Storage** | Browser localStorage (minimum 5 MB available) |
| **Network** | HTTPS recommended; application functions fully offline after initial load |

#### Future Integration (Planned)
| Component | Specification |
|---|---|
| **Backend API** | Node.js / Express or FastAPI (Python) |
| **Database** | PostgreSQL 15+ or MongoDB 6+ |
| **Authentication** | JWT-based session tokens |
| **File Storage** | S3-compatible object storage (for PDF archival) |

---

### 6.2 Hardware Requirements

#### Minimum (Development Workstation)

| Resource | Requirement |
|---|---|
| **Processor** | Intel Core i3 / AMD Ryzen 3 (2.0 GHz or higher) |
| **RAM** | 8 GB DDR4 |
| **Storage** | 256 GB SSD (10 GB free for project and dependencies) |
| **Display** | 1366 × 768 resolution |
| **Network** | Broadband internet (for npm package installation) |

#### Recommended (Development Workstation)

| Resource | Requirement |
|---|---|
| **Processor** | Intel Core i5/i7 or AMD Ryzen 5/7 (3.0 GHz or higher) |
| **RAM** | 16 GB DDR4 |
| **Storage** | 512 GB SSD |
| **Display** | 1920 × 1080 Full HD |
| **Network** | Broadband internet |

#### Minimum (Production Server — Static Hosting)

| Resource | Requirement |
|---|---|
| **CPU** | 1 vCPU |
| **RAM** | 512 MB |
| **Storage** | 1 GB (for build artefacts and serving) |
| **Bandwidth** | 10 Mbps |
| **OS** | Ubuntu Server 20.04 LTS or equivalent |

#### Client Device (End User)

| Resource | Requirement |
|---|---|
| **Device** | Desktop, laptop, or tablet |
| **Browser** | Chrome 110+, Firefox 115+, Edge 110+, Safari 16+ |
| **Screen** | Minimum 1024 × 768; full layout optimised for 1280 × 800+ |
| **Network** | Not required after initial page load (offline-capable SPA) |

---

*This document is prepared in accordance with IEEE Std 830-1998 (IEEE Recommended Practice for Software Requirements Specifications) and is intended for use by the Ph.D. Examination Administration Cell.*

---

**End of Document**

*Ph.D. Entrance Examination Management System (PEEMS) — SRS v1.0*  
*University Academic Division — Examination Administration Cell*  
*Academic Year 2026–27*

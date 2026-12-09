import React from "react";
import { NavLink } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const CONSOLIDATED_NAV_ITEM = {
  to: "/consolidated-collection",
  icon: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
      <polyline points="14 2 14 8 20 8"/>
      <line x1="16" y1="13" x2="8" y2="13"/>
      <line x1="16" y1="17" x2="8" y2="17"/>
      <polyline points="10 9 9 9 8 9"/>
    </svg>
  ),
  label: "Consolidated Collection",
};

// Dedicated nav item for Research Director menu with updated title
const DIRECTOR_CONSOLIDATED_NAV_ITEM = {
  to: "/consolidated-collection",
  icon: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
      <polyline points="14 2 14 8 20 8"/>
      <line x1="16" y1="13" x2="8" y2="13"/>
      <line x1="16" y1="17" x2="8" y2="17"/>
      <polyline points="10 9 9 9 8 9"/>
    </svg>
  ),
  label: "Consolidated Evaluation Sheet",
};

const RD_NAV_ITEMS = [
  {
    to: "/rd-dashboard",
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
        <polyline points="14 2 14 8 20 8"/>
        <line x1="16" y1="13" x2="8" y2="13"/>
        <line x1="16" y1="17" x2="8" y2="17"/>
        <polyline points="10 9 9 9 8 9"/>
      </svg>
    ),
    label: "Internal Evaluation Sheet",
  },
];

const DIRECTOR_NAV_ITEMS = [
  {
    to: "/candidates",
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
        <circle cx="9" cy="7" r="4"/>
        <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
        <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
      </svg>
    ),
    label: "Candidates List",
  },
  {
    to: "/eligibility",
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <polyline points="9 11 12 14 22 4"/>
        <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>
      </svg>
    ),
    label: "Eligibility Results",
  },
  {
    to: "/certificate-verification",
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
        <polyline points="14 2 14 8 20 8"/>
        <path d="M9 15l2 2 4-4"/>
      </svg>
    ),
    label: "Certificate Verification",
  },
  {
    to: "/interviews",
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
        <circle cx="9" cy="7" r="4"/>
        <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
        <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
      </svg>
    ),
    label: "Interview Conduction",
  },
  {
    to: "/rankings",
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <polyline points="18 20 18 10"/><polyline points="12 20 12 4"/><polyline points="6 20 6 14"/>
      </svg>
    ),
    label: "Shortlisted Candidates",
  },
  DIRECTOR_CONSOLIDATED_NAV_ITEM,
];

const STAKEHOLDER_NAV_ITEMS = [
  {
    to: "/interviews",
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
        <polyline points="14 2 14 8 20 8"/>
        <line x1="16" y1="13" x2="8" y2="13"/>
        <line x1="16" y1="17" x2="8" y2="17"/>
        <polyline points="10 9 9 9 8 9"/>
      </svg>
    ),
    label: "Internal Evaluation Sheet",
  },
];

// Roles excluded from Consolidated Collection menu:
// 1. Internal Examiner 1 (qe_internal_1)
// 2. Internal Examiner 2 (qe_internal_2)
// 3. External Examiner 1 (qe_external_1)
// 4. External Examiner 2 (qe_external_2)
// 5. HOD (hod)
// 6. RD (rd) - while Research Director (research_director) retains access
const CONSOLIDATED_EXCLUDED_ROLES = [
  "qe_internal_1",
  "qe_internal_2",
  "qe_external_1",
  "qe_external_2",
  "hod",
  "rd",
];

export default function Sidebar() {
  const { user, isResearchDirector, isRD } = useAuth();

  // RD has dedicated menu with RD Dashboard at the top.
  // Research Director has project-wide menu (Candidates, Eligibility, Verification, Interviews, Rankings, Consolidated Collection).
  // All other stakeholders (QE Internal 1 & 2, QE External 1 & 2, HOD) have ONLY the Internal Evaluation Sheet menu.
  const rawNavItems = isRD
    ? RD_NAV_ITEMS
    : (isResearchDirector ? DIRECTOR_NAV_ITEMS : STAKEHOLDER_NAV_ITEMS);

  const navItems = CONSOLIDATED_EXCLUDED_ROLES.includes(user?.role)
    ? rawNavItems.filter((item) => item.to !== "/consolidated-collection")
    : rawNavItems;

  return (
    <aside className="sidebar">
      {/* Logo */}
      <div className="sidebar-logo">
        <div className="sidebar-logo-mark">
          <div className="logo-icon">PhD</div>
          <h2>PhD Admission</h2>
        </div>
        <p>Department-wise Shortlisting System</p>
      </div>

      {/* Navigation */}
      <nav className="sidebar-nav">
        <div className="nav-section-label">
          {isResearchDirector && !isRD ? "Main Menu" : "Evaluation Portal"}
        </div>
        {navItems.map((item) => (
          <NavLink
            key={item.label}
            to={item.to}
            end={item.to === "/"}
            className={({ isActive }) => `nav-item${isActive ? " active" : ""}`}
          >
            <span className="nav-icon">{item.icon}</span>
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>

      {/* Footer */}
      <div className="sidebar-footer">
        <div className="sidebar-footer-text">
          Academic Admission System<br />Version 1.0.0
        </div>
      </div>
    </aside>
  );
}

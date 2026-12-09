import React from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import Sidebar from "./components/Sidebar";
import Login from "./pages/Login";
import SSOHandler from "./pages/SSOHandler";
import CandidateManagement from "./pages/CandidateManagement";
import EligibilityResults from "./pages/EligibilityResults";
import CertificateVerification from "./pages/CertificateVerification";
import InterviewConduction from "./pages/InterviewConduction";
import MeritRanking from "./pages/MeritRanking";
import Rankings from "./pages/Rankings";
import RDDashboard from "./pages/RDDashboard.jsx";
import ConsolidatedCollection from "./pages/ConsolidatedCollection.jsx";

const CONSOLIDATED_EXCLUDED_ROLES = [
  "qe_internal_1",
  "qe_internal_2",
  "qe_external_1",
  "qe_external_2",
  "hod",
  "rd",
];

function AppRoutes() {
  const { isAuthenticated, isResearchDirector, isRD, user } = useAuth();
  const defaultRoute = isRD ? "/rd-dashboard" : (isResearchDirector ? "/candidates" : "/interviews");
  const isConsolidatedExcluded = CONSOLIDATED_EXCLUDED_ROLES.includes(user?.role);

  return (
    <Routes>
      {/* SSO Exchange Route: Handles single-use authorization code handoff */}
      <Route path="/sso" element={<SSOHandler />} />

      <Route
        path="/login"
        element={
          isAuthenticated ? (
            <Navigate to={defaultRoute} replace />
          ) : (
            <Login />
          )
        }
      />

      <Route
        path="/*"
        element={
          !isAuthenticated ? (
            <Navigate to="/login" replace />
          ) : (
            <div className="app-layout">
              <Sidebar />
              <div className="main-area">
                <Routes>
                  {/* Default redirect: RD -> /rd-dashboard, Research Director -> /candidates, Stakeholders -> /interviews */}
                  <Route
                    path="/"
                    element={<Navigate to={defaultRoute} replace />}
                  />

                  {/* RD Dashboard: Accessible to RD (and Research Director oversight) */}
                  <Route
                    path="/rd-dashboard"
                    element={isRD || isResearchDirector ? <RDDashboard /> : <Navigate to="/interviews" replace />}
                  />

                  {/* Research Director only routes - RD is strictly blocked */}
                  <Route
                    path="/candidates"
                    element={isResearchDirector ? <CandidateManagement /> : <Navigate to={isRD ? "/rd-dashboard" : "/interviews"} replace />}
                  />
                  <Route
                    path="/eligibility"
                    element={isResearchDirector ? <EligibilityResults /> : <Navigate to={isRD ? "/rd-dashboard" : "/interviews"} replace />}
                  />
                  <Route
                    path="/certificate-verification"
                    element={isResearchDirector ? <CertificateVerification /> : <Navigate to={isRD ? "/rd-dashboard" : "/interviews"} replace />}
                  />
                  <Route
                    path="/rankings"
                    element={<Rankings />}
                  />
                  <Route
                    path="/shortlisted"
                    element={<Rankings />}
                  />
                  <Route
                    path="/consolidated-collection"
                    element={
                      isConsolidatedExcluded ? (
                        <Navigate to={isRD ? "/rd-dashboard" : "/interviews"} replace />
                      ) : (
                        <ConsolidatedCollection />
                      )
                    }
                  />
                  <Route
                    path="/consolidated"
                    element={
                      isConsolidatedExcluded ? (
                        <Navigate to={isRD ? "/rd-dashboard" : "/interviews"} replace />
                      ) : (
                        <Navigate to="/consolidated-collection" replace />
                      )
                    }
                  />
                  <Route
                    path="/merit-ranking"
                    element={<Navigate to={isRD ? "/rd-dashboard" : (isResearchDirector ? "/rankings" : "/interviews")} replace />}
                  />
                  <Route
                    path="/dashboard"
                    element={<Navigate to={isRD ? "/rd-dashboard" : (isResearchDirector ? "/rankings" : "/interviews")} replace />}
                  />

                  {/* Interview Conduction & Evaluation: accessible to stakeholders and Research Director; RD redirected to RD dashboard */}
                  <Route path="/interviews" element={isRD ? <Navigate to="/rd-dashboard" replace /> : <InterviewConduction />} />

                  {/* Catch-all redirect */}
                  <Route
                    path="*"
                    element={<Navigate to={defaultRoute} replace />}
                  />
                </Routes>
              </div>
            </div>
          )
        }
      />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}

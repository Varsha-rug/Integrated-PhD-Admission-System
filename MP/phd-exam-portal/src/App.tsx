import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import AppLayout from './components/layout/AppLayout';
import Dashboard from './pages/Dashboard';
import ExamScheduling from './pages/ExamScheduling';
import TimetableDetails from './pages/TimetableDetails';
import ExamConduction from './pages/ExamConduction';
import EvaluationManagement from './pages/EvaluationManagement';
import Results from './pages/Results';
import ResultPublishing from './pages/ResultPublishing';
import Settings from './pages/Settings';
import CommonLogin from './pages/CommonLogin';
import { AuthProvider } from './context/AuthContext';
import { ExamProvider } from './context/ExamContext';
import { StudentProvider } from './context/StudentContext';
import StudentInstructions from './pages/student/StudentInstructions';
import StudentExam from './pages/student/StudentExam';
import StudentSubmission from './pages/student/StudentSubmission';
import StudentResult from './pages/student/StudentResult';
import QuestionPaperManagement from './pages/QuestionPaperManagement';
import EligibleCandidates from './pages/EligibleCandidates';
import HallTicketVerification from './pages/HallTicketVerification';
import CandidateAccess from './pages/CandidateAccess';
import SSOHandler from './pages/SSOHandler';
import RDOverview from './pages/rd/RDOverview';
import RDTimetable from './pages/rd/RDTimetable';
import RDQuestionPapers from './pages/rd/RDQuestionPapers';
import RDMonitoring from './pages/rd/RDMonitoring';
import RDDepartmentResults from './pages/rd/RDDepartmentResults';
import RDConsolidatedResults from './pages/rd/RDConsolidatedResults';
import RDReports from './pages/rd/RDReports';
import RDEvaluation from './pages/rd/RDEvaluation';
import { AdminRouteGuard } from './components/admin/AdminRouteGuard';
import { StudentProtectedRoute } from './components/student/StudentProtectedRoute';

const App: React.FC = () => {
  return (
    <AuthProvider>
      <ExamProvider>
        <StudentProvider>
          <BrowserRouter>
            <Routes>
              {/* Public Phone QR Verification Portal (No Login Required) */}
              <Route path="/verify-hall-ticket/:token" element={<HallTicketVerification />} />
              <Route path="/verify/:token" element={<HallTicketVerification />} />

              {/* Secure Direct Candidate Access & Session Links */}
              <Route path="/candidate/access" element={<CandidateAccess />} />
              <Route path="/candidate/activate" element={<CandidateAccess />} />
              <Route path="/exam" element={<CandidateAccess />} />

              {/* Common Login Screen (First Screen of Application) */}
              <Route path="/login" element={<CommonLogin />} />
              <Route path="/student/login" element={<CommonLogin />} />
              <Route path="/candidate/login" element={<CommonLogin />} />

              {/* Secure Single Sign-On Receiver Route */}
              <Route path="/sso" element={<SSOHandler />} />


              {/* Protected Admin Routes (inside AppLayout) */}
              <Route
                element={
                  <AdminRouteGuard>
                    <AppLayout />
                  </AdminRouteGuard>
                }
              >
                <Route path="/dashboard"                element={<Dashboard />} />
                <Route path="/admin/dashboard"          element={<Dashboard />} />
                <Route path="/admin/scheduling"         element={<ExamScheduling />} />
                <Route path="/admin/timetable"          element={<TimetableDetails />} />
                <Route path="/admin/question-papers"    element={<QuestionPaperManagement />} />
                <Route path="/admin/candidates"         element={<EligibleCandidates />} />
                <Route path="/admin/conduction"         element={<ExamConduction />} />
                <Route path="/admin/evaluation"         element={<EvaluationManagement />} />
                <Route path="/admin/results"            element={<Results />} />
                <Route path="/admin/results/publishing" element={<ResultPublishing />} />
                <Route path="/admin/settings"           element={<Settings />} />

                {/* Research Director Multi-Page Routes */}
                <Route path="/rd/overview"              element={<RDOverview />} />
                <Route path="/rd/timetable"             element={<RDTimetable />} />
                <Route path="/rd/question-papers"       element={<RDQuestionPapers />} />
                <Route path="/rd/monitoring"            element={<RDMonitoring />} />
                <Route path="/rd/evaluation"            element={<RDEvaluation />} />
                <Route path="/rd/department-results"    element={<RDDepartmentResults />} />
                <Route path="/rd/consolidated-results"  element={<RDConsolidatedResults />} />
                <Route path="/rd/reports"               element={<RDReports />} />

                {/* Legacy Root / Staff Shortcuts */}
                <Route path="/"                   element={<Navigate to="/dashboard" replace />} />
                <Route path="/scheduling"         element={<Navigate to="/admin/scheduling" replace />} />
                <Route path="/timetable"          element={<Navigate to="/admin/timetable" replace />} />
                <Route path="/question-papers"    element={<Navigate to="/admin/question-papers" replace />} />
                <Route path="/candidates"         element={<Navigate to="/admin/candidates" replace />} />
                <Route path="/conduction"         element={<Navigate to="/admin/conduction" replace />} />
                <Route path="/evaluation"         element={<Navigate to="/admin/evaluation" replace />} />
                <Route path="/results"            element={<Navigate to="/admin/results" replace />} />
                <Route path="/results/publishing" element={<Navigate to="/admin/results/publishing" replace />} />
                <Route path="/settings"           element={<Navigate to="/admin/settings" replace />} />
              </Route>

              {/* Protected Student Portal Routes */}
              <Route
                path="/student/instructions"
                element={
                  <StudentProtectedRoute requireExamNotSubmitted={true}>
                    <StudentInstructions />
                  </StudentProtectedRoute>
                }
              />

              <Route
                path="/student/exam"
                element={
                  <StudentProtectedRoute requireExamNotSubmitted={true}>
                    <StudentExam />
                  </StudentProtectedRoute>
                }
              />

              <Route
                path="/student/submission"
                element={
                  <StudentProtectedRoute requireExamSubmitted={true}>
                    <StudentSubmission />
                  </StudentProtectedRoute>
                }
              />

              <Route
                path="/student/result"
                element={
                  <StudentProtectedRoute requireExamSubmitted={true}>
                    <StudentResult />
                  </StudentProtectedRoute>
                }
              />

              {/* Catch-all redirect */}
              <Route path="*" element={<Navigate to="/login" replace />} />
            </Routes>
          </BrowserRouter>
        </StudentProvider>
      </ExamProvider>
    </AuthProvider>
  );
};

export default App;

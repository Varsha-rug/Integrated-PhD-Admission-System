import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useStudent } from '../../context/StudentContext';

interface StudentProtectedRouteProps {
  children: React.ReactNode;
  requireExamNotSubmitted?: boolean;
  requireExamSubmitted?: boolean;
}

export const StudentProtectedRoute: React.FC<StudentProtectedRouteProps> = ({
  children,
  requireExamNotSubmitted = false,
  requireExamSubmitted = false,
}) => {
  const { userRole } = useAuth();
  const { examProgress } = useStudent();

  if (!userRole) {
    return <Navigate to="/login" replace />;
  }

  if (userRole !== 'student') {
    return <Navigate to="/dashboard" replace />;
  }

  // Prevent re-entry to exam/instructions after submission
  if (requireExamNotSubmitted && examProgress.isSubmitted) {
    return <Navigate to="/student/submission" replace />;
  }

  // Prevent accessing submission page if not yet submitted
  if (requireExamSubmitted && !examProgress.isSubmitted) {
    return <Navigate to="/student/instructions" replace />;
  }

  return <>{children}</>;
};

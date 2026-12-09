import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useStudent } from '../../context/StudentContext';
import { getAuthToken, isAuthTokenExpired } from '../../services/api';

export const AdminRouteGuard: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { userRole, logout } = useAuth();
  const { examProgress } = useStudent();
  const token = getAuthToken();

  if (!userRole || !token || isAuthTokenExpired(token)) {
    if (userRole && (!token || isAuthTokenExpired(token))) {
      logout();
    }
    return <Navigate to="/login" replace />;
  }

  if (userRole === 'student') {
    if (examProgress.isSubmitted) {
      return <Navigate to="/student/submission" replace />;
    }
    return <Navigate to="/student/instructions" replace />;
  }

  return <>{children}</>;
};

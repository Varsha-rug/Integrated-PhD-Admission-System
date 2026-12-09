import React, { createContext, useContext, useState, useEffect } from 'react';

import { authApi, setAuthToken, getAuthToken, isAuthTokenExpired } from '../services/api';

export type UserRole =
  | 'student'
  | 'entrance_exam_incharge'
  | 'research_director'
  | 'associate_dean'
  | 'dean'
  | 'hod'
  | 'dept_exam_incharge';

export interface AdminUser {
  username: string;
  roleName: string;
  role?: UserRole;
  departmentCode?: string;
  departmentName?: string;
  departmentId?: number;
  assignedDepartments?: string[];
  branchGroup?: string;
}

export interface StudentUser {
  candidateId: string;
  department: string;
  examination: string;
  academicYear: string;
  loginTime: string;
}

interface AuthContextType {
  userRole: UserRole | null;
  adminUser: AdminUser | null;
  studentUser: StudentUser | null;
  login: (username: string, pass: string, role: UserRole) => Promise<{ success: boolean; error?: string }>;
  loginWithSession: (token: string, role: UserRole, user: AdminUser, examId?: string) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const AUTH_STORAGE_KEY = 'PHD_AUTH_STATE_V1';

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [userRole, setUserRole] = useState<UserRole | null>(() => {
    const token = getAuthToken();
    if (!token || isAuthTokenExpired(token)) {
      setAuthToken(null);
      localStorage.removeItem(AUTH_STORAGE_KEY);
      return null;
    }
    const saved = localStorage.getItem(AUTH_STORAGE_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed.userRole) return parsed.userRole;
      } catch (e) {
        console.error(e);
      }
    }
    return null;
  });

  const [adminUser, setAdminUser] = useState<AdminUser | null>(() => {
    const token = getAuthToken();
    if (!token || isAuthTokenExpired(token)) return null;
    const saved = localStorage.getItem(AUTH_STORAGE_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed.adminUser) return parsed.adminUser;
      } catch (e) {
        console.error(e);
      }
    }
    return null;
  });

  const [studentUser, setStudentUser] = useState<StudentUser | null>(() => {
    const token = getAuthToken();
    if (!token || isAuthTokenExpired(token)) return null;
    const saved = localStorage.getItem(AUTH_STORAGE_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed.studentUser) return parsed.studentUser;
      } catch (e) {
        console.error(e);
      }
    }
    return null;
  });

  // Listen for auth expiration events dispatched by apiRequest
  useEffect(() => {
    const handleAuthExpired = () => {
      logout();
    };
    window.addEventListener('auth:expired', handleAuthExpired);
    return () => window.removeEventListener('auth:expired', handleAuthExpired);
  }, []);

  // Save auth state to localStorage
  useEffect(() => {
    if (userRole) {
      localStorage.setItem(
        AUTH_STORAGE_KEY,
        JSON.stringify({ userRole, adminUser, studentUser })
      );
    } else {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    }
  }, [userRole, adminUser, studentUser]);

  const login = async (
    username: string,
    pass: string,
    role: UserRole
  ): Promise<{ success: boolean; error?: string }> => {
    const trimmedUser = username.trim();
    const trimmedPass = pass.trim();

    try {
      if (role === 'student') {
        const res = await authApi.candidateLogin(trimmedUser, trimmedPass);
        if (res.success && res.token) {
          setAuthToken(res.token);
          const studentData: StudentUser = {
            candidateId: res.applicationId || trimmedUser,
            department: res.department || 'Authorized Department',
            examination: 'Ph.D. Entrance Examination',
            academicYear: res.year ? `${res.year}–${String(res.year + 1).slice(2)}` : '2026–27',
            loginTime: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          };
          setUserRole('student');
          setStudentUser(studentData);
          setAdminUser(null);
          return { success: true, applicationId: res.applicationId, department: res.department, departmentCode: res.departmentCode } as any;
        }
        return { success: false, error: res.error || 'Invalid application ID or password.' };
      }

      // Any admin or operational role login
      const res = await authApi.adminLogin(trimmedUser, trimmedPass, role);
      if (res.success && res.token) {
        setAuthToken(res.token);
        const resolvedRole: UserRole = (res.role as UserRole) || 'entrance_exam_incharge';
        const userData = (res as any).user || {};
        const adminData: AdminUser = {
          username: (res as any).username || trimmedUser,
          roleName: (res as any).roleName || resolvedRole,
          role: resolvedRole,
          departmentCode: userData.departmentCode,
          departmentName: userData.departmentName,
          departmentId: userData.departmentId,
          assignedDepartments: userData.assignedDepartments,
          branchGroup: userData.branchGroup,
        };
        setUserRole(resolvedRole);
        setAdminUser(adminData);
        setStudentUser(null);
        return { success: true };
      }
      return { success: false, error: res.error || 'Invalid credentials.' };
    } catch (err: any) {
      return { success: false, error: err.message || 'Login request failed.' };
    }
  };

  const loginWithSession = (
    token: string,
    role: UserRole,
    user: AdminUser,
    examId?: string
  ) => {
    setAuthToken(token);
    setUserRole(role);
    setAdminUser(user);
    setStudentUser(null);
    try {
      localStorage.setItem(
        AUTH_STORAGE_KEY,
        JSON.stringify({ userRole: role, adminUser: user, studentUser: null })
      );
    } catch (e) {
      console.error('Failed to sync auth state immediately to localStorage:', e);
    }
    if (examId) {
      sessionStorage.setItem('currentExamId', examId);
    }
  };

  const logout = () => {
    setUserRole(null);
    setAdminUser(null);
    setStudentUser(null);
    setAuthToken(null);
    sessionStorage.removeItem('currentExamId');
    localStorage.removeItem(AUTH_STORAGE_KEY);
  };

  return (
    <AuthContext.Provider
      value={{
        userRole,
        adminUser,
        studentUser,
        login,
        loginWithSession,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

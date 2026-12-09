import React, { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth, type UserRole } from '../context/AuthContext';
import { authApi } from '../services/api';

const MAIN_PORTAL_URL = 'http://127.0.0.1:8000';

export const SSOHandler: React.FC = () => {
  const navigate = useNavigate();
  const { loginWithSession } = useAuth();
  const [status, setStatus] = useState<'exchanging' | 'success' | 'error'>('exchanging');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const executedRef = useRef(false);

  useEffect(() => {
    if (executedRef.current) return;
    executedRef.current = true;

    const processSso = async () => {
      // 1. Extract authorization code from URL fragment (#code=...)
      const hash = window.location.hash.startsWith('#')
        ? window.location.hash.substring(1)
        : window.location.hash;

      const params = new URLSearchParams(hash);
      const code = params.get('code');

      // 2. Immediately cleanse the address bar so the authorization code is purged from browser history
      try {
        window.history.replaceState(null, '', window.location.pathname);
      } catch (e) {
        // Fallback if browser security denies URL mutation
      }

      if (!code) {
        setStatus('error');
        setErrorMessage('No single-use authorization code was found in the URL fragment. Please log in through the Directorate of Research Main Portal.');
        return;
      }

      try {
        // 3. Exchange code with backend via RS256 verification and atomic replay check
        const response = await authApi.exchangeSsoCode(code);

        if (response.success && response.token) {
          const userRole = response.role as UserRole;
          const user = response.user || {
            username: response.roleName || userRole,
            roleName: response.roleName || userRole,
            role: userRole,
            departmentCode: response.user?.departmentCode,
            departmentName: response.user?.departmentName,
            departmentId: response.user?.departmentId,
            assignedDepartments: response.user?.assignedDepartments,
            branchGroup: response.user?.branchGroup,
          };

          loginWithSession(response.token, userRole, user, response.examId);
          setStatus('success');

          // 4. Role-based examination navigation
          let destination = '/dashboard';
          if (userRole === 'research_director') {
            destination = '/rd/overview';
          } else {
            destination = '/dashboard';
          }

          // Small timeout for smooth transition
          setTimeout(() => {
            navigate(destination, { replace: true });
          }, 200);
        } else {
          setStatus('error');
          setErrorMessage(response.error || 'Failed to authenticate via SSO. The authorization code may have expired or already been consumed.');
        }
      } catch (err: any) {
        setStatus('error');
        setErrorMessage(err.message || 'An unexpected error occurred during Single Sign-On exchange.');
      }
    };

    processSso();
  }, [navigate, loginWithSession]);

  return (
    <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-slate-800 rounded-xl shadow-2xl border border-slate-700 p-8 text-center">
        {status === 'exchanging' && (
          <div className="space-y-4">
            <div className="inline-block animate-spin rounded-full h-12 w-12 border-4 border-emerald-500 border-t-transparent" />
            <h2 className="text-xl font-semibold text-white">Authenticating Single Sign-On...</h2>
            <p className="text-sm text-slate-400">
              Verifying your cryptographic staff credentials with the POE-RP Examination System. Please wait.
            </p>
          </div>
        )}

        {status === 'success' && (
          <div className="space-y-4">
            <div className="inline-flex items-center justify-center h-12 w-12 rounded-full bg-emerald-900/50 text-emerald-400 border border-emerald-700 mx-auto">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <h2 className="text-xl font-semibold text-white">Authenticated Successfully</h2>
            <p className="text-sm text-slate-400">Redirecting to your authorized examination dashboard...</p>
          </div>
        )}

        {status === 'error' && (
          <div className="space-y-5">
            <div className="inline-flex items-center justify-center h-12 w-12 rounded-full bg-rose-900/50 text-rose-400 border border-rose-700 mx-auto">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </div>
            <div>
              <h2 className="text-xl font-semibold text-white">SSO Authentication Failed</h2>
              <p className="text-sm text-rose-300 mt-2 bg-rose-950/40 p-3 rounded-lg border border-rose-900/50 text-left">
                {errorMessage}
              </p>
            </div>
            <div className="pt-2">
              <a
                href={MAIN_PORTAL_URL}
                className="inline-flex items-center justify-center w-full px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-medium rounded-lg transition-colors shadow-sm"
              >
                Return to Directorate Main Portal
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default SSOHandler;

import React, { useEffect, useState } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { authApi, setAuthToken } from '../services/api';
import type { StudentUser } from '../context/AuthContext';
import { useStudent } from '../context/StudentContext';
import { ShieldAlert, ArrowRight, Loader2, CheckCircle2 } from 'lucide-react';
import ptuLogo from '../assets/ptu-logo.png';

export const CandidateAccess: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { loginStudent, examProgress } = useStudent();

  const token = searchParams.get('token');
  const appIdParam = searchParams.get('appId') || searchParams.get('candidateId');

  const [loading, setLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successInfo, setSuccessInfo] = useState<{ name: string; appId: string; department: string } | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function authenticateCandidate() {
      if (!token) {
        if (isMounted) {
          setLoading(false);
          setErrorMessage('No authentication token was provided in the access link. Please sign in with your Application ID.');
        }
        return;
      }

      try {
        setLoading(true);
        setErrorMessage(null);

        // Exchange the email access token for an active candidate session
        const res: any = await authApi.candidateTokenLogin(token);

        if (!isMounted) return;

        if (res && res.success && res.token) {
          // Store session token in secure storage
          setAuthToken(res.token);

          // Configure student session in context
          const studentData: StudentUser = {
            candidateId: res.applicationId || appIdParam || 'CANDIDATE',
            department: res.department || 'General',
            examination: 'Ph.D. Entrance Examination',
            academicYear: res.year ? `${res.year}–${String(res.year + 1).slice(2)}` : '2026–27',
            loginTime: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          };

          // Also set StudentContext with candidate's actual department
          loginStudent(studentData.candidateId, 'SECURE_SESSION', res.department, res.departmentCode);

          // Store auth state into localStorage so page reloads on any device stay logged in
          localStorage.setItem(
            'PHD_AUTH_STATE_V1',
            JSON.stringify({
              userRole: 'student',
              adminUser: null,
              studentUser: studentData,
            })
          );

          setSuccessInfo({
            name: res.candidateName || 'Candidate',
            appId: res.applicationId || appIdParam || '',
            department: res.department || '',
          });

          // Smooth redirect to student instructions after verification
          setTimeout(() => {
            if (examProgress.isSubmitted) {
              navigate('/student/submission', { replace: true });
            } else if (examProgress.isExamStarted) {
              navigate('/student/exam', { replace: true });
            } else {
              navigate('/student/instructions', { replace: true });
            }
          }, 1200);
        } else {
          setErrorMessage(res?.error || 'Invalid or expired examination access link. Please sign in manually.');
          setLoading(false);
        }
      } catch (err: any) {
        if (!isMounted) return;
        setErrorMessage(err?.message || 'Verification request failed. Please check network connection and try again.');
        setLoading(false);
      }
    }

    authenticateCandidate();

    return () => {
      isMounted = false;
    };
  }, [token, appIdParam, navigate, loginStudent, examProgress]);

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col justify-between select-none">
      {/* Top Academic Header */}
      <header className="bg-slate-950 py-4 px-6 border-b border-slate-800 shadow-md">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3.5">
            <img
              src={ptuLogo}
              alt="PTU Seal"
              className="w-10 h-12 object-contain drop-shadow-sm shrink-0"
            />
            <div>
              <h1 className="text-sm sm:text-base font-bold tracking-tight text-white uppercase">
                Puducherry Technological University
              </h1>
              <p className="text-xs text-slate-400">
                Ph.D. Entrance Examination — Candidate Session Authentication
              </p>
            </div>
          </div>
          <span className="text-xs font-mono text-slate-300 bg-slate-900 border border-slate-800 px-3 py-1 rounded">
            AY 2026–27
          </span>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-slate-950 rounded-2xl shadow-2xl border border-slate-800 overflow-hidden text-center p-8">
          {loading ? (
            /* Loading State */
            <div className="py-8 space-y-4">
              <div className="w-14 h-14 mx-auto rounded-full bg-blue-950 border border-blue-800 flex items-center justify-center text-blue-400">
                <Loader2 size={28} className="animate-spin text-blue-400" />
              </div>
              <h2 className="text-base font-semibold text-white">
                Authenticating Examination Session...
              </h2>
              <p className="text-xs text-slate-400 max-w-xs mx-auto leading-relaxed">
                Verifying institutional access token for candidate portal. Please wait.
              </p>
            </div>
          ) : successInfo ? (
            /* Success Transition */
            <div className="py-6 space-y-4">
              <div className="w-14 h-14 mx-auto rounded-full bg-emerald-950 border border-emerald-800 flex items-center justify-center text-emerald-400">
                <CheckCircle2 size={30} />
              </div>
              <div>
                <h2 className="text-base font-bold text-white">
                  Welcome, {successInfo.name}
                </h2>
                <p className="text-xs text-emerald-400 font-mono mt-1">
                  Application ID: {successInfo.appId}
                </p>
                {successInfo.department && (
                  <p className="text-xs text-slate-400 mt-0.5">
                    {successInfo.department}
                  </p>
                )}
              </div>
              <p className="text-xs text-slate-400 pt-2">
                Session authenticated successfully. Loading instructions...
              </p>
            </div>
          ) : (
            /* Error State */
            <div className="py-6 space-y-5">
              <div className="w-14 h-14 mx-auto rounded-full bg-red-950/80 border border-red-800 flex items-center justify-center text-red-400">
                <ShieldAlert size={28} />
              </div>
              <div>
                <h2 className="text-base font-bold text-white">
                  Access Link Verification Failed
                </h2>
                <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                  {errorMessage || 'This examination access link is expired or invalid.'}
                </p>
              </div>

              <div className="pt-2 flex flex-col gap-2">
                <Link
                  to={appIdParam ? `/login?candidateId=${encodeURIComponent(appIdParam)}` : '/login'}
                  className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs rounded-lg transition-colors flex items-center justify-center gap-1.5 shadow-md"
                >
                  <span>Go to Examination Login</span>
                  <ArrowRight size={14} />
                </Link>
                <p className="text-[11px] text-slate-500">
                  You can log in directly using your registered Application ID.
                </p>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Footer */}
      <footer className="py-4 text-center border-t border-slate-800 bg-slate-950 text-xs text-slate-500">
        Office of the Controller of Examinations — Puducherry Technological University
      </footer>
    </div>
  );
};

export default CandidateAccess;

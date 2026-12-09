import React, { useState, useEffect } from 'react';
import { useNavigate, Navigate, useSearchParams, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useStudent } from '../context/StudentContext';
import { warmUpBackend } from '../services/api';
import {
  Lock,
  User,
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
} from 'lucide-react';
import ptuLogo from '../assets/ptu-logo.png';

const CommonLogin: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { userRole, login } = useAuth();
  const { loginStudent, examProgress } = useStudent();

  const tokenParam = searchParams.get('token');
  const candidateIdParam = searchParams.get('candidateId') || searchParams.get('appId');
  const roleParam = searchParams.get('role');

  const isCandidateOnlyMode =
    location.pathname.startsWith('/candidate') ||
    location.pathname.startsWith('/student') ||
    Boolean(candidateIdParam) ||
    roleParam === 'student' ||
    roleParam === 'candidate';

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isUserReadOnly, setIsUserReadOnly] = useState(true);
  const [isPassReadOnly, setIsPassReadOnly] = useState(true);

  useEffect(() => {
    warmUpBackend();
  }, []);

  useEffect(() => {
    setUsername(candidateIdParam || '');
    setPassword('');
  }, [candidateIdParam]);

  if (tokenParam) {
    return <Navigate to={`/candidate/access?${searchParams.toString()}`} replace />;
  }

  if (userRole && userRole !== 'student') {
    if (userRole === 'research_director') return <Navigate to="/rd/overview" replace />;
    return <Navigate to="/dashboard" replace />;
  }
  if (userRole === 'student') {
    if (examProgress.isSubmitted) return <Navigate to="/student/submission" replace />;
    if (examProgress.isExamStarted) return <Navigate to="/student/exam" replace />;
    return <Navigate to="/student/instructions" replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (!username.trim() || !password.trim()) {
      setErrorMessage('Please enter both your Application ID and password.');
      return;
    }

    setIsLoading(true);
    const result = await login(username, password, 'student');
    setIsLoading(false);

    if (result.success) {
      const studentDept = (result as any).department;
      const studentDeptCode = (result as any).departmentCode;
      const finalCandidateId = (result as any).applicationId || username.trim();
      loginStudent(finalCandidateId, password, studentDept, studentDeptCode);
      if (examProgress.isSubmitted) navigate('/student/submission');
      else if (examProgress.isExamStarted) navigate('/student/exam');
      else navigate('/student/instructions');
    } else {
      setErrorMessage(result.error || 'Invalid Application ID or password. Please try again.');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between text-slate-800 select-none">
      {/* Top Academic Header - Centered & Prominent */}
      <header className="bg-navy-950 text-white py-4 px-6 border-b border-navy-800 shadow-sm">
        <div className="max-w-6xl mx-auto flex items-center justify-center relative">
          <div className="flex items-center gap-4 text-center sm:text-left">
            <img
              src={ptuLogo}
              alt="Puducherry Technological University"
              className="w-14 h-18 sm:w-16 sm:h-20 object-contain drop-shadow-sm shrink-0"
            />
            <div className="flex flex-col items-center sm:items-start">
              <h1 className="text-lg sm:text-xl md:text-2xl font-extrabold tracking-tight text-white uppercase leading-tight">
                PUDUCHERRY TECHNOLOGICAL UNIVERSITY
              </h1>
              <p className="text-xs sm:text-sm text-blue-200 font-medium tracking-wide mt-1">
                Ph.D. Online Examination Portal
              </p>
            </div>
          </div>

          <div className="hidden lg:block absolute right-0 text-right">
            <span className="text-[10px] uppercase tracking-wider text-slate-400 block font-mono">
              Academic Year
            </span>
            <span className="text-xs font-bold font-mono text-white bg-navy-900 border border-navy-800 px-3 py-1 rounded inline-block">
              2026–27
            </span>
          </div>
        </div>
      </header>

      {/* Main Content: Clean, Focused Login Card */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-6 my-auto">
        <div className="w-full max-w-[420px] bg-white rounded-xl shadow-md border border-slate-200 overflow-hidden">
          
          {/* Card Header with Blue Background */}
          <div className="bg-navy-900 text-white py-4 px-6 text-center border-b border-navy-800">
            <h2 className="text-base font-bold tracking-wider uppercase text-white">
              {isCandidateOnlyMode ? 'Candidate Examination Sign-In' : 'Portal Sign-In'}
            </h2>
          </div>

          {/* Form */}
          <form
            onSubmit={handleSubmit}
            className="p-6 space-y-4"
            autoComplete="off"
          >
            {/* Decoy fields to capture browser automatic autofill */}
            <input
              type="text"
              name="fake_autofill_prevention_user"
              style={{ display: 'none' }}
              tabIndex={-1}
              autoComplete="off"
            />
            <input
              type="password"
              name="fake_autofill_prevention_pass"
              style={{ display: 'none' }}
              tabIndex={-1}
              autoComplete="new-password"
            />

            {/* Error Message */}
            {errorMessage && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 flex items-start gap-2 text-rose-800 text-xs font-medium">
                <AlertCircle size={15} className="text-rose-600 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Candidate Application ID Input */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                Application ID / Roll No.
              </label>
              <div className="relative">
                <input
                  key="candidate_app_id_input"
                  type="text"
                  required
                  name="candidate_application_id"
                  id="candidate_application_id"
                  autoComplete="off"
                  spellCheck={false}
                  readOnly={isUserReadOnly}
                  onFocus={() => setIsUserReadOnly(false)}
                  value={username}
                  onChange={(e) => setUsername(e.target.value.toUpperCase())}
                  placeholder="e.g. PHD20260015"
                  className="w-full text-sm pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:bg-white focus:ring-2 focus:ring-navy-700 focus:border-navy-700 transition-colors uppercase font-mono"
                />
                <User size={16} className="absolute left-3 top-3 text-slate-400" />
              </div>
            </div>

            {/* Password Input */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  key="candidate_pass_input"
                  type={showPassword ? 'text' : 'password'}
                  required
                  name="candidate_portal_password"
                  id="candidate_portal_password"
                  autoComplete="new-password"
                  spellCheck={false}
                  readOnly={isPassReadOnly}
                  onFocus={() => setIsPassReadOnly(false)}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full text-sm pl-9 pr-10 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:bg-white focus:ring-2 focus:ring-navy-700 focus:border-navy-700 transition-colors"
                />
                <Lock size={16} className="absolute left-3 top-3 text-slate-400" />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 transition-colors p-0.5 cursor-pointer"
                  title={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {/* Submit Button */}
            <div className="pt-2">
              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-2.5 px-4 bg-navy-800 hover:bg-navy-900 active:bg-navy-950 disabled:opacity-60 disabled:cursor-not-allowed text-white font-bold text-xs uppercase tracking-wider rounded-lg transition-colors shadow-xs flex items-center justify-center gap-2 group cursor-pointer"
              >
                <span>{isLoading ? 'Verifying Candidate Credentials…' : 'Sign In as Candidate'}</span>
                {!isLoading && (
                  <ArrowRight size={15} className="group-hover:translate-x-0.5 transition-transform" />
                )}
              </button>
            </div>

            {/* Staff Entry Redirect Notice */}
            <div className="pt-3 border-t border-slate-200 text-center">
              <p className="text-xs text-slate-600">
                Staff member or examiner?{' '}
                <a
                  href="http://127.0.0.1:8000"
                  className="text-blue-700 hover:text-blue-900 font-semibold underline"
                >
                  Enter via Directorate Main Portal →
                </a>
              </p>
            </div>
          </form>
        </div>
      </main>

      {/* Clean, Simple Footer */}
      <footer className="py-4 text-center border-t border-slate-200 bg-white text-xs text-slate-500 font-medium">
        Puducherry Technological University · Ph.D. Online Examination Portal | Academic Year 2026–27
      </footer>
    </div>
  );
};

export default CommonLogin;

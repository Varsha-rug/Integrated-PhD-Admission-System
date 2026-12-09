import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { hallTicketApi } from '../services/api';
import { ShieldCheck, ShieldAlert, AlertTriangle, GraduationCap, Calendar, Clock, BookOpen, User, ArrowLeft } from 'lucide-react';


interface VerificationData {
  valid: boolean;
  status?: string;
  hallTicketNumber?: string;
  candidateName?: string;
  appId?: string;
  email?: string;
  departmentName?: string;
  departmentId?: string;
  academicYear?: string;
  examDate?: string;
  session?: string;
  startTime?: string;
  endTime?: string;
  duration?: string;
  verificationToken?: string;
  verifiedAt?: string;
  institution?: string;
  error?: string;
  message?: string;
  revocationReason?: string;
}

const HallTicketVerification: React.FC = () => {
  const { token } = useParams<{ token: string }>();
  const [loading, setLoading] = useState<boolean>(true);
  const [data, setData] = useState<VerificationData | null>(null);

  useEffect(() => {
    async function verify() {
      if (!token) {
        setLoading(false);
        return;
      }
      try {
        const res = await hallTicketApi.verifyToken(token);
        setData(res as unknown as VerificationData);
      } catch (err: any) {

        setData({
          valid: false,
          error: 'NETWORK_ERROR',
          message: err.message || 'Unable to connect to verification server.',
        });
      } finally {
        setLoading(false);
      }
    }
    verify();
  }, [token]);

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col items-center justify-center p-4 selection:bg-blue-600 selection:text-white">
      {/* Institutional Top Bar */}
      <div className="w-full max-w-xl mb-6 text-center">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-blue-900/60 border border-blue-700/50 mb-3 shadow-lg shadow-blue-950/50">
          <GraduationCap size={32} className="text-blue-400" />
        </div>
        <h1 className="text-xl md:text-2xl font-bold tracking-tight text-white uppercase">
          Puducherry Technological University
        </h1>
        <p className="text-xs md:text-sm text-slate-400 mt-1">
          Examination Wing — Ph.D. Entrance Examination 2026–27
        </p>
        <p className="text-[11px] font-mono text-blue-400 uppercase tracking-widest mt-1">
          Official Digital Hall Ticket Verification Seal
        </p>
      </div>

      {/* Main Verification Card */}
      <div className="w-full max-w-xl bg-slate-800/90 backdrop-blur border border-slate-700 rounded-2xl shadow-2xl overflow-hidden">
        {loading ? (
          <div className="p-12 text-center">
            <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
            <p className="text-sm font-medium text-slate-300">Verifying cryptographic digital seal...</p>
            <p className="text-xs text-slate-500 mt-1">Connecting to authoritative examination registry</p>
          </div>
        ) : !data || !data.valid ? (
          <div className="p-8 text-center">
            {data?.status === 'REVOKED' ? (
              <>
                <div className="w-16 h-16 rounded-full bg-red-950/80 border border-red-700/60 flex items-center justify-center mx-auto mb-4 text-red-400">
                  <AlertTriangle size={36} />
                </div>
                <h2 className="text-xl font-bold text-red-400 mb-2">Hall Ticket Revoked</h2>
                <p className="text-sm text-slate-300 mb-4">
                  {data.message || 'This hall ticket has been officially revoked by the university.'}
                </p>
                {data.revocationReason && (
                  <div className="bg-red-950/40 border border-red-900/60 rounded-lg p-3 text-xs text-red-300 max-w-md mx-auto mb-4">
                    <strong>Revocation Reason:</strong> {data.revocationReason}
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="w-16 h-16 rounded-full bg-red-950/80 border border-red-700/60 flex items-center justify-center mx-auto mb-4 text-red-400">
                  <ShieldAlert size={36} />
                </div>
                <h2 className="text-xl font-bold text-red-400 mb-2">Invalid Verification Token</h2>
                <p className="text-sm text-slate-300 mb-4">
                  The scanned QR verification token does not match any authenticated examination record in the PTU registry.
                </p>
                <div className="bg-slate-900/60 border border-slate-700 rounded-lg p-3 text-xs text-slate-400 max-w-md mx-auto mb-4 font-mono break-all">
                  Token: {token || 'None provided'}
                </div>
              </>
            )}
            <p className="text-xs text-slate-500">
              If you believe this is an error, please contact the Office of Controller of Examinations, PTU.
            </p>
          </div>
        ) : (
          <div>
            {/* Valid Badge Banner */}
            <div className="bg-emerald-950/80 border-b border-emerald-800/70 p-4 px-6 flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center shrink-0 text-emerald-400">
                <ShieldCheck size={24} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-emerald-300 uppercase tracking-wide">
                    Authentic & Verified Hall Ticket
                  </span>
                  <span className="bg-emerald-500/20 text-emerald-300 text-[10px] font-mono px-2 py-0.5 rounded-full border border-emerald-500/40">
                    VALID
                  </span>
                </div>
                <p className="text-xs text-emerald-400/80 mt-0.5">
                  Official Record Verified by PTU Examination Wing
                </p>
              </div>
            </div>

            {/* Candidate & Exam Metadata Grid */}
            <div className="p-6 space-y-4">
              <div className="bg-slate-900/70 border border-slate-700/70 rounded-xl p-4">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
                  <User size={14} className="text-blue-400" />
                  Candidate Details
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                  <div>
                    <span className="text-xs text-slate-400 block">Candidate Name</span>
                    <span className="font-bold text-white text-base">{data.candidateName}</span>
                  </div>
                  <div>
                    <span className="text-xs text-slate-400 block">Application ID</span>
                    <span className="font-mono font-bold text-blue-400 text-base">{data.appId}</span>
                  </div>
                  <div>
                    <span className="text-xs text-slate-400 block">Hall Ticket Number</span>
                    <span className="font-mono font-semibold text-slate-200">{data.hallTicketNumber}</span>
                  </div>
                  <div>
                    <span className="text-xs text-slate-400 block">Programme</span>
                    <span className="font-semibold text-slate-200">Ph.D. Entrance Examination</span>
                  </div>
                </div>
              </div>

              <div className="bg-slate-900/70 border border-slate-700/70 rounded-xl p-4">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
                  <BookOpen size={14} className="text-blue-400" />
                  Scheduled Examination Session
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                  <div className="sm:col-span-2">
                    <span className="text-xs text-slate-400 block">Department</span>
                    <span className="font-bold text-white text-base">
                      {data.departmentName} {data.departmentId ? `(${data.departmentId})` : ''}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-slate-400 block flex items-center gap-1">
                      <Calendar size={12} /> Examination Date
                    </span>
                    <span className="font-semibold text-slate-200">{data.examDate}</span>
                  </div>
                  <div>
                    <span className="text-xs text-slate-400 block flex items-center gap-1">
                      <Clock size={12} /> Session Slot
                    </span>
                    <span className="font-semibold text-emerald-400">{data.session}</span>
                  </div>
                  <div>
                    <span className="text-xs text-slate-400 block">Start / End Time</span>
                    <span className="font-semibold text-slate-200">{data.startTime} – {data.endTime}</span>
                  </div>
                  <div>
                    <span className="text-xs text-slate-400 block">Duration</span>
                    <span className="font-semibold text-slate-200">{data.duration || '3 Hours'}</span>
                  </div>
                </div>
              </div>

              {/* Cryptographic Verification Details */}
              <div className="p-3 bg-slate-900/40 border border-slate-800 rounded-lg text-xs space-y-1.5 text-slate-400">
                <div className="flex items-center justify-between">
                  <span>Cryptographic Token:</span>
                  <span className="font-mono text-[11px] text-slate-300">{data.verificationToken?.slice(0, 16)}...</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Verified Timestamp:</span>
                  <span className="text-[11px] text-slate-300">
                    {data.verifiedAt ? new Date(data.verifiedAt).toLocaleString('en-GB') : new Date().toLocaleString('en-GB')}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Authorized Authority:</span>
                  <span className="text-[11px] text-slate-300">Controller of Examinations, PTU</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Footer Navigation */}
        <div className="p-4 bg-slate-900/90 border-t border-slate-700/60 flex items-center justify-between text-xs text-slate-400">
          <span>Official Portal: <a href="https://ptu.ac.in" target="_blank" rel="noreferrer" className="text-blue-400 hover:underline">ptu.ac.in</a></span>
          <Link to="/login" className="flex items-center gap-1 text-slate-300 hover:text-white transition-colors">
            <ArrowLeft size={12} /> Candidate Login
          </Link>
        </div>
      </div>
    </div>
  );
};

export default HallTicketVerification;

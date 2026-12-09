import type {
  ResultProcessingRecord,
  ResultProcessingActivityLog,
  CandidateEvaluationRecord,
} from '../types';
import { generateInitialEvaluationData, EVAL_STORAGE_KEY } from './mockEvaluationData';

export const RESULT_STORAGE_KEY = 'PHD_RESULT_PROCESSING_DATA_V6';

/**
 * Migration check: Clear legacy storage keys if present
 */
function clearObsoleteLegacyStorage() {
  const legacyKeys = [
    'PHD_RESULT_PROCESSING_DATA_V1',
    'PHD_RESULT_PROCESSING_DATA_V2',
    'PHD_RESULT_PROCESSING_DATA_V3',
    'PHD_RESULT_PROCESSING_DATA_V4',
    'PHD_RESULT_PROCESSING_DATA_V5',
    'PHD_EVALUATION_DATA_V1',
    'PHD_EVALUATION_DATA_V2',
    'PHD_EVALUATION_DATA_V3',
    'PHD_EVALUATION_DATA_V4',
  ];
  legacyKeys.forEach((key) => localStorage.removeItem(key));
}

clearObsoleteLegacyStorage();

/**
 * Generates initial dataset for Result Processing Management.
 * INITIAL STATE IS STRICTLY ZERO RECORDS (empty array).
 */
export function generateInitialResultProcessingData(): ResultProcessingRecord[] {
  // Check localStorage first
  const saved = localStorage.getItem(RESULT_STORAGE_KEY);
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        return parsed;
      }
    } catch (e) {
      console.error(e);
    }
  }

  // Get evaluation records if any exist
  const evalRecords: CandidateEvaluationRecord[] = generateInitialEvaluationData();
  if (evalRecords.length === 0) {
    return [];
  }

  const initialRecords: ResultProcessingRecord[] = evalRecords.map((evalRec) => {
    const isVerified = evalRec.evaluationStatus === 'Verified' || Boolean((evalRec as any).verificationStatus === 'Verified') || Boolean((evalRec as any).finalizedAt);

    // Initial result processing status MUST be 'Pending Processing' - requires explicit user action to process
    const processingStatus = 'Pending Processing';
    const marksObtained = evalRec.marksObtained !== null ? evalRec.marksObtained : null;
    const maxMarks = 30;
    const percentage = isVerified ? evalRec.percentage : null;

    return {
      id: `RES-${evalRec.candidateAppId}`,
      candidateAppId: evalRec.candidateAppId,
      candidateName: evalRec.candidateName || evalRec.candidateAppId,
      departmentId: evalRec.departmentId,
      departmentName: evalRec.departmentName,
      departmentShortName: evalRec.departmentShortName,
      examination: evalRec.examination,
      academicYear: '2026–27',
      evaluationStatus: evalRec.evaluationStatus,
      submissionStatus: evalRec.submissionStatus,
      submittedAt: evalRec.submittedAt,
      marksObtained,
      maxMarks,
      percentage,
      processingStatus,
      processedAt: undefined,
      finalizedAt: undefined,
      verifiedAt: isVerified ? 'Today' : undefined,
      verifiedBy: isVerified ? 'Administrator' : undefined,
    };
  });

  localStorage.setItem(RESULT_STORAGE_KEY, JSON.stringify(initialRecords));
  return initialRecords;
}

export function saveResultProcessingRecordsToStorage(records: ResultProcessingRecord[]) {
  localStorage.setItem(RESULT_STORAGE_KEY, JSON.stringify(records));
}

export function resetResultProcessingData(): ResultProcessingRecord[] {
  localStorage.removeItem(RESULT_STORAGE_KEY);
  localStorage.removeItem(EVAL_STORAGE_KEY);
  localStorage.removeItem('PHD_CONSOLIDATED_PDF_GENERATED');
  localStorage.removeItem('PHD_EXAM_SESSIONS_V4');
  localStorage.removeItem('PHD_QUESTION_PAPERS_V4');
  return [];
}

export const INITIAL_RESULT_ACTIVITIES: ResultProcessingActivityLog[] = [];


import type {
  CandidateEvaluationRecord,
  QuestionEvaluationItem,
  EvaluationActivityLog,
  SubmissionStatus,
  EvaluationStatus,
} from '../types';
import { DEPARTMENTS } from './departments';

// 30 Academic Questions for Ph.D. Entrance Evaluation
const EVALUATION_QUESTIONS_BANK: { q: string; options: string[]; correct: string }[] = [
  { q: 'Which data structure follows the First-In, First-Out (FIFO) operational principle?', options: ['Stack', 'Queue', 'Tree', 'Graph'], correct: 'B' },
  { q: 'What is the worst-case time complexity of the QuickSort algorithm under an unbalanced pivot strategy?', options: ['O(n log n)', 'O(n)', 'O(n²)', 'O(1)'], correct: 'C' },
  { q: 'In relational database design, which Normal Form specifically eliminates transitive functional dependencies?', options: ['1NF', '2NF', '3NF', 'BCNF'], correct: 'C' },
  { q: 'Which OSI transport layer protocol provides reliable, connection-oriented packet delivery with flow control?', options: ['UDP', 'TCP', 'ICMP', 'BGP'], correct: 'B' },
  { q: 'What is the primary function of an Operating System Kernel?', options: ['User Interface Rendering', 'Resource Allocation & Hardware Abstraction', 'Compiler Execution', 'Web Browsing'], correct: 'B' },
  { q: 'Which algorithm is used to find all-pairs shortest paths in a weighted directed graph without negative cycles?', options: ['Dijkstra', 'Floyd-Warshall', 'Kruskal', 'Prim'], correct: 'B' },
  { q: 'In Object-Oriented Programming, what mechanism allows a subclass to provide a specific implementation of a method declared in its superclass?', options: ['Method Overloading', 'Method Overriding', 'Encapsulation', 'Multiple Inheritance'], correct: 'B' },
  { q: 'Which machine learning paradigm learns an optimal decision policy through scalar reward signals received from an environment?', options: ['Supervised Learning', 'Unsupervised Learning', 'Reinforcement Learning', 'Self-Supervised Learning'], correct: 'C' },
  { q: 'What is the average-case search time complexity in a balanced Binary Search Tree (AVL Tree)?', options: ['O(1)', 'O(n)', 'O(log n)', 'O(n log n)'], correct: 'C' },
  { q: 'Which page replacement policy suffers from Belady’s Anomaly under certain memory reference strings?', options: ['LRU', 'FIFO', 'OPT', 'LFU'], correct: 'B' },
  { q: 'In asymmetric key cryptography (RSA), which mathematical property ensures computational security?', options: ['Discrete Logarithms', 'Factoring Large Composite Prime Numbers', 'Elliptic Curve Point Multiplication', 'Symmetric Matrix Inversion'], correct: 'B' },
  { q: 'Which software development process model is characterized by iterative releases following risk analysis at each phase?', options: ['Waterfall', 'Spiral Model', 'V-Model', 'Big Bang'], correct: 'B' },
  { q: 'What is the main objective of CPU Pipelining in computer architecture?', options: ['Decrease Instruction Execution Latency', 'Increase Instruction Throughput', 'Reduce Main Memory Access Overhead', 'Eliminate Branch Hazards'], correct: 'B' },
  { q: 'Which network protocol maps an IP address to a physical MAC address on a local Ethernet segment?', options: ['DNS', 'ARP', 'DHCP', 'RARP'], correct: 'B' },
  { q: 'In ACID properties of database transactions, what does the "A" stand for?', options: ['Atomicity', 'Authenticity', 'Availability', 'Abstraction'], correct: 'A' },
  { q: 'Which heuristic search algorithm uses both path cost g(n) and estimated distance to goal h(n)?', options: ['BFS', 'DFS', 'A* Search Algorithm', 'Greedy Best-First'], correct: 'C' },
  { q: 'Which memory hierarchy component operates directly at CPU clock speed with the lowest latency?', options: ['L1 Cache', 'L3 Cache', 'CPU Registers', 'DRAM'], correct: 'C' },
  { q: 'In compiler design, which phase converts source code string stream into a sequence of tokens?', options: ['Syntax Analysis', 'Lexical Analysis (Scanning)', 'Semantic Analysis', 'Code Generation'], correct: 'B' },
  { q: 'Which concurrency control mechanism prevents deadlocks by establishing a total ordering among locks?', options: ['2PL', 'Strict 2PL', 'Lock Ordering / Hierarchical Locking', 'Optimistic Concurrency Control'], correct: 'C' },
  { q: 'What is the purpose of the Subnet Mask in IPv4 networking?', options: ['Encrypt IP Headers', 'Separate Network ID from Host ID', 'Assign Dynamic IP Addresses', 'Translate MAC Addresses'], correct: 'B' },
  { q: 'Which design pattern restricts class instantiation to a single instance across an application?', options: ['Factory Method', 'Singleton Pattern', 'Observer Pattern', 'Strategy Pattern'], correct: 'B' },
  { q: 'What type of grammar forms the theoretical basis for context-free parsers in modern compilers?', options: ['Type 0', 'Type 1', 'Type 2 Context-Free Grammar', 'Type 3 Regular'], correct: 'C' },
  { q: 'In deep learning, which activation function mitigates the vanishing gradient problem in deep neural networks?', options: ['Sigmoid', 'tanh', 'Rectified Linear Unit (ReLU)', 'Softmax'], correct: 'C' },
  { q: 'Which CPU scheduling strategy guarantees minimum average waiting time for a given set of processes?', options: ['FCFS', 'Shortest Job First (SJF)', 'Round Robin', 'Priority Scheduling'], correct: 'B' },
  { q: 'What is the primary function of a B-Tree index in database management systems?', options: ['Enforce Foreign Keys', 'Provide logarithmic time search, insertion, and deletion', 'Compress blob fields', 'Generate primary keys'], correct: 'B' },
  { q: 'Which software testing technique evaluates software internal code structure, control flow, and logic paths?', options: ['Black-Box Testing', 'White-Box Testing', 'Acceptance Testing', 'Usability Testing'], correct: 'B' },
  { q: 'Which protocol is used for securely accessing and managing remote terminal sessions over encrypted networks?', options: ['Telnet', 'SSH (Secure Shell)', 'FTP', 'SNMP'], correct: 'B' },
  { q: 'What does the CAP theorem state regarding distributed data stores under network partition?', options: ['Can provide C, A, and P simultaneously', 'Can provide at most TWO of C, A, and P simultaneously', 'Consistency must always be sacrificed', 'Partition tolerance is only for single nodes'], correct: 'B' },
  { q: 'Which statistical metric measures the strength and direction of linear association between two continuous variables?', options: ['Standard Deviation', 'Pearson Correlation Coefficient (r)', 'Variance', 'Mode'], correct: 'B' },
  { q: 'In empirical research methodology, what is the primary purpose of a Null Hypothesis (H0)?', options: ['To prove researcher opinion', 'To state that no significant effect or relationship exists as baseline', 'To outline future work', 'To guarantee results'], correct: 'B' },
];

function build30QuestionsForCandidate(candidateIndex: number): QuestionEvaluationItem[] {
  // ~80% score rate for realistic evaluation data
  const isHighScorer = candidateIndex % 3 !== 0;

  return EVALUATION_QUESTIONS_BANK.map((item, idx) => {
    let candidateAnswer = item.correct;
    if (!isHighScorer && idx % 4 === 1) {
      const choices = ['A', 'B', 'C', 'D'].filter((c) => c !== item.correct);
      candidateAnswer = choices[idx % choices.length];
    } else if (candidateIndex % 7 === 0 && idx >= 27) {
      candidateAnswer = 'Unanswered';
    }

    const isCorrect = candidateAnswer === item.correct;
    const isUnanswered = candidateAnswer === 'Unanswered';
    const awardedMarks = isCorrect ? 1 : 0;
    const status = isUnanswered ? 'Unanswered' : isCorrect ? 'Correct' : 'Incorrect';

    return {
      id: idx + 1,
      questionNumber: idx + 1,
      questionText: item.q,
      candidateAnswer,
      correctAnswer: item.correct,
      maxMarks: 1,
      awardedMarks,
      status,
    };
  });
}

/**
 * Calculates complete evaluation statistics for a candidate record:
 * - 100 Multiple Choice Questions (150 Maximum Marks)
 * - Section A (Q1–Q50): 50 Qs × 1 Mark = 50 Marks
 * - Section B (Q51–Q100): 50 Qs × 2 Marks = 100 Marks
 */
export function calculateRecordScore(questions: QuestionEvaluationItem[]) {
  const totalQuestions = questions.length;
  const getQMarks = (q: any): number => {
    if (typeof q.maxMarks === 'number') return q.maxMarks;
    if (typeof q.marks === 'number') return q.marks;
    if (q.section === 'SECTION_A' || q.section === 'A') return 1;
    if (q.section === 'SECTION_B' || q.section === 'B') return 2;
    return (q.questionNumber && q.questionNumber <= 50) ? 1 : 2;
  };

  const getPenalty = (q: any): number => {
    const isSecA = q.section === 'SECTION_A' || q.section === 'A' || (q.questionNumber && q.questionNumber <= 50) || getQMarks(q) === 1;
    return isSecA ? 1 : 2;
  };

  const maxMarks = questions.length > 0
    ? questions.reduce((acc, q) => acc + getQMarks(q), 0)
    : 150;

  let attemptedQuestions = 0;
  let correctAnswers = 0;
  let incorrectAnswers = 0;
  let unansweredQuestions = 0;
  let marksObtained = 0;

  questions.forEach((q) => {
    // 'Unanswered' status OR empty candidateAnswer means not attempted
    const isUnanswered =
      q.status === 'Unanswered' ||
      !q.candidateAnswer ||
      q.candidateAnswer === 'Unanswered' ||
      q.candidateAnswer === null;

    if (isUnanswered) {
      unansweredQuestions++;
    } else {
      attemptedQuestions++;
      const isCorrect =
        q.status === 'Correct' ||
        (q.candidateAnswer && q.candidateAnswer === q.correctAnswer);
      if (isCorrect) {
        correctAnswers++;
        // Use already-stored awardedMarks if valid and positive; otherwise derive from maxMarks
        const qM =
          typeof q.awardedMarks === 'number' && q.awardedMarks > 0
            ? q.awardedMarks
            : getQMarks(q);
        marksObtained += qM;
      } else {
        incorrectAnswers++;
        const penalty =
          typeof q.awardedMarks === 'number' && q.awardedMarks < 0
            ? q.awardedMarks
            : -getPenalty(q);
        marksObtained += penalty;
      }
    }
  });

  const percentage = maxMarks > 0 ? Math.round((marksObtained / maxMarks) * 10000) / 100 : 0;

  return {
    totalQuestions,
    attemptedQuestions,
    correctAnswers,
    incorrectAnswers,
    unansweredQuestions,
    maxMarks,
    marksObtained,
    percentage,
  };
}

export const EVAL_STORAGE_KEY = 'PHD_EVALUATION_DATA_V5';

/**
 * Migration check: Clear legacy evaluation storage keys
 */
function clearObsoleteEvaluationStorage() {
  const legacyKeys = [
    'PHD_EVALUATION_DATA_V1',
    'PHD_EVALUATION_DATA_V2',
    'PHD_EVALUATION_DATA_V3',
    'PHD_EVALUATION_DATA_V4',
  ];
  legacyKeys.forEach((key) => localStorage.removeItem(key));
}

clearObsoleteEvaluationStorage();

/**
 * Generates initial evaluation dataset.
 * INITIAL STATE IS STRICTLY ZERO SUBMISSIONS (empty array).
 */
export function generateInitialEvaluationData(): CandidateEvaluationRecord[] {
  // Check localStorage first
  const saved = localStorage.getItem(EVAL_STORAGE_KEY);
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

  // True initial state: 0 submissions
  return [];
}

export function saveEvaluationRecordsToStorage(records: CandidateEvaluationRecord[]) {
  localStorage.setItem(EVAL_STORAGE_KEY, JSON.stringify(records));
}

/**
 * Saves an individual student's live exam submission into evaluation & result processing records.
 */
export function saveStudentSubmissionToEvaluation(
  candidateId: string,
  departmentName: string,
  departmentShortName: string,
  examination: string,
  academicYear: string,
  questions: { id: number; question: string; correctAnswer: string }[],
  answers: Record<number, string>
) {
  const existingEvals: CandidateEvaluationRecord[] = generateInitialEvaluationData();

  // If candidate already exists in records, skip duplicate addition
  if (existingEvals.some((e) => e.candidateAppId === candidateId)) {
    return;
  }

  const matchedDept = DEPARTMENTS.find(
    (d) => d.shortName.toUpperCase() === departmentShortName.toUpperCase() || d.name.toLowerCase() === departmentName.toLowerCase()
  );
  const deptId = matchedDept ? matchedDept.id : 1;

  const qItems: QuestionEvaluationItem[] = questions.map((q: any, idx) => {
    const candidateAnswer = answers[q.id] || 'Unanswered';
    const isCorrect = candidateAnswer === q.correctAnswer;
    const isUnanswered = candidateAnswer === 'Unanswered';
    const qMaxMarks = typeof q.marks === 'number' ? q.marks : (q.section === 'SECTION_B' || idx >= 50 ? 2 : 1);

    return {
      id: idx + 1,
      questionNumber: idx + 1,
      questionText: q.question,
      candidateAnswer,
      correctAnswer: q.correctAnswer,
      maxMarks: qMaxMarks,
      awardedMarks: isCorrect ? qMaxMarks : 0,
      status: isUnanswered ? 'Unanswered' : isCorrect ? 'Correct' : 'Incorrect',
    };
  });

  const nowStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const totalMaxMarks = qItems.reduce((acc, q) => acc + q.maxMarks, 0) || 150;

  const newEvalRecord: CandidateEvaluationRecord = {
    id: candidateId,
    candidateAppId: candidateId,
    departmentId: deptId,
    departmentName: `${departmentName} (${departmentShortName})`,
    departmentShortName,
    examination: examination || 'Ph.D. Entrance Examination',
    submissionStatus: 'Submitted',
    submittedAt: `Today, ${nowStr}`,
    examDuration: '180 Minutes',
    questions: qItems,
    totalQuestions: questions.length,
    attemptedQuestions: Object.keys(answers).length,
    correctAnswers: qItems.filter((q) => q.status === 'Correct').length,
    incorrectAnswers: qItems.filter((q) => q.status === 'Incorrect').length,
    unansweredQuestions: qItems.filter((q) => q.status === 'Unanswered').length,
    maxMarks: totalMaxMarks,
    marksObtained: null, // Pending evaluation
    percentage: null,    // Pending evaluation
    evaluationStatus: 'Pending',
    verificationStatus: 'Unverified',
  };

  const updatedEvals = [newEvalRecord, ...existingEvals];
  saveEvaluationRecordsToStorage(updatedEvals);

  // Also create corresponding Result Processing Record
  const existingResults = localStorage.getItem('PHD_RESULT_PROCESSING_DATA_V4');
  let resultRecords: any[] = [];
  if (existingResults) {
    try {
      resultRecords = JSON.parse(existingResults);
    } catch (e) {
      console.error(e);
    }
  }

  const newResultRecord = {
    id: `RES-${candidateId}`,
    candidateAppId: candidateId,
    departmentId: deptId,
    departmentName: `${departmentName} (${departmentShortName})`,
    departmentShortName,
    examination: examination || 'Ph.D. Entrance Examination',
    academicYear: academicYear || '2026–27',
    evaluationStatus: 'Pending',
    submissionStatus: 'Submitted',
    submittedAt: `Today, ${nowStr}`,
    marksObtained: null,
    maxMarks: totalMaxMarks,
    percentage: null,
    processingStatus: 'Awaiting Verification',
  };

  const updatedResults = [newResultRecord, ...resultRecords];
  localStorage.setItem('PHD_RESULT_PROCESSING_DATA_V4', JSON.stringify(updatedResults));
}

/**
 * Generates 10 Candidate Submissions (`PHDCAND001` to `PHDCAND010`) for demonstration / testing.
 * All records start with Submission Status: Submitted, Evaluation Status: Pending, Marks: null.
 */
export function generateDemoCandidateSubmissions(): CandidateEvaluationRecord[] {
  const validDepartments = DEPARTMENTS.filter((d) => !d.isPlaceholder);
  const records: CandidateEvaluationRecord[] = [];
  const TOTAL_CANDIDATES = 10;
  const nowStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  for (let i = 1; i <= TOTAL_CANDIDATES; i++) {
    const paddedId = String(i).padStart(3, '0');
    const appId = `PHDCAND${paddedId}`;
    const dept = validDepartments[(i - 1) % validDepartments.length];

    const submissionStatus: SubmissionStatus = 'Submitted';
    const evaluationStatus: EvaluationStatus = 'Pending';
    const verificationStatus: 'Unverified' | 'Verified' = 'Unverified';
    const submittedAt = `Today, ${nowStr}`;

    const questions = build30QuestionsForCandidate(i);
    const scoreStats = calculateRecordScore(questions);

    records.push({
      id: appId,
      candidateAppId: appId,
      departmentId: dept.id,
      departmentName: `${dept.name} (${dept.shortName})`,
      departmentShortName: dept.shortName,
      examination: 'Ph.D. Entrance Examination',
      submissionStatus,
      submittedAt,
      examDuration: '180 Minutes',
      questions,
      totalQuestions: scoreStats.totalQuestions,
      attemptedQuestions: scoreStats.attemptedQuestions,
      correctAnswers: scoreStats.correctAnswers,
      incorrectAnswers: scoreStats.incorrectAnswers,
      unansweredQuestions: scoreStats.unansweredQuestions,
      maxMarks: scoreStats.maxMarks,
      marksObtained: null, // Initial state: NOT evaluated yet
      percentage: null,    // Initial state: NOT evaluated yet
      evaluationStatus,
      verificationStatus,
    });
  }

  saveEvaluationRecordsToStorage(records);
  return records;
}

export const INITIAL_EVALUATION_ACTIVITIES: EvaluationActivityLog[] = [];


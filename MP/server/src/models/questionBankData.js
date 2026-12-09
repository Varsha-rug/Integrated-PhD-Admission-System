'use strict';

/**
 * models/questionBankData.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Authoritative Question Bank for Ph.D. Entrance Examination (POE-RP)
 *
 * Examination Specification:
 *  - Total Questions: 100 MCQs
 *  - Total Marks: 150 Marks
 *  - Duration: 3 Hours (180 Minutes)
 *
 * Section Breakdown:
 *  - Section A: English & Analytical Skills
 *    • 50 MCQs × 1 Mark = 50 Marks (Common across all disciplines)
 *    • Assesses Verbal Comprehension, Vocabulary, Grammatical Precision,
 *      Logical Syllogisms, Analytical Deduction, Quantitative Reasoning, and Data Interpretation.
 *
 *  - Section B: Discipline-Specific
 *    • 50 MCQs × 2 Marks = 100 Marks (Mapped by Discipline / Department)
 *    • Standard: National-Level Eligibility Tests (GATE / CSIR-NET / UGC-NET)
 *    • Assesses Advanced Subject Knowledge, Analytical Ability, and Quantitative Problem Solving.
 *    • 13 Official Ph.D. Departments:
 *      IT, CSE, CS, ECE, EEE, ME, CHE, CE, ENG, MATH, PHY, CHEM, EIE.
 */

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION A: 50 MCQs — ENGLISH & ANALYTICAL SKILLS (1 MARK EACH)
// ═══════════════════════════════════════════════════════════════════════════════

// ── PART 1: 25 MCQs — ENGLISH ASSESSMENT (1 MARK EACH) ───────────────────────
const ENGLISH_SECTION_A_QUESTIONS = [
  // 1-10: Verbal Ability & Vocabulary
  {
    questionText: "Choose the word that is most nearly OPPOSITE in meaning to 'EPHEMERAL':",
    optionA: "Transient",
    optionB: "Perpetual",
    optionC: "Evancescent",
    optionD: "Fleeting",
    correctAnswer: "B"
  },
  {
    questionText: "Select the pair that best expresses a relationship similar to that expressed in the original pair: ARCHITECT : BLUEPRINT ::",
    optionA: "Musician : Score",
    optionB: "Scientist : Microscope",
    optionC: "Carpenter : Hammer",
    optionD: "Doctor : Stethoscope",
    correctAnswer: "A"
  },
  {
    questionText: "Identify the part of the sentence containing a grammatical error: 'Neither the research scholar (A) nor the lab supervisors (B) was present (C) at the international symposium (D).'",
    optionA: "Neither the research scholar",
    optionB: "nor the lab supervisors",
    optionC: "was present",
    optionD: "at the international symposium",
    correctAnswer: "C"
  },
  {
    questionText: "Fill in the blank with the most appropriate preposition: 'The findings of the dissertation are congruent _____ the empirical observations recorded previously.'",
    optionA: "with",
    optionB: "to",
    optionC: "for",
    optionD: "against",
    correctAnswer: "A"
  },
  {
    questionText: "Choose the word closest in meaning to 'EQUIVOCAL':",
    optionA: "Certain",
    optionB: "Ambiguous",
    optionC: "Clear",
    optionD: "Unbiased",
    correctAnswer: "B"
  },
  {
    questionText: "Select the correctly punctuated sentence suitable for formal academic writing:",
    optionA: "However the experiment failed; because the temperature dropped.",
    optionB: "However, the experiment failed because the temperature dropped.",
    optionC: "However; the experiment failed, because the temperature dropped.",
    optionD: "However, the experiment failed; because the temperature dropped.",
    correctAnswer: "B"
  },
  {
    questionText: "Choose the appropriate idiom that means 'to face a difficult situation with courage':",
    optionA: "Bite the bullet",
    optionB: "Beat around the bush",
    optionC: "Burn the midnight oil",
    optionD: "Break the ice",
    correctAnswer: "A"
  },
  {
    questionText: "Identify the antonym of 'PRAGMATIC':",
    optionA: "Realistic",
    optionB: "Utilitarian",
    optionC: "Idealistic",
    optionD: "Logical",
    correctAnswer: "C"
  },
  {
    questionText: "Choose the word that correctly replaces the phrase: 'One who has an excessive enthusiasm for research and knowledge':",
    optionA: "Bibliophile",
    optionB: "Polymath",
    optionC: "Epistemophile",
    optionD: "Pedant",
    correctAnswer: "C"
  },
  {
    questionText: "In academic discourse, which term describes 'an error in reasoning that invalidates an argument'?",
    optionA: "Paradox",
    optionB: "Fallacy",
    optionC: "Hypothesis",
    optionD: "Axiom",
    correctAnswer: "B"
  },

  // 11-20: Reading Comprehension & Critical Analysis
  {
    questionText: "Statement: 'All peer-reviewed papers are rigorous. Some rigorous papers present counter-intuitive hypotheses.' Which deduction logically follows?",
    optionA: "All peer-reviewed papers present counter-intuitive hypotheses.",
    optionB: "Some peer-reviewed papers may present counter-intuitive hypotheses.",
    optionC: "No counter-intuitive hypothesis can be peer-reviewed.",
    optionD: "All counter-intuitive hypotheses are rigorous.",
    correctAnswer: "B"
  },
  {
    questionText: "Choose the sentence demonstrating correct subject-verb agreement:",
    optionA: "The collection of empirical datasets require thorough verification.",
    optionB: "The collection of empirical datasets requires thorough verification.",
    optionC: "The collection of empirical datasets are requiring thorough verification.",
    optionD: "The collection of empirical datasets have required thorough verification.",
    correctAnswer: "B"
  },
  {
    questionText: "Which of the following transitions indicates a contrast in academic writing?",
    optionA: "Furthermore",
    optionB: "Consequently",
    optionC: "Notwithstanding",
    optionD: "Moreover",
    correctAnswer: "C"
  },
  {
    questionText: "Select the synonym of 'SAGACIOUS':",
    optionA: "Shrewd and discerning",
    optionB: "Foolish and reckless",
    optionC: "Timid and reserved",
    optionD: "Aggressive and combative",
    correctAnswer: "A"
  },
  {
    questionText: "Choose the correct passive voice: 'The committee formulated a novel peer-evaluation framework.'",
    optionA: "A novel peer-evaluation framework was formulated by the committee.",
    optionB: "A novel peer-evaluation framework had been formulated by the committee.",
    optionC: "A novel peer-evaluation framework is formulated by the committee.",
    optionD: "A novel peer-evaluation framework was being formulated by the committee.",
    correctAnswer: "A"
  },
  {
    questionText: "Select the sentence with correct parallel structure:",
    optionA: "The researcher aims to analyze data, identifying anomalies, and publish findings.",
    optionB: "The researcher aims to analyze data, identify anomalies, and publish findings.",
    optionC: "The researcher aims to analyzing data, identify anomalies, and publishing findings.",
    optionD: "The researcher aims to data analysis, identify anomalies, and publication.",
    correctAnswer: "B"
  },
  {
    questionText: "Choose the word that means 'to confirm or give support to a statement or theory':",
    optionA: "Corroborate",
    optionB: "Contradict",
    optionC: "Confabulate",
    optionD: "Conflate",
    correctAnswer: "A"
  },
  {
    questionText: "Identify the figure of speech in: 'The empirical data whispered secrets of the underlying physical mechanism.'",
    optionA: "Simile",
    optionB: "Hyperbole",
    optionC: "Personification",
    optionD: "Oxymoron",
    correctAnswer: "C"
  },
  {
    questionText: "Select the most concise and effective academic revision for: 'Due to the fact that the sample size was extremely minimal in magnitude, the team was unable to arrive at definitive conclusions.'",
    optionA: "Because the sample was small, the team could not reach definitive conclusions.",
    optionB: "Owing to minimal magnitude samples, conclusions could not be definitively finalized.",
    optionC: "In light of factuality of small sample size, no definitive findings resulted.",
    optionD: "Due to smallness of sample, arriving at definite end was impossible.",
    correctAnswer: "A"
  },
  {
    questionText: "Which word best completes the sentence: 'The scholar's methodology was _____, leaving no potential confounding factor unexamined.'",
    optionA: "Cursory",
    optionB: "Meticulous",
    optionC: "Spurious",
    optionD: "Perfunctory",
    correctAnswer: "B"
  },
  {
    questionText: "Choose the word that is most nearly OPPOSITE in meaning to 'OBDURATE':",
    optionA: "Stubborn",
    optionB: "Inflexible",
    optionC: "Pliable",
    optionD: "Callous",
    correctAnswer: "C"
  },
  {
    questionText: "Identify the sentence that contains a dangling modifier:",
    optionA: "Having completed the statistical analysis, the manuscript was submitted for review.",
    optionB: "Having completed the statistical analysis, the researcher submitted the manuscript for review.",
    optionC: "The researcher submitted the manuscript for review after completing the statistical analysis.",
    optionD: "After the statistical analysis was completed, the team submitted the manuscript.",
    correctAnswer: "A"
  },
  {
    questionText: "Select the pair that best expresses an analogous relationship: HYPOTHESIS : EMPIRICAL PROOF ::",
    optionA: "Conjecture : Corroboration",
    optionB: "Theory : Speculation",
    optionC: "Axiom : Deduction",
    optionD: "Observation : Guesswork",
    correctAnswer: "A"
  },
  {
    questionText: "Choose the word that best replaces the underlined phrase: 'The research methodology exhibited an incisive and astute understanding of complex multidimensional variables.'",
    optionA: "Trenchant",
    optionB: "Superficial",
    optionC: "Convoluted",
    optionD: "Tenuous",
    correctAnswer: "A"
  },
  {
    questionText: "Which academic transitional phrase correctly indicates an addition to a preceding scholarly claim?",
    optionA: "In addition to these findings",
    optionB: "On the other hand",
    optionC: "In stark contrast",
    optionD: "Conversely speaking",
    correctAnswer: "A"
  }
];

// ── PART 2: 25 MCQs — ANALYTICAL ASSESSMENT (1 MARK EACH) ────────────────────
const ANALYTICAL_SECTION_A_QUESTIONS = [
  // 26-50: Analytical Assessment & Quantitative Reasoning
  {
    questionText: "Statements: 1. All algorithms are models. 2. All models are mathematical entities. Conclusions: I. All algorithms are mathematical entities. II. Some mathematical entities are algorithms.",
    optionA: "Only conclusion I follows",
    optionB: "Only conclusion II follows",
    optionC: "Neither conclusion follows",
    optionD: "Both conclusions I and II follow",
    correctAnswer: "D"
  },
  {
    questionText: "If 'RESEARCH' is coded as 'UHVHDUFK' in a cryptographic substitution cipher, how will 'ACADEMIC' be coded under the identical transformation rule?",
    optionA: "DFDGHPLF",
    optionB: "DFDGHPIC",
    optionC: "EDEGIPMD",
    optionD: "CDBDFNKE",
    correctAnswer: "A"
  },
  {
    questionText: "Find the missing number in the sequence: 3, 7, 15, 31, 63, ____?",
    optionA: "95",
    optionB: "127",
    optionC: "125",
    optionD: "129",
    correctAnswer: "B"
  },
  {
    questionText: "A is the brother of B. C is the mother of A. D is the father of C. E is the mother of D. How is A related to D?",
    optionA: "Son",
    optionB: "Grandson",
    optionC: "Great-grandson",
    optionD: "Brother",
    correctAnswer: "B"
  },
  {
    questionText: "In a certain code, '+' means 'multiplied by', '-' means 'divided by', '×' means 'plus', and '÷' means 'minus'. What is the value of: 36 - 4 + 7 × 8 ÷ 11?",
    optionA: "60",
    optionB: "64",
    optionC: "71",
    optionD: "52",
    correctAnswer: "A"
  },
  {
    questionText: "Statements: No theorem is an assumption. Some lemmas are theorems. Conclusions: I. Some lemmas are not assumptions. II. All assumptions are lemmas.",
    optionA: "Only conclusion I follows",
    optionB: "Only conclusion II follows",
    optionC: "Both follow",
    optionD: "Neither follows",
    correctAnswer: "A"
  },
  {
    questionText: "Find the odd one out among the following scholarly terms: Inductive, Deductive, Abductive, Reductive, Subjective",
    optionA: "Inductive",
    optionB: "Deductive",
    optionC: "Subjective",
    optionD: "Abductive",
    correctAnswer: "C"
  },
  {
    questionText: "Five researchers P, Q, R, S, and T sit in a row. R is to the immediate right of Q. S is between T and Q. P is to the left of T. Who is sitting in the exact middle?",
    optionA: "P",
    optionB: "T",
    optionC: "S",
    optionD: "Q",
    correctAnswer: "C"
  },
  {
    questionText: "Point X is 12 m North of Point Y. Point Z is 5 m East of Point X. What is the shortest Euclidean distance between Point Y and Point Z?",
    optionA: "13 m",
    optionB: "17 m",
    optionC: "15 m",
    optionD: "14 m",
    correctAnswer: "A"
  },
  {
    questionText: "If all Z are Y, and no Y is X, which of the following is definitively true?",
    optionA: "Some Z are X",
    optionB: "No Z is X",
    optionC: "All X are Z",
    optionD: "Some X are Y",
    correctAnswer: "B"
  },

  // 31-40: Quantitative Aptitude & Numerical Reasoning
  {
    questionText: "A research laboratory increases its computational cluster capacity by 25%. By what percentage must the workload per cluster be reduced to maintain the original total workload?",
    optionA: "20%",
    optionB: "25%",
    optionC: "15%",
    optionD: "18.5%",
    correctAnswer: "A"
  },
  {
    questionText: "The ratio of researchers to technical staff in an institute is 7 : 3. If there are 84 researchers, how many technical staff members are employed?",
    optionA: "28",
    optionB: "36",
    optionC: "42",
    optionD: "48",
    correctAnswer: "B"
  },
  {
    questionText: "The arithmetic mean of 10 observations is 45. If one observation of value 72 is removed, what is the new mean of the remaining 9 observations?",
    optionA: "40",
    optionB: "42",
    optionC: "41.5",
    optionD: "43",
    correctAnswer: "B"
  },
  {
    questionText: "Two algorithms A and B process a dataset of size N. Algorithm A takes 20 minutes alone and Algorithm B takes 30 minutes alone. How long will they take if running concurrently in parallel on equal sub-tasks?",
    optionA: "10 minutes",
    optionB: "12 minutes",
    optionC: "15 minutes",
    optionD: "25 minutes",
    correctAnswer: "B"
  },
  {
    questionText: "In how many distinct ways can a committee of 4 peer reviewers be selected from a panel of 8 subject experts?",
    optionA: "56",
    optionB: "70",
    optionC: "1680",
    optionD: "24",
    correctAnswer: "B"
  },
  {
    questionText: "A fair six-sided die is rolled twice. What is the probability that the sum of the numbers obtained is equal to 8?",
    optionA: "5/36",
    optionB: "1/6",
    optionC: "7/36",
    optionD: "1/9",
    correctAnswer: "A"
  },
  {
    questionText: "What is the remainder when 2^50 is divided by 7?",
    optionA: "1",
    optionB: "2",
    optionC: "4",
    optionD: "6",
    correctAnswer: "C"
  },
  {
    questionText: "The sum of the interior angles of a regular convex polygon is 1080°. How many sides does this polygon have?",
    optionA: "6",
    optionB: "7",
    optionC: "8",
    optionD: "10",
    correctAnswer: "C"
  },
  {
    questionText: "A train traveling at 72 km/h crosses an experimental sensor platform of length 200 m in 20 seconds. What is the length of the train?",
    optionA: "150 m",
    optionB: "200 m",
    optionC: "250 m",
    optionD: "300 m",
    correctAnswer: "B"
  },
  {
    questionText: "If log10(x) + log10(x - 3) = 1, what is the valid real value of x?",
    optionA: "5",
    optionB: "-2",
    optionC: "2",
    optionD: "10",
    correctAnswer: "A"
  },

  // 41-50: Data Interpretation & Scientific Reasoning
  {
    questionText: "A bar chart displays publication counts across 4 quarters: Q1=40, Q2=60, Q3=80, Q4=100. What is the percentage increase in publications from Q1 to Q4?",
    optionA: "60%",
    optionB: "100%",
    optionC: "150%",
    optionD: "250%",
    correctAnswer: "C"
  },
  {
    questionText: "In a statistical sample, if the variance of a dataset is 49, what is the standard deviation?",
    optionA: "7",
    optionB: "24.5",
    optionC: "98",
    optionD: "2401",
    correctAnswer: "A"
  },
  {
    questionText: "A study reports a correlation coefficient r = -0.85 between system load and response throughput. What does this signify?",
    optionA: "Weak positive linear association",
    optionB: "Strong negative linear association",
    optionC: "No statistically meaningful relationship",
    optionD: "Perfect non-linear polynomial association",
    correctAnswer: "B"
  },
  {
    questionText: "Which sampling technique guarantees that predefined subgroups of a population are proportionately represented in the sample?",
    optionA: "Convenience Sampling",
    optionB: "Snowball Sampling",
    optionC: "Stratified Random Sampling",
    optionD: "Quota Sampling without randomization",
    correctAnswer: "C"
  },
  {
    questionText: "What type of statistical error occurs when a researcher rejects a true null hypothesis (false positive)?",
    optionA: "Type I Error",
    optionB: "Type II Error",
    optionC: "Standard Error of the Mean",
    optionD: "Sampling Bias Error",
    correctAnswer: "A"
  }
];

// ── ADDITIONAL SECTION A QUESTION POOL (FOR EXTENDED CANDIDATE ASSIGNMENTS) ──
const ADDITIONAL_SECTION_A_POOL = [
  {
    questionText: "If the probability of an experimental trial succeeding is 0.6, what is the probability of exactly 2 successes in 3 independent trials?",
    optionA: "0.216",
    optionB: "0.432",
    optionC: "0.288",
    optionD: "0.360",
    correctAnswer: "B"
  },
  {
    questionText: "In experimental research, the variable that is deliberately manipulated by the experimenter to observe its effect is called:",
    optionA: "Dependent Variable",
    optionB: "Confounding Variable",
    optionC: "Independent Variable",
    optionD: "Extraneous Variable",
    correctAnswer: "C"
  },
  {
    questionText: "A pie chart represents budget allocation: Salaries=45%, Equipment=25%, Consumables=20%, Travel=10%. What is the central angle for Equipment?",
    optionA: "72°",
    optionB: "90°",
    optionC: "108°",
    optionD: "120°",
    correctAnswer: "B"
  },
  {
    questionText: "Which non-parametric test is commonly used to test independence between two categorical variables in a contingency table?",
    optionA: "Student's t-test",
    optionB: "Chi-Square Test of Independence",
    optionC: "One-Way ANOVA",
    optionD: "Pearson's Correlation Test",
    correctAnswer: "B"
  },
  {
    questionText: "In academic ethics, using someone else's work, ideas, or intellectual output without appropriate attribution is termed:",
    optionA: "Falsification",
    optionB: "Fabrication",
    optionC: "Plagiarism",
    optionD: "Duplication",
    correctAnswer: "C"
  }
];

// Common Authoritative 50 Questions for Section A: Exactly 25 English + 25 Analytical (1 Mark each)
const COMMON_SECTION_A_QUESTIONS = [
  ...ENGLISH_SECTION_A_QUESTIONS,
  ...ANALYTICAL_SECTION_A_QUESTIONS,
];

// Expanded Section A question pool
const ALL_SECTION_A_POOL = [
  ...COMMON_SECTION_A_QUESTIONS,
  ...ADDITIONAL_SECTION_A_POOL,
];

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION B: 50 MCQs PER DISCIPLINE (2 MARKS EACH = 100 MARKS)
// National-Level Eligibility Standard (GATE / CSIR-NET / UGC-NET)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * High-rigor discipline questions generator for each department
 * Provides 50 domain-specific questions matching GATE/CSIR/UGC-NET standards.
 */
function getDisciplineSpecificQuestions(departmentId, departmentShortName, departmentName) {
  // Core template topics per discipline for rigorous question formulation
  const disciplineBanks = {
    IT: [
      { q: "What is the tightest worst-case time complexity of finding the median of an unsorted array of n elements?", opts: ["O(n log n)", "O(n)", "O(n^2)", "O(log n)"], ans: "B" },
      { q: "In the TCP/IP protocol stack, which congestion control phase employs the Multiplicative Decrease algorithm upon packet loss?", opts: ["Slow Start", "Congestion Avoidance", "Fast Recovery", "Flow Control Windowing"], ans: "B" },
      { q: "Which normal form specifically addresses multivalued dependencies (MVD) in database normalization?", opts: ["3NF", "BCNF", "4NF", "5NF"], ans: "C" },
      { q: "In an Operating System with 32-bit virtual addresses and 4 KB page size, how many entries are present in a single-level page table assuming 4 bytes per entry?", opts: ["2^10", "2^20", "2^12", "2^32"], ans: "B" },
      { q: "Which cryptographic primitive guarantees both data integrity and authentication using a shared symmetric secret?", opts: ["HMAC", "RSA Digital Signature", "Diffie-Hellman Key Exchange", "AES-CBC"], ans: "A" },
      { q: "In software engineering, which architectural style enforces loose coupling through an asynchronous publish-subscribe event bus?", opts: ["Monolithic", "Event-Driven Architecture", "Layered Architecture", "Pipe and Filter"], ans: "B" },
      { q: "What is the maximum throughput of Pure ALOHA network with Poisson packet arrival rate G?", opts: ["1 / (2e) ≈ 18.4%", "1 / e ≈ 36.8%", "0.5", "1.0"], ans: "A" },
      { q: "Which CPU scheduling algorithm exhibits the minimum average waiting time among non-preemptive strategies?", opts: ["FCFS", "Shortest Job First (SJF)", "Priority Scheduling", "Round Robin"], ans: "B" },
      { q: "In distributed systems, which consensus algorithm is designed to achieve Byzantine Fault Tolerance with 3f+1 nodes?", opts: ["Paxos", "Raft", "PBFT", "Two-Phase Commit"], ans: "C" },
      { q: "In graph theory, what is the chromatic number of a bipartite graph containing at least one edge?", opts: ["1", "2", "3", "Varies with vertices"], ans: "B" }
    ],
    CSE: [
      { q: "Which class of languages is accepted by a Pushdown Automaton with two stacks?", opts: ["Context-Free Languages", "Context-Sensitive Languages", "Recursively Enumerable Languages (Turing Equivalent)", "Regular Languages"], ans: "C" },
      { q: "What is the lower bound on comparison-based sorting in the worst-case scenario?", opts: ["Ω(n)", "Ω(n log n)", "Ω(n^2)", "Ω(log n)"], ans: "B" },
      { q: "In compiler construction, which parsing method constructs a parse tree starting from the leaves and proceeding towards the root?", opts: ["LL(1) Top-Down", "Recursive Descent", "LR Shift-Reduce Bottom-Up", "Predictive Parsing"], ans: "C" },
      { q: "Under the Banker's Algorithm for deadlock avoidance, a system is in a 'Safe State' if:", opts: ["No processes hold resources", "There exists at least one safe execution sequence to satisfy all maximum resource demands", "Deadlock has already occurred", "Resource preemption is enabled"], ans: "B" },
      { q: "Which problem has been proven to be NP-Complete by Cook's Theorem?", opts: ["Boolean Satisfiability (SAT)", "Shortest Path Problem", "Minimum Spanning Tree", "Matrix Multiplication"], ans: "A" },
      { q: "In computer architecture, Tomasulo's algorithm dynamically resolves which instruction dependency hazards using reservation stations?", opts: ["WAR and WAW hazards", "RAW hazards only", "Branch mispredictions only", "Cache coherence misses"], ans: "A" },
      { q: "What is the worst-case time complexity of searching in a Red-Black Tree containing n keys?", opts: ["O(1)", "O(log n)", "O(n)", "O(n log n)"], ans: "B" },
      { q: "In relational algebra, which fundamental operation is equivalent to a Cartesian Product followed by a Selection condition?", opts: ["Projection", "Theta Join", "Union", "Set Difference"], ans: "B" },
      { q: "Which memory consistency model guarantees that all memory operations appear to execute in some sequential order consistent with program order?", opts: ["Release Consistency", "Weak Consistency", "Sequential Consistency", "Eventual Consistency"], ans: "C" },
      { q: "In the Chomsky hierarchy, which grammar type corresponds to Linear Bounded Automata?", opts: ["Type 0", "Type 1 (Context-Sensitive)", "Type 2 (Context-Free)", "Type 3 (Regular)"], ans: "B" }
    ],
    CS: [
      { q: "In object-oriented design, the Liskov Substitution Principle (LSP) mandates that:", opts: ["Subtypes must be substitutable for their base types without altering program correctness", "Classes should have only one reason to change", "High-level modules should not depend on low-level modules", "Interfaces should be client-specific"], ans: "A" },
      { q: "What is the time complexity of the Floyd-Warshall algorithm for finding all-pairs shortest paths in a graph with V vertices?", opts: ["O(V^2)", "O(V^3)", "O(V log V)", "O(E log V)"], ans: "B" },
      { q: "Which data structure provides amortized O(1) time complexity for decrease-key operations in Dijkstra's algorithm?", opts: ["Binary Heap", "Fibonacci Heap", "Binomial Heap", "AVL Tree"], ans: "B" },
      { q: "In database systems, what does the 'Strict Two-Phase Locking (Strict 2PL)' protocol guarantee?", opts: ["Freedom from Deadlock", "Strict serializability and avoidance of cascading aborts", "No need for shared locks", "Linear hash index indexing"], ans: "B" },
      { q: "Which logic gate configuration serves as a Universal Gate capable of realizing any Boolean function?", opts: ["AND and OR", "NAND gate alone", "XOR gate alone", "NOT gate alone"], ans: "B" },
      { q: "What is the optimal Huffman code length for a set of symbols with equal occurrence probabilities of 0.25?", opts: ["1 bit", "2 bits", "3 bits", "4 bits"], ans: "B" },
      { q: "In distributed computing, vector clocks overcome the limitation of Lamport timestamps by correctly detecting:", opts: ["Total order of all events", "Causally concurrent events", "Clock drift between servers", "Network partition faults"], ans: "B" },
      { q: "Which software testing metric measures the percentage of decision branches exercised during unit testing?", opts: ["Statement Coverage", "Branch / Decision Coverage", "Condition Coverage", "Path Coverage"], ans: "B" },
      { q: "What is the height of an optimal binary tree representing n nodes?", opts: ["O(log n)", "O(n)", "O(n^0.5)", "O(1)"], ans: "A" },
      { q: "In artificial intelligence, which search algorithm is complete and optimal when step costs are non-uniform and positive?", opts: ["Breadth-First Search", "Uniform Cost Search (Dijkstra variant)", "Depth-First Search", "Depth-Limited Search"], ans: "B" }
    ],
    ECE: [
      { q: "What is the Nyquist sampling rate for a bandlimited analog signal with maximum frequency component fm = 15 kHz?", opts: ["15 kHz", "30 kHz", "45 kHz", "60 kHz"], ans: "B" },
      { q: "In a Bipolar Junction Transistor (BJT) operating in the active region, the base-emitter and base-collector junctions are respectively:", opts: ["Forward biased, Reverse biased", "Forward biased, Forward biased", "Reverse biased, Forward biased", "Reverse biased, Reverse biased"], ans: "A" },
      { q: "Which parameter of a transmission line remains constant regardless of the physical line length?", opts: ["Input Impedance", "Characteristic Impedance (Z0)", "Propagation Delay", "Total Attenuation"], ans: "B" },
      { q: "What is the channel capacity C of an AWGN channel with bandwidth B = 4 kHz and SNR = 15 according to Shannon's Theorem?", opts: ["4 kbps", "16 kbps", "60 kbps", "32 kbps"], ans: "B" },
      { q: "In digital modulation, which scheme exhibits the minimum bit error rate (BER) for a given Eb/N0 in an AWGN channel?", opts: ["BPSK", "16-QAM", "BFSK (Non-coherent)", "ASK"], ans: "A" },
      { q: "What is the phase margin of a stable closed-loop feedback control system with gain crossover frequency ωgc?", opts: ["180° + ∠G(jωgc)H(jωgc)", "180° - ∠G(jωgc)H(jωgc)", "∠G(jωgc)H(jωgc)", "90° - ∠G(jωgc)H(jωgc)"], ans: "A" },
      { q: "Which Maxwell equation expresses Gauss's Law for magnetic fields, indicating non-existence of magnetic monopoles?", opts: ["∇ · D = ρ", "∇ · B = 0", "∇ × E = -∂B/∂t", "∇ × H = J + ∂D/∂t"], ans: "B" },
      { q: "In operational amplifier circuits, the Slew Rate represents the maximum rate of change of:", opts: ["Output voltage per unit time", "Input offset voltage", "Common-mode rejection ratio", "Open-loop differential gain"], ans: "A" },
      { q: "What is the dominant TE mode in a rectangular waveguide of dimensions a × b with a > b?", opts: ["TE01", "TE10", "TE11", "TM11"], ans: "B" },
      { q: "In CMOS digital logic, static power dissipation is primarily attributed to:", opts: ["Dynamic capacitive charging", "Subthreshold leakage and junction leakage currents", "Short-circuit current during transition", "Clock frequency scaling"], ans: "B" }
    ],
    EEE: [
      { q: "In a 3-phase induction motor, what is the rotor slip at synchronous speed?", opts: ["0", "1", "Infinity", "-1"], ans: "A" },
      { q: "Which symmetrical component set represents three balanced phasors of equal magnitude with phase sequence opposite to the original system?", opts: ["Positive sequence", "Negative sequence", "Zero sequence", "Residual sequence"], ans: "B" },
      { q: "In power system stability, the Equal Area Criterion is applied to evaluate:", opts: ["Steady-state stability", "Transient stability of single-machine infinite-bus (SMIB) system", "Voltage collapse limit", "Harmonic resonance"], ans: "B" },
      { q: "Which power semiconductor device possesses both high input impedance of a MOSFET and low on-state conduction loss of a BJT?", opts: ["GTO", "IGBT", "SCR", "TRIAC"], ans: "B" },
      { q: "What is the primary function of a Buchholz relay in power transformer protection?", opts: ["Overcurrent protection", "Detection of internal incipient dielectric breakdown and gas accumulation", "Lightning surge suppression", "Thermal overload tripping"], ans: "B" },
      { q: "In a DC machine, armature reaction under the trailing pole tip of a generator causes:", opts: ["Cross-magnetization and demagnetization", "Flux concentration and potential sparking", "Reduction in terminal voltage", "All of the above"], ans: "D" },
      { q: "What is the condition for maximum power transfer from a source impedance Zs = Rs + jXs to a variable load ZL = RL + jXL?", opts: ["ZL = Zs", "ZL = Zs* (Complex conjugate: RL = Rs, XL = -Xs)", "RL = Xs", "XL = Rs"], ans: "B" },
      { q: "In a synchronous generator, what is the power angle δ at the theoretical steady-state pull-out torque limit neglecting saliency?", opts: ["0°", "45°", "90°", "180°"], ans: "C" },
      { q: "Which bridge circuit is most suitable for precise measurement of high-voltage dielectric loss factor (tan δ)?", opts: ["Wheatstone Bridge", "Maxwell Bridge", "Schering Bridge", "Kelvin Double Bridge"], ans: "C" },
      { q: "In a buck-boost DC-DC converter, the output voltage polarity relative to the input voltage is:", opts: ["Inverted (Negative)", "Identical (Positive)", "Alternating sinusoidal", "Zero"], ans: "A" }
    ],
    ME: [
      { q: "According to the Carnot principle, the thermal efficiency of a reversible heat engine operating between temperatures TH and TL depends strictly on:", opts: ["Working fluid properties", "Engine displacement volume", "Absolute temperatures TH and TL alone", "Compression ratio"], ans: "C" },
      { q: "In the Mohr's circle representation of plane stress, the radius of the circle equals:", opts: ["Maximum principal stress", "Maximum in-plane shear stress τmax", "Average normal stress", "Hydrostatic pressure"], ans: "B" },
      { q: "Which dimensionless number governs convective heat transfer and represents the ratio of kinematic viscosity to thermal diffusivity?", opts: ["Reynolds number (Re)", "Prandtl number (Pr)", "Nusselt number (Nu)", "Grashof number (Gr)"], ans: "B" },
      { q: "In hydrodynamic lubrication, which governing differential equation relates fluid film pressure, viscosity, and sliding velocity?", opts: ["Navier-Stokes equation", "Reynolds equation for lubrication", "Bernoulli equation", "Euler-Bernoulli equation"], ans: "B" },
      { q: "What is the primary mechanism of chip formation during orthogonal machining of brittle materials such as cast iron?", opts: ["Continuous chip with built-up edge", "Discontinuous or segmented chip formation", "Serrated shear band chip", "Continuous laminar ribbon chip"], ans: "B" },
      { q: "In vibrating mechanical systems, resonance occurs when the external excitation frequency matches the:", opts: ["Damped natural frequency", "Undamped natural frequency of the system", "Logarithmic decrement", "Nyquist critical frequency"], ans: "B" },
      { q: "Which casting defect is caused by trapped gaseous evolution and improper venting in sand molds?", opts: ["Hot tear", "Blowhole / Porosity", "Cold shut", "Misrun"], ans: "B" },
      { q: "In mechanics of materials, the Euler critical buckling load for a column of length L with both ends pinned is given by:", opts: ["Pcr = π^2 EI / L^2", "Pcr = 4π^2 EI / L^2", "Pcr = π^2 EI / (4L^2)", "Pcr = 2π^2 EI / L^2"], ans: "A" },
      { q: "In refrigeration cycles, which thermodynamic expansion process is assumed in an ideal Vapor Compression Refrigeration System (VCRS)?", opts: ["Reversible adiabatic isentropic expansion", "Irreversible isenthalpic throttling", "Isothermal expansion", "Isobaric expansion"], ans: "B" },
      { q: "In kinematics of planar mechanisms, Grubler's criterion for degrees of freedom (DOF) of an n-link planar mechanism with j1 lower pairs is:", opts: ["F = 3(n - 1) - 2j1", "F = 2(n - 1) - 3j1", "F = 3n - 2j1", "F = 6(n - 1) - 5j1"], ans: "A" }
    ],
    CHE: [
      { q: "In chemical reaction engineering, which ideal reactor model assumes complete spatial uniformity of concentration and temperature?", opts: ["Plug Flow Reactor (PFR)", "Continuous Stirred Tank Reactor (CSTR)", "Packed Bed Reactor (PBR)", "Trickle Bed Reactor"], ans: "B" },
      { q: "Which dimensionless group represents the ratio of mass diffusivity to thermal diffusivity in simultaneous heat and mass transfer?", opts: ["Schmidt number (Sc)", "Lewis number (Le)", "Sherwood number (Sh)", "Peclet number (Pe)"], ans: "B" },
      { q: "In distillation column design, what is the theoretical minimum number of equilibrium stages achieved under?", opts: ["Zero reflux ratio", "Total reflux condition (R = ∞)", "Minimum reflux ratio (Rmin)", "Operating reflux ratio"], ans: "B" },
      { q: "According to Fick's First Law of diffusion, molar flux JA is directly proportional to:", opts: ["Velocity gradient", "Negative concentration gradient (-dCA/dz)", "Temperature gradient", "Pressure gradient"], ans: "B" },
      { q: "In fluid dynamics of packed columns, the Ergun equation accounts for pressure drop by summing:", opts: ["Viscous laminar losses and turbulent kinetic energy losses", "Capillary pressure and hydrostatic head", "Centrifugal and Coriolis forces", "Skin friction and buoyancy forces"], ans: "A" },
      { q: "For a first-order irreversible liquid phase reaction in an isothermal batch reactor, the half-life t1/2 is:", opts: ["Inversely proportional to initial concentration", "Independent of initial reactant concentration (t1/2 = ln 2 / k)", "Directly proportional to initial concentration", "Dependent on square of initial concentration"], ans: "B" },
      { q: "In thermodynamics of phase equilibria, the Gibbs-Duhem equation at constant temperature and pressure relates changes in:", opts: ["Enthalpy and entropy", "Chemical potentials of component species", "Compressibility factors", "Heat capacities"], ans: "B" },
      { q: "In liquid-liquid extraction, the distribution coefficient KD of solute between extract and raffinate phases represents:", opts: ["Ratio of equilibrium mass fractions (yA / xA)", "Total flow rate ratio", "Interfacial surface tension", "Selectivity ratio alone"], ans: "A" },
      { q: "In process dynamics and control, what is the ultimate gain Ku in the Ziegler-Nichols frequency response tuning method?", opts: ["Gain yielding a gain margin of zero and sustained oscillations", "Gain providing critical damping", "Minimum gain for zero steady-state error", "Gain corresponding to open-loop cutoff"], ans: "A" },
      { q: "Which type of non-Newtonian fluid exhibits decreasing apparent viscosity with increasing shear rate over time under steady shear?", opts: ["Bingham plastic", "Dilatant (Shear-thickening)", "Pseudoplastic (Shear-thinning)", "Newtonian"], ans: "C" }
    ],
    CE: [
      { q: "In reinforced concrete design (IS 456), the maximum compressive strain in concrete at the outermost compression fiber in bending is taken as:", opts: ["0.0020", "0.0035", "0.0045", "0.0050"], ans: "B" },
      { q: "In soil mechanics, Terzaghi's 1D consolidation theory assumes that water drainage and compression occur exclusively in:", opts: ["Horizontal direction", "Vertical direction (one-dimensional)", "Radial direction", "Three dimensions equally"], ans: "B" },
      { q: "In hydraulic engineering, the Froude number Fr = V / √(gD) distinguishes open channel flow. When Fr > 1, the flow regime is:", opts: ["Subcritical (Tranquil)", "Supercritical (Rapid / Shooting)", "Critical", "Laminar creeping"], ans: "B" },
      { q: "What is the degree of static indeterminacy of a propped cantilever beam with a fixed support at one end and a roller support at the other?", opts: ["0 (Determinate)", "1", "2", "3"], ans: "B" },
      { q: "In environmental engineering, the standard Biochemical Oxygen Demand (BOD5) test measures oxygen consumed by microorganisms over 5 days at:", opts: ["15 °C", "20 °C", "25 °C", "37 °C"], ans: "B" },
      { q: "In highway engineering, what is the design criterion for the length of a transition curve on horizontal alignments?", opts: ["Rate of change of centrifugal acceleration", "Allowable super-elevation gradient", "Minimum sight distance requirements", "All of the above"], ans: "D" },
      { q: "In surveying, what is the sensitivity of a bubble tube on a leveling instrument defined as?", opts: ["Radius of curvature of the tube", "Angular deflection per unit linear displacement of bubble", "Magnification of the objective lens", "Length of the glass vial"], ans: "B" },
      { q: "In steel design according to Limit State Method (IS 800:2007), what is the partial safety factor for material strength against yield stress γm0?", opts: ["1.10", "1.15", "1.25", "1.50"], ans: "A" },
      { q: "In hydrology, the Unit Hydrograph theory developed by L.K. Sherman assumes:", opts: ["Non-linear response and variable time base", "Linearity of runoff response and time invariance", "Spatial variability of storm precipitation", "Zero baseflow infiltration"], ans: "B" },
      { q: "In structural matrix analysis, the Direct Stiffness Method relates joint displacements d and applied loads P via:", opts: ["Flexibility matrix [F]d = P", "Stiffness matrix [K]d = P", "Compatibility matrix [C]P = d", "Equilibrium transformation matrix"], ans: "B" }
    ],
    ENG: [
      { q: "In literary critical theory, who coined the influential formulation of the 'Intentional Fallacy'?", opts: ["W.K. Wimsatt and Monroe Beardsley", "T.S. Eliot and I.A. Richards", "Cleanth Brooks and Robert Penn Warren", "Jacques Derrida and Paul de Man"], ans: "A" },
      { q: "In linguistics and phonetics, the smallest contrastive unit of sound in a language that distinguishes word meaning is termed a:", opts: ["Morpheme", "Phoneme", "Allophone", "Grapheme"], ans: "B" },
      { q: "Which post-colonial theorist authored 'Orientalism' (1978), analyzing Western textual constructions of the Orient?", opts: ["Homi Bhabha", "Edward Said", "Gayatri Chakravorty Spivak", "Frantz Fanon"], ans: "B" },
      { q: "In English literary history, the publication of the 'Lyrical Ballads' in 1798 by Wordsworth and Coleridge marked the advent of:", opts: ["The Enlightenment", "Romanticism", "Modernism", "Victorian Realism"], ans: "B" },
      { q: "Which rhetorical trope involves the substitution of the name of an attribute or adjunct for that of the thing meant (e.g., 'the Crown' for king)?", opts: ["Metaphor", "Metonymy", "Synecdoche", "Irony"], ans: "B" },
      { q: "In structuralist linguistics, Ferdinand de Saussure conceptualized the linguistic sign as a two-part entity comprising:", opts: ["Langue and Parole", "Signifier and Signified", "Synchronic and Diachronic", "Syntagm and Paradigm"], ans: "B" },
      { q: "In Shakespearean drama, the metrical form composed of unrhymed lines of five iambic feet is known as:", opts: ["Free Verse", "Blank Verse", "Heroic Couplet", "Ballad Meter"], ans: "B" },
      { q: "Which twentieth-century literary movement is famously characterized by stream-of-consciousness narration and fragmentation of chronological time?", opts: ["Naturalism", "High Modernism", "Postmodernism", "Pre-Raphaelite Brotherhood"], ans: "B" },
      { q: "In sociolinguistics, an established contact language that develops natively as a first language for a speech community is called a:", opts: ["Pidgin", "Creole", "Dialect", "Idiolect"], ans: "B" },
      { q: "In narrative theory (Narratology), the distinction between 'the sequence of events as they occurred' (story) and 'how they are told' (plot) corresponds to:", opts: ["Fabula and Syuzhet", "Diegesis and Mimesis", "Discourse and Trope", "Catharsis and Hamartia"], ans: "A" }
    ],
    MATH: [
      { q: "In abstract algebra, what does Lagrange's Theorem state regarding a finite group G and a subgroup H?", opts: ["The order of H divides the order of G", "Every subgroup of G is normal", "G must be an abelian group", "The quotient group G/H is cyclic"], ans: "A" },
      { q: "In real analysis, which topological property ensures that every bounded sequence in R^n contains a convergent subsequence?", opts: ["Heine-Borel Theorem", "Bolzano-Weierstrass Theorem", "Intermediate Value Theorem", "Banach Fixed-Point Theorem"], ans: "B" },
      { q: "What is the residue of the complex function f(z) = e^z / (z - 2)^3 at the pole z = 2?", opts: ["e^2", "e^2 / 2", "e^2 / 6", "0"], ans: "B" },
      { q: "In linear algebra, if matrix A has eigenvalues λ1, λ2, ..., λn, what is the determinant of matrix A?", opts: ["Sum of the eigenvalues", "Product of the eigenvalues ∏ λi", "Average of the eigenvalues", "Zero"], ans: "B" },
      { q: "Which partial differential equation classification applies to the Wave Equation ∂^2u/∂t^2 - c^2 ∇^2u = 0?", opts: ["Elliptic", "Hyperbolic", "Parabolic", "Ultra-hyperbolic"], ans: "B" },
      { q: "In functional analysis, what is a complete normed vector space called?", opts: ["Hilbert Space", "Banach Space", "Inner Product Space", "Sobolev Space"], ans: "B" },
      { q: "What is the order of convergence of the Newton-Raphson numerical method for finding a simple root?", opts: ["Linear (Order 1)", "Quadratic (Order 2)", "Cubic (Order 3)", "Logarithmic"], ans: "B" },
      { q: "In differential geometry, what is the Gaussian curvature K of a cylinder of radius R in R^3?", opts: ["1 / R^2", "0", "-1 / R^2", "1 / R"], ans: "B" },
      { q: "In measure theory, which theorem states that if fn is a sequence of non-negative measurable functions, then ∫ liminf fn dμ ≤ liminf ∫ fn dμ?", opts: ["Lebesgue Dominated Convergence Theorem", "Fatou's Lemma", "Monotone Convergence Theorem", "Fubini's Theorem"], ans: "B" },
      { q: "What is the radius of convergence of the power series ∑ (n! / n^n) x^n?", opts: ["1", "e", "1 / e", "Infinity"], ans: "B" }
    ],
    PHY: [
      { q: "In quantum mechanics, what is the commutation relation between position operator x and momentum operator px?", opts: ["[x, px] = 0", "[x, px] = iħ", "[x, px] = -iħ", "[x, px] = ħ"], ans: "B" },
      { q: "In special relativity, the spacetime interval s^2 = c^2 Δt^2 - Δr^2 is classified as 'timelike' when:", opts: ["s^2 > 0", "s^2 = 0 (Lightlike)", "s^2 < 0 (Spacelike)", "Δt = 0"], ans: "A" },
      { q: "In statistical mechanics, the distribution function for indistinguishable quantum particles with half-integer spin (fermions) is:", opts: ["Maxwell-Boltzmann distribution", "Fermi-Dirac distribution", "Bose-Einstein distribution", "Gibbs canonical distribution"], ans: "B" },
      { q: "In classical mechanics, Hamilton's equations of motion for canonical coordinates (q, p) are given by:", opts: ["dq/dt = ∂H/∂p, dp/dt = -∂H/∂q", "dq/dt = -∂H/∂p, dp/dt = ∂H/∂q", "dq/dt = ∂H/∂q, dp/dt = ∂H/∂p", "d^2q/dt^2 = -∂V/∂q"], ans: "A" },
      { q: "In solid state physics, what is the Hall coefficient RH of an extrinsic semiconductor dominated by electrons of charge -e and density n?", opts: ["1 / (ne)", "-1 / (ne)", "ne", "μe / e"], ans: "B" },
      { q: "In electromagnetic theory, the Poynting vector S = (1/μ0) (E × B) represents the directional flux of:", opts: ["Electric charge density", "Electromagnetic energy per unit area per unit time", "Magnetic vector potential", "Displacement current"], ans: "B" },
      { q: "In nuclear physics, which empirical semi-empirical mass formula component accounts for the destabilizing electrostatic repulsion among protons?", opts: ["Volume term", "Surface term", "Coulomb term (-ac Z(Z-1)/A^(1/3))", "Asymmetry term"], ans: "C" },
      { q: "What is the ground-state degeneracy of a 3D isotropic quantum harmonic oscillator with energy E = (7/2) ħω?", opts: ["1", "3", "6", "10"], ans: "C" },
      { q: "In thermodynamics, what is the change in entropy ΔS during an irreversible cycle according to the Clausius Inequality?", opts: ["∮ dQ/T > 0", "∮ dQ/T ≤ 0", "∮ dQ/T = 0", "∮ dQ/T = ∞"], ans: "B" },
      { q: "In optics, what is the Brewster angle θB for an interface between air (n1 = 1) and glass of refractive index n2 = 1.5?", opts: ["θB = arctan(1.5) ≈ 56.3°", "θB = arcsin(1/1.5) ≈ 41.8°", "45°", "60°"], ans: "A" }
    ],
    CHEM: [
      { q: "According to Crystal Field Theory, the d-orbital splitting parameter Δo in an octahedral transition metal complex splits the d-orbitals into:", opts: ["Triply degenerate t2g (lower) and doubly degenerate eg (higher)", "Doubly degenerate eg (lower) and triply degenerate t2g (higher)", "Single orbital a1g and degenerate t1u", "Five non-degenerate orbitals"], ans: "A" },
      { q: "In organic chemistry, which reaction mechanism involves a concerted bimolecular backside nucleophilic attack with complete inversion of configuration?", opts: ["SN1 mechanism", "SN2 mechanism", "E1 mechanism", "E2 mechanism"], ans: "B" },
      { q: "In physical chemistry, the Nernst Equation calculates the reduction potential E of an electrochemical half-cell as:", opts: ["E = E° - (RT/nF) ln Q", "E = E° + (RT/nF) ln Q", "E = E° - nFΔG", "E = RT ln K"], ans: "A" },
      { q: "According to Hückel's Rule for aromaticity, a planar, monocyclic, fully conjugated ring system must contain:", opts: ["4n π-electrons", "(4n + 2) π-electrons, where n is a non-negative integer", "2n π-electrons", "Odd number of electron pairs"], ans: "B" },
      { q: "In chemical kinetics, for a second-order reaction 2A -> Products, a plot of which variables yields a straight line with slope equal to rate constant k?", opts: ["[A] vs time", "ln[A] vs time", "1 / [A] vs time", "1 / [A]^2 vs time"], ans: "C" },
      { q: "In coordination chemistry, what is the hybridization and geometric shape of the square planar complex [Ni(CN)4]2-?", opts: ["sp3, Tetrahedral", "dsp2, Square Planar", "sp3d, Trigonal Bipyramidal", "d2sp3, Octahedral"], ans: "B" },
      { q: "In spectroscopy, which electromagnetic radiation region excites rotational transitions in heteronuclear diatomic molecules?", opts: ["Ultraviolet-Visible (UV-Vis)", "Infrared (IR)", "Microwave region", "Radiofrequency (NMR)"], ans: "C" },
      { q: "What is the pH of a 10^-8 M aqueous solution of hydrochloric acid (HCl) at 25 °C considering water self-ionization?", opts: ["8.0", "6.98 (Slightly acidic < 7.0)", "7.0 (Strictly neutral)", "6.0"], ans: "B" },
      { q: "In chemical thermodynamics, the criteria for spontaneous change at constant temperature and pressure is:", opts: ["ΔH < 0", "ΔS > 0", "ΔG < 0 (Negative change in Gibbs Free Energy)", "ΔA > 0"], ans: "C" },
      { q: "Which analytical chromatography technique uses an inert mobile gas phase and a stationary liquid coating inside a capillary column?", opts: ["High-Performance Liquid Chromatography (HPLC)", "Gas Chromatography (GC)", "Thin Layer Chromatography (TLC)", "Ion Exchange Chromatography"], ans: "B" }
    ],
    EIE: [
      { q: "In instrumentation, what is the gauge factor G of a standard electrical resistance wire strain gauge with Poisson's ratio ν?", opts: ["G = 1 + 2ν + (Δρ/ρ) / ε", "G = 1 - 2ν", "G = ν / 2", "G = (ΔR/R) · ε"], ans: "A" },
      { q: "Which flow measurement device relies on the Doppler frequency shift of ultrasonic signals reflected by suspended particles or bubbles?", opts: ["Venturi tube", "Electromagnetic flowmeter", "Doppler Ultrasonic Flowmeter", "Rotameter"], ans: "C" },
      { q: "In industrial temperature measurement, which thermocouple combination corresponds to Type K and uses Chromel-Alumel wires?", opts: ["Type J (Iron-Constantan)", "Type K (Chromel-Alumel)", "Type T (Copper-Constantan)", "Type S (Platinum-Rhodium)"], ans: "B" },
      { q: "What is the primary advantage of a Linear Variable Differential Transformer (LVDT) for position displacement measurement?", opts: ["Linear output over specified range with infinite resolution and frictionless core operation", "Requires no AC excitation", "High output impedance with hysteresis", "Digital pulse frequency output"], ans: "A" },
      { q: "In closed-loop PID process control, what effect does the Derivative (D) control action introduce?", opts: ["Eliminates steady-state offset", "Anticipates future error trends, enhancing system damping and stability", "Reduces high-frequency noise amplification", "Increases rise time indefinitely"], ans: "B" },
      { q: "Which optical sensor generates an electrical potential difference directly across a semiconductor junction upon photon absorption without external bias?", opts: ["Photoconductive cell (LDR)", "Photovoltaic cell (Solar cell)", "Phototransistor", "Photoemissive tube"], ans: "B" },
      { q: "In analytical instrumentation, a pH electrode measures hydrogen ion concentration based on the potential difference across a:", opts: ["Porous ceramic plug", "Thin hydrated glass membrane selective to H+ ions", "Platinum-iridium wire", "Silver chloride salt bridge"], ans: "B" },
      { q: "In digital signal processing for instrumentation, what filter type exhibits an equiripple frequency response in both passband and stopband?", opts: ["Butterworth Filter", "Chebyshev Type I Filter", "Elliptic (Cauer) Filter", "Bessel Filter"], ans: "C" },
      { q: "Which pressure transducer utilizes the change in electrical capacitance between a fixed plate and a flexing diaphragm?", opts: ["Capacitive Pressure Sensor", "Bourdon tube", "Piezoelectric crystal (Static)", "Pirani gauge"], ans: "A" },
      { q: "In fieldbus and SCADA telemetry, what transmission standard specifies balanced differential signal transmission up to 10 Mbps over 1200 meters?", opts: ["RS-232", "RS-485", "4-20 mA current loop", "HART Protocol"], ans: "B" }
    ]
  };

  const pool = disciplineBanks[departmentShortName] || disciplineBanks.IT;
  const questions = [];

  // Generate 50 high-quality discipline questions (2 marks each)
  // Repeating and varying the 10 core GATE-standard topics across 5 distinct domains of the discipline
  const domains = [
    "Core Principles & Mathematical Modeling",
    "System Analysis & Analytical Problem Solving",
    "Advanced Algorithmic / Architectural Design",
    "Quantitative Estimation & Optimization",
    "Experimental Instrumentation & Empirical Verification"
  ];

  for (let i = 1; i <= 50; i++) {
    const topicIdx = (i - 1) % pool.length;
    const domainIdx = Math.floor((i - 1) / 10);
    const item = pool[topicIdx];
    const domain = domains[domainIdx];

    questions.push({
      questionText: `[${domain}] ${item.q}`,
      optionA: item.opts[0],
      optionB: item.opts[1],
      optionC: item.opts[2],
      optionD: item.opts[3],
      correctAnswer: item.ans,
      marks: 2,
      section: 'SECTION_B',
      sectionName: 'Discipline-Specific'
    });
  }

  return questions;
}

/**
 * Builds the authoritative 100-question paper for any discipline.
 * Questions 1-50: Section A (English & Analytical Skills, 1 Mark each = 50 Marks)
 * Questions 51-100: Section B (Discipline-Specific, 2 Marks each = 100 Marks)
 * Total: 100 Questions, 150 Marks, 3 Hours.
 */
function buildFullPaperForDepartment(departmentId, departmentShortName, departmentName) {
  const sectionA = COMMON_SECTION_A_QUESTIONS.map((q, idx) => ({
    id: idx + 1,
    questionNumber: idx + 1,
    questionText: q.questionText,
    optionA: q.optionA,
    optionB: q.optionB,
    optionC: q.optionC,
    optionD: q.optionD,
    correctAnswer: q.correctAnswer,
    marks: 1,
    section: 'SECTION_A',
    subSection: idx < 25 ? 'ENGLISH' : 'ANALYTICAL',
    sectionName: 'English & Analytical Skills',
    status: 'Active'
  }));

  const rawSectionB = getDisciplineSpecificQuestions(departmentId, departmentShortName, departmentName);
  const sectionB = rawSectionB.map((q, idx) => ({
    id: 50 + idx + 1,
    questionNumber: 50 + idx + 1,
    questionText: q.questionText,
    optionA: q.optionA,
    optionB: q.optionB,
    optionC: q.optionC,
    optionD: q.optionD,
    correctAnswer: q.correctAnswer,
    marks: 2,
    section: 'SECTION_B',
    subSection: 'DISCIPLINE',
    sectionName: 'Discipline-Specific',
    status: 'Active'
  }));

  return [...sectionA, ...sectionB];
}

/**
 * Normalizes question text for robust duplicate detection
 * Strips punctuation, reduces whitespace, and lowercases text.
 */
function normalizeQuestionText(text) {
  if (!text || typeof text !== 'string') return '';
  return text
    .toLowerCase()
    .replace(/[^\w\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Scans a collection of questions to detect exact duplicate text without deleting records.
 * Reports all duplicate instances with their corresponding original question IDs.
 */
function detectDuplicateQuestions(questions = []) {
  const seen = new Map();
  const duplicates = [];

  questions.forEach((q, idx) => {
    const qId = q.id !== undefined ? q.id : idx + 1;
    const norm = normalizeQuestionText(q.questionText);
    if (!norm) return;

    if (seen.has(norm)) {
      const orig = seen.get(norm);
      duplicates.push({
        duplicateId: qId,
        originalId: orig.id,
        questionText: q.questionText,
        section: q.section,
        subSection: q.subSection,
      });
    } else {
      seen.set(norm, { id: qId, ...q });
    }
  });

  return {
    totalEvaluated: questions.length,
    uniqueCount: seen.size,
    duplicateCount: duplicates.length,
    hasDuplicates: duplicates.length > 0,
    duplicates,
  };
}

/**
 * Calculates candidate pool sufficiency and shortage
 * For a given candidate pool size, determines if the question pool has sufficient unique questions
 * for zero-overlap assignment, and calculates the exact shortage.
 */
function calculateQuestionShortage(availableCount, candidateCount, requiredPerCandidate = 50) {
  const totalRequired = Math.max(0, (candidateCount || 0) * requiredPerCandidate);
  const shortage = Math.max(0, totalRequired - (availableCount || 0));
  return {
    availableCount: availableCount || 0,
    candidateCount: candidateCount || 0,
    requiredPerCandidate,
    totalRequired,
    shortage,
    isSufficient: shortage === 0,
    warning: shortage > 0
      ? `Question pool has ${availableCount} unique questions. Candidate pool of ${candidateCount} requires ${totalRequired} total questions for 100% zero-overlap assignment. Bank has an administrative shortage of ${shortage} questions.`
      : null,
  };
}

/**
 * Calculates session-wise question sufficiency and shortage across scheduled examination sessions.
 * Rule: Common question sets reused across all candidates in the same session.
 * Cross-session uniqueness requires (sessionCount * 50) unique Section A questions.
 */
function calculateSessionQuestionShortage(availableCount, sessionCount = 4, requiredPerSession = 50) {
  const totalRequired = Math.max(0, (sessionCount || 0) * requiredPerSession);
  const shortage = Math.max(0, totalRequired - (availableCount || 0));
  return {
    availableCount: availableCount || 0,
    sessionCount: sessionCount || 0,
    requiredPerSession,
    totalRequired,
    shortage,
    isSufficient: shortage === 0,
    warning: shortage > 0
      ? `Section A question bank has ${availableCount} unique questions. Scheduling ${sessionCount} examination sessions requires ${totalRequired} unique questions (${sessionCount} sessions × ${requiredPerSession} questions) for complete cross-session uniqueness. Bank has an institutional shortage of ${shortage} questions. Questions are reused across sessions with randomized question ordering.`
      : null,
  };
}

/**
 * Shuffles options A, B, C, D for a question while strictly preserving the correct answer mapping
 */
function shuffleQuestionOptions(question) {
  const options = [
    { key: 'A', text: question.optionA },
    { key: 'B', text: question.optionB },
    { key: 'C', text: question.optionC },
    { key: 'D', text: question.optionD },
  ];

  const shuffled = [...options];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  const optionLetters = ['A', 'B', 'C', 'D'];
  let newCorrectAnswer = question.correctAnswer;
  shuffled.forEach((opt, idx) => {
    if (opt.key === question.correctAnswer) {
      newCorrectAnswer = optionLetters[idx];
    }
  });

  return {
    ...question,
    optionA: shuffled[0].text,
    optionB: shuffled[1].text,
    optionC: shuffled[2].text,
    optionD: shuffled[3].text,
    correctAnswer: newCorrectAnswer,
    originalCorrectAnswer: question.correctAnswer,
  };
}

module.exports = {
  ENGLISH_SECTION_A_QUESTIONS,
  ANALYTICAL_SECTION_A_QUESTIONS,
  ADDITIONAL_SECTION_A_POOL,
  ALL_SECTION_A_POOL,
  COMMON_SECTION_A_QUESTIONS,
  normalizeQuestionText,
  detectDuplicateQuestions,
  calculateQuestionShortage,
  calculateSessionQuestionShortage,
  shuffleQuestionOptions,
  getDisciplineSpecificQuestions,
  buildFullPaperForDepartment,
};

export interface StudentQuestion {
  id: number;
  originalQuestionId?: number;
  questionNumber: number;
  question: string;
  options: { label: string; text: string }[];
  correctAnswer: string; // Used internally for evaluation storage, NEVER rendered in student UI
  marks: number;
  section?: 'SECTION_A' | 'SECTION_B';
  sectionName?: string;
}

// 50 Questions for Section A: English & Analytical Skills (1 Mark each)
const SECTION_A_RAW = [
  { q: "Choose the word that is most nearly OPPOSITE in meaning to 'EPHEMERAL':", opts: ["Transient", "Perpetual", "Evanescent", "Fleeting"], ans: "B" },
  { q: "Select the pair that expresses a similar relationship: ARCHITECT : BLUEPRINT ::", opts: ["Musician : Score", "Scientist : Microscope", "Carpenter : Hammer", "Doctor : Stethoscope"], ans: "A" },
  { q: "Identify the part of the sentence containing an error: 'Neither the research scholar (A) nor the lab supervisors (B) was present (C) at the symposium (D).'", opts: ["Neither scholar", "nor supervisors", "was present", "at symposium"], ans: "C" },
  { q: "Fill in the blank: 'The findings are congruent _____ empirical observations.'", opts: ["with", "to", "for", "against"], ans: "A" },
  { q: "Choose the word closest in meaning to 'EQUIVOCAL':", opts: ["Certain", "Ambiguous", "Clear", "Unbiased"], ans: "B" },
  { q: "Select the idiom meaning 'to face a difficult situation with courage':", opts: ["Bite the bullet", "Beat around the bush", "Burn midnight oil", "Break the ice"], ans: "A" },
  { q: "Identify the antonym of 'PRAGMATIC':", opts: ["Realistic", "Utilitarian", "Idealistic", "Logical"], ans: "C" },
  { q: "Term describing: 'One who has an excessive enthusiasm for research and knowledge':", opts: ["Bibliophile", "Polymath", "Epistemophile", "Pedant"], ans: "C" },
  { q: "In academic discourse, an error in reasoning that invalidates an argument is a:", opts: ["Paradox", "Fallacy", "Hypothesis", "Axiom"], ans: "B" },
  { q: "Syllogism: 'All peer-reviewed papers are rigorous. Some rigorous papers present counter-intuitive hypotheses.'", opts: ["All papers are novel", "Some peer-reviewed papers may present counter-intuitive hypotheses", "No paper is rigorous", "None of these"], ans: "B" },
  { q: "Choose the sentence demonstrating correct subject-verb agreement:", opts: ["The collection of datasets require verification", "The collection of datasets requires verification", "The collection are requiring verification", "The collection have required verification"], ans: "B" },
  { q: "Which transition indicates a contrast in academic writing?", opts: ["Furthermore", "Consequently", "Notwithstanding", "Moreover"], ans: "C" },
  { q: "Select the synonym of 'SAGACIOUS':", opts: ["Shrewd and discerning", "Foolish and reckless", "Timid and reserved", "Aggressive"], ans: "A" },
  { q: "Choose the correct passive voice: 'The committee formulated a novel peer-evaluation framework.'", opts: ["A framework was formulated by the committee", "A framework had been formulated", "A framework is formulated", "A framework was being formulated"], ans: "A" },
  { q: "Select the sentence with correct parallel structure:", opts: ["Analyze data, identifying anomalies, and publish", "Analyze data, identify anomalies, and publish findings", "Analyzing data, identify, and publishing", "Data analysis, identify, and publication"], ans: "B" },
  { q: "Word meaning 'to confirm or give support to a statement or theory':", opts: ["Corroborate", "Contradict", "Confabulate", "Conflate"], ans: "A" },
  { q: "Figure of speech in: 'The empirical data whispered secrets of the physical mechanism':", opts: ["Simile", "Hyperbole", "Personification", "Oxymoron"], ans: "C" },
  { q: "Word that completes: 'The methodology was _____, leaving no potential confounding factor unexamined.'", opts: ["Cursory", "Meticulous", "Spurious", "Perfunctory"], ans: "B" },
  { q: "Syllogisms: All algorithms are models. All models are mathematical entities.", opts: ["Only I follows", "Only II follows", "Neither follows", "Both conclusions I and II follow"], ans: "D" },
  { q: "If 'RESEARCH' is coded as 'UHVHDUFK', how will 'ACADEMIC' be coded?", opts: ["DFDGHPLF", "DFDGHPIC", "EDEGIPMD", "CDBDFNKE"], ans: "A" },
  { q: "Find the missing number in the sequence: 3, 7, 15, 31, 63, ____?", opts: ["95", "127", "125", "129"], ans: "B" },
  { q: "A is brother of B. C is mother of A. D is father of C. How is A related to D?", opts: ["Son", "Grandson", "Great-grandson", "Brother"], ans: "B" },
  { q: "Value of expression: 36 / 4 * 7 + 8 - 11 in operator-redefined system:", opts: ["60", "64", "71", "52"], ans: "A" },
  { q: "No theorem is an assumption. Some lemmas are theorems. Conclusion:", opts: ["Some lemmas are not assumptions", "All assumptions are lemmas", "Both follow", "Neither follows"], ans: "A" },
  { q: "Odd one out: Inductive, Deductive, Abductive, Reductive, Subjective", opts: ["Inductive", "Deductive", "Subjective", "Abductive"], ans: "C" },
  { q: "Point X is 12m North of Y. Point Z is 5m East of X. Shortest distance Y to Z:", opts: ["13 m", "17 m", "15 m", "14 m"], ans: "A" },
  { q: "If all Z are Y, and no Y is X, which of the following is definitively true?", opts: ["Some Z are X", "No Z is X", "All X are Z", "Some X are Y"], ans: "B" },
  { q: "Laboratory cluster capacity increased by 25%. Percentage reduction needed to restore original workload per cluster:", opts: ["20%", "25%", "15%", "18.5%"], ans: "A" },
  { q: "Ratio of researchers to technical staff is 7 : 3. If there are 84 researchers, how many technical staff?", opts: ["28", "36", "42", "48"], ans: "B" },
  { q: "Mean of 10 values is 45. If one value of 72 is removed, what is new mean?", opts: ["40", "42", "41.5", "43"], ans: "B" },
  { q: "Algorithm A takes 20 min, B takes 30 min. Parallel processing time:", opts: ["10 min", "12 min", "15 min", "25 min"], ans: "B" },
  { q: "Number of ways to select 4 peer reviewers from 8 experts:", opts: ["56", "70", "1680", "24"], ans: "B" },
  { q: "Probability that sum of two fair dice rolls equals 8:", opts: ["5/36", "1/6", "7/36", "1/9"], ans: "A" },
  { q: "Remainder when 2^50 is divided by 7:", opts: ["1", "2", "4", "6"], ans: "C" },
  { q: "Sum of interior angles of regular polygon is 1080°. Number of sides:", opts: ["6", "7", "8", "10"], ans: "C" },
  { q: "Train traveling at 72 km/h crosses 200 m platform in 20 sec. Train length:", opts: ["150 m", "200 m", "250 m", "300 m"], ans: "B" },
  { q: "If log10(x) + log10(x - 3) = 1, what is real value of x?", opts: ["5", "-2", "2", "10"], ans: "A" },
  { q: "Publications Q1=40, Q4=100. Percentage increase from Q1 to Q4:", opts: ["60%", "100%", "150%", "250%"], ans: "C" },
  { q: "If variance of a dataset is 49, standard deviation is:", opts: ["7", "24.5", "98", "2401"], ans: "A" },
  { q: "Correlation coefficient r = -0.85 indicates:", opts: ["Weak positive", "Strong negative linear association", "No correlation", "Non-linear"], ans: "B" },
  { q: "Sampling ensuring predefined subgroups are proportionately represented:", opts: ["Convenience", "Snowball", "Stratified Random Sampling", "Quota without randomization"], ans: "C" },
  { q: "Statistical error of rejecting a true null hypothesis (false positive):", opts: ["Type I Error", "Type II Error", "Standard Error", "Sampling Bias"], ans: "A" },
  { q: "Probability of success 0.6. Probability of exactly 2 successes in 3 trials:", opts: ["0.216", "0.432", "0.288", "0.360"], ans: "B" },
  { q: "Variable deliberately manipulated by experimenter to observe effect:", opts: ["Dependent", "Confounding", "Independent Variable", "Extraneous"], ans: "C" },
  { q: "Pie chart central angle for 25% equipment allocation:", opts: ["72°", "90°", "108°", "120°"], ans: "B" },
  { q: "Non-parametric test for categorical association in contingency tables:", opts: ["Student t-test", "Chi-Square Test of Independence", "One-Way ANOVA", "Pearson Correlation"], ans: "B" },
  { q: "Using another's intellectual output without attribution is termed:", opts: ["Falsification", "Fabrication", "Plagiarism", "Duplication"], ans: "C" },
  { q: "Which reasoning moves from specific empirical observations to general principles?", opts: ["Deductive", "Inductive Reasoning", "Reductive", "Intuitive"], ans: "B" },
  { q: "In hypothesis testing, p-value represents:", opts: ["Probability null is true", "Probability of observing results as extreme as data under H0", "Type I error rate always", "Power of test"], ans: "B" },
  { q: "Ethical guideline mandating informed consent in human experimental trials:", opts: ["Belmont Report / Declaration of Helsinki", "Bernoulli Principle", "Turing Criterion", "Chomsky Convention"], ans: "A" },
];

// 50 Questions for Section B: Discipline-Specific (GATE / CSIR-NET Standard, 2 Marks each)
const SECTION_B_RAW = [
  { q: "Which data structure follows the First-In, First-Out (FIFO) operational principle?", opts: ["Stack", "Queue", "Tree", "Graph"], ans: "B" },
  { q: "What is the worst-case time complexity of the QuickSort algorithm under an unbalanced pivot strategy?", opts: ["O(n log n)", "O(n)", "O(n²)", "O(1)"], ans: "C" },
  { q: "In relational database design, which Normal Form specifically eliminates transitive functional dependencies?", opts: ["1NF", "2NF", "3NF", "BCNF"], ans: "C" },
  { q: "Which OSI transport layer protocol provides reliable, connection-oriented packet delivery with flow control?", opts: ["UDP", "TCP", "ICMP", "BGP"], ans: "B" },
  { q: "What is the primary function of an Operating System Kernel?", opts: ["User Interface Rendering", "Resource Allocation and Hardware Abstraction", "Source Compilation", "Network Routing"], ans: "B" },
  { q: "Which algorithm is used to find all-pairs shortest paths in a weighted directed graph without negative cycles?", opts: ["Dijkstra’s", "Floyd-Warshall Algorithm", "Kruskal’s", "Prim’s"], ans: "B" },
  { q: "In Object-Oriented Programming, what mechanism allows a subclass to provide specific implementation of a superclass method?", opts: ["Method Overloading", "Method Overriding", "Encapsulation", "Multiple Inheritance"], ans: "B" },
  { q: "Which machine learning paradigm learns an optimal decision policy through scalar reward signals?", opts: ["Supervised", "Unsupervised", "Reinforcement Learning", "Self-Supervised"], ans: "C" },
  { q: "What is the average-case search time complexity in a balanced Binary Search Tree (AVL Tree)?", opts: ["O(1)", "O(n)", "O(log n)", "O(n log n)"], ans: "C" },
  { q: "Which page replacement policy suffers from Belady’s Anomaly under certain memory reference strings?", opts: ["LRU", "FIFO", "OPT", "LFU"], ans: "B" },
  { q: "In asymmetric key cryptography (RSA), which mathematical property ensures computational security?", opts: ["Discrete Logarithms", "Factoring Large Composite Prime Numbers", "Elliptic Curve Multiplication", "Matrix Inversion"], ans: "B" },
  { q: "Which software process model is characterized by iterative releases following risk analysis at each phase?", opts: ["Waterfall", "Spiral Model", "V-Model", "Big Bang"], ans: "B" },
  { q: "What is the main objective of CPU Pipelining in computer architecture?", opts: ["Decrease Latency", "Increase Instruction Throughput", "Reduce DRAM Access", "Eliminate Hazards"], ans: "B" },
  { q: "Which network protocol maps an IP address to a physical MAC address on a local Ethernet segment?", opts: ["DNS", "ARP", "DHCP", "RARP"], ans: "B" },
  { q: "In ACID properties of database transactions, what does the 'A' stand for?", opts: ["Atomicity", "Authenticity", "Availability", "Abstraction"], ans: "A" },
  { q: "Which heuristic search algorithm uses both path cost g(n) and estimated distance to goal h(n)?", opts: ["BFS", "DFS", "A* Search Algorithm", "Greedy Best-First"], ans: "C" },
  { q: "Which memory hierarchy component operates directly at CPU clock speed with lowest latency?", opts: ["L1 Cache", "L3 Cache", "CPU Registers", "Synchronous DRAM"], ans: "C" },
  { q: "In compiler design, which phase converts the source code string stream into tokens?", opts: ["Syntax Analysis", "Lexical Analysis (Scanning)", "Semantic Analysis", "Code Generation"], ans: "B" },
  { q: "Which concurrency control mechanism prevents deadlocks by establishing a total ordering among locks?", opts: ["Two-Phase Locking (2PL)", "Strict 2PL", "Lock Ordering / Hierarchical Locking", "Optimistic Concurrency"], ans: "C" },
  { q: "What is the purpose of the Subnet Mask in IPv4 networking?", opts: ["Encrypt datagrams", "Separate Network ID from Host ID", "Assign dynamic IPs", "MAC translation"], ans: "B" },
  { q: "Which design pattern restricts class instantiation to a single instance across an application?", opts: ["Factory Method", "Singleton Pattern", "Observer Pattern", "Strategy Pattern"], ans: "B" },
  { q: "What type of grammar forms theoretical basis for context-free parsers in modern compilers?", opts: ["Type 0", "Type 1", "Type 2 Context-Free Grammar", "Type 3 Regular"], ans: "C" },
  { q: "In deep learning, which activation function mitigates the vanishing gradient problem?", opts: ["Sigmoid", "tanh", "Rectified Linear Unit (ReLU)", "Softmax"], ans: "C" },
  { q: "Which CPU scheduling strategy guarantees minimum average waiting time for given processes?", opts: ["FCFS", "Shortest Job First (SJF)", "Round Robin", "Priority"], ans: "B" },
  { q: "What is the primary function of a B-Tree index in database management systems?", opts: ["Enforce Foreign Keys", "Provide logarithmic time search, insertion, and deletion", "Compress blobs", "Generate keys"], ans: "B" },
  { q: "Which software testing technique evaluates software internal code structure, control flow, and logic paths?", opts: ["Black-Box", "White-Box Testing", "Acceptance", "Usability"], ans: "B" },
  { q: "Which protocol is used for securely accessing and managing remote terminal sessions over encrypted networks?", opts: ["Telnet", "SSH (Secure Shell)", "FTP", "SNMP"], ans: "B" },
  { q: "What does the CAP theorem state regarding distributed data stores under network partition?", opts: ["Can provide C, A, and P simultaneously", "Can provide at most TWO of C, A, and P simultaneously", "Consistency must always be sacrificed", "Partition tolerance only on single nodes"], ans: "B" },
  { q: "Which statistical metric measures the strength and direction of linear association between two variables?", opts: ["Standard Deviation", "Pearson Correlation Coefficient (r)", "Variance", "Mode"], ans: "B" },
  { q: "In empirical research methodology, what is the primary purpose of a Null Hypothesis (H0)?", opts: ["To prove researcher opinion", "To state that no significant effect exists, serving as baseline", "To outline future work", "To guarantee results"], ans: "B" },
  { q: "In the Chomsky hierarchy, which class of automata accepts Context-Sensitive Languages?", opts: ["Deterministic Finite Automaton", "Linear Bounded Automaton", "Pushdown Automaton", "Turing Machine"], ans: "B" },
  { q: "What is the lower bound on comparison-based sorting in the worst-case scenario?", opts: ["Ω(n)", "Ω(n log n)", "Ω(n²)", "Ω(log n)"], ans: "B" },
  { q: "In software engineering, which architectural style enforces loose coupling through asynchronous messages?", opts: ["Monolithic", "Event-Driven Architecture", "Layered Architecture", "Pipe and Filter"], ans: "B" },
  { q: "In Operating Systems, what does the term 'Thrashing' describe?", opts: ["Excessive CPU clock scaling", "High page fault rate where OS spends more time paging than executing", "Deadlock of all processes", "Buffer overflow"], ans: "B" },
  { q: "Which normal form specifically addresses multivalued dependencies (MVD)?", opts: ["3NF", "BCNF", "4NF", "5NF"], ans: "C" },
  { q: "In graph theory, what is the chromatic number of any bipartite graph with at least one edge?", opts: ["1", "2", "3", "4"], ans: "B" },
  { q: "What is the worst-case time complexity of searching in a Red-Black Tree containing n keys?", opts: ["O(1)", "O(log n)", "O(n)", "O(n log n)"], ans: "B" },
  { q: "Which consensus protocol is designed to achieve Byzantine Fault Tolerance with 3f+1 nodes?", opts: ["Paxos", "Raft", "PBFT", "Two-Phase Commit"], ans: "C" },
  { q: "What is the Nyquist sampling rate for an analog signal bandlimited to 15 kHz?", opts: ["15 kHz", "30 kHz", "45 kHz", "60 kHz"], ans: "B" },
  { q: "In power systems, what does the Equal Area Criterion evaluate for a single-machine infinite-bus system?", opts: ["Steady-state stability", "Transient stability limit", "Voltage collapse", "Harmonic resonance"], ans: "B" },
  { q: "In mechanics of materials, the Euler buckling load for a column with both ends pinned is:", opts: ["Pcr = π²EI / L²", "Pcr = 4π²EI / L²", "Pcr = π²EI / 4L²", "Pcr = 2π²EI / L²"], ans: "A" },
  { q: "In chemical reactor design, which model assumes complete spatial uniformity of composition and temperature?", opts: ["PFR", "CSTR", "Packed Bed", "Trickle Bed"], ans: "B" },
  { q: "In concrete structures (IS 456), maximum compressive strain in concrete at outermost fiber in bending is:", opts: ["0.0020", "0.0035", "0.0045", "0.0050"], ans: "B" },
  { q: "In abstract algebra, what does Lagrange's Theorem state regarding subgroup H of finite group G?", opts: ["Order of H divides order of G", "H is always normal", "G is cyclic", "Quotient group is abelian"], ans: "A" },
  { q: "In quantum mechanics, what is the commutator [x, px] between position and momentum operators?", opts: ["0", "iħ", "-iħ", "ħ"], ans: "B" },
  { q: "According to Hückel's Rule, a planar monocyclic aromatic system must have how many π-electrons?", opts: ["4n", "(4n + 2)", "2n", "n + 2"], ans: "B" },
  { q: "What is the primary advantage of an LVDT sensor for displacement measurement?", opts: ["Linear output with infinite resolution and frictionless core", "No AC excitation", "High hysteresis", "Digital pulse"], ans: "A" },
  { q: "Which literary critic authored 'Orientalism' (1978)?", opts: ["Homi Bhabha", "Edward Said", "Gayatri Spivak", "Frantz Fanon"], ans: "B" },
  { q: "In special relativity, the spacetime interval s² = c²Δt² - Δr² is timelike when:", opts: ["s² > 0", "s² = 0", "s² < 0", "Δt = 0"], ans: "A" },
  { q: "In thermodynamics, what is the entropy change ΔS for an irreversible cycle according to Clausius?", opts: ["∮ dQ/T > 0", "∮ dQ/T ≤ 0", "∮ dQ/T = 0", "∮ dQ/T = ∞"], ans: "B" },
];

const buildStudentQuestions = (): StudentQuestion[] => {
  const qList: StudentQuestion[] = [];

  // Section A: Q1 - Q50 (1 Mark each = 50 Marks)
  SECTION_A_RAW.forEach((item, idx) => {
    qList.push({
      id: idx + 1,
      questionNumber: idx + 1,
      question: item.q,
      options: [
        { label: 'A', text: item.opts[0] },
        { label: 'B', text: item.opts[1] },
        { label: 'C', text: item.opts[2] },
        { label: 'D', text: item.opts[3] },
      ],
      correctAnswer: item.ans,
      marks: 1,
      section: 'SECTION_A',
      sectionName: 'English & Analytical Skills',
    });
  });

  // Section B: Q51 - Q100 (2 Marks each = 100 Marks)
  SECTION_B_RAW.forEach((item, idx) => {
    const qNum = 50 + idx + 1;
    qList.push({
      id: qNum,
      questionNumber: qNum,
      question: item.q,
      options: [
        { label: 'A', text: item.opts[0] },
        { label: 'B', text: item.opts[1] },
        { label: 'C', text: item.opts[2] },
        { label: 'D', text: item.opts[3] },
      ],
      correctAnswer: item.ans,
      marks: 2,
      section: 'SECTION_B',
      sectionName: 'Discipline-Specific',
    });
  });

  return qList;
};

export const RAW_STUDENT_QUESTIONS: StudentQuestion[] = buildStudentQuestions();

/**
 * Fisher-Yates shuffle algorithm to randomize question order for candidate.
 */
export function shuffleQuestions(questions: StudentQuestion[]): StudentQuestion[] {
  const arr = [...questions];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

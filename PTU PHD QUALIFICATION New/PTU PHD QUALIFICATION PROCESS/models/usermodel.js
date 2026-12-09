const db = require("../config/db");

/* ================================
   USERS TABLE
================================ */

exports.createUserTable = () => {
    db.run(`
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE,
            password TEXT,
            role TEXT,
            department TEXT,
            full_name TEXT
        )
    `, (err) => {
        if (err) console.log("User table error:", err);
        else console.log("Users table ready");
    });
};

/* ================================
   SCHOLARS TABLE (Scholar Profile Information)
================================ */

exports.createScholarsTable = () => {
    db.run(`
        CREATE TABLE IF NOT EXISTS scholars (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE,
            full_name TEXT,
            registration_number TEXT,
            department TEXT,
            programme TEXT,
            broad_area TEXT,
            research_title TEXT,
            guide_username TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    `, (err) => {
        if (err) console.log("Scholars table error:", err);
        else console.log("Scholars table ready");
    });
};

/* ================================
   SCHOLAR DOCUMENTS TABLE
================================ */

exports.createScholarDocumentsTable = () => {
    db.run(`
        CREATE TABLE IF NOT EXISTS scholar_documents (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            scholar_username TEXT,
            guide_username TEXT,
            document_name TEXT,
            document_path TEXT,
            document_type TEXT,
            uploaded_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(scholar_username) REFERENCES scholars(username)
        )
    `, (err) => {
        if (err) console.log("Scholar documents table error:", err);
        else console.log("Scholar documents table ready");
    });
};

/* ================================
   DEFAULT USERS - WITH DEPARTMENT DATA AND 10 SUPERVISORS PER DEPARTMENT
================================ */

exports.insertDefaultUsers = () => {
    db.run(`
        INSERT OR IGNORE INTO users (username, password, role, department, full_name) VALUES
        ('scholar1', 'ptu123', 'scholar', 'IT', 'Rahul Kumar'),
        ('scholar2', 'ptu123', 'scholar', 'CSE', 'Priya Singh'),
        ('scholar3', 'ptu123', 'scholar', 'ECE', 'Amit Patel'),
        ('scholar4', 'ptu123', 'scholar', 'ECE', 'Neha Verma'),
        ('scholar5', 'ptu123', 'scholar', 'CSE', 'Arjun Reddy'),
        ('supervisor_it_1', 'ptu123', 'supervisor', 'IT', 'Dr. Sharma'),
        ('supervisor_it_2', 'ptu123', 'supervisor', 'IT', 'Dr. Gupta'),
        ('supervisor_it_3', 'ptu123', 'supervisor', 'IT', 'Dr. Malhotra'),
        ('supervisor_it_4', 'ptu123', 'supervisor', 'IT', 'Dr. Desai'),
        ('supervisor_it_5', 'ptu123', 'supervisor', 'IT', 'Dr. Kumar'),
        ('supervisor_it_6', 'ptu123', 'supervisor', 'IT', 'Dr. Joshi'),
        ('supervisor_it_7', 'ptu123', 'supervisor', 'IT', 'Dr. Pandey'),
        ('supervisor_it_8', 'ptu123', 'supervisor', 'IT', 'Dr. Bhat'),
        ('supervisor_it_9', 'ptu123', 'supervisor', 'IT', 'Dr. Sinha'),
        ('supervisor_it_10', 'ptu123', 'supervisor', 'IT', 'Dr. Verma'),
        ('supervisor_ece_1', 'ptu123', 'supervisor', 'ECE', 'Dr. Roy'),
        ('supervisor_ece_2', 'ptu123', 'supervisor', 'ECE', 'Dr. Nair'),
        ('supervisor_ece_3', 'ptu123', 'supervisor', 'ECE', 'Dr. Iyer'),
        ('supervisor_ece_4', 'ptu123', 'supervisor', 'ECE', 'Dr. Chopra'),
        ('supervisor_ece_5', 'ptu123', 'supervisor', 'ECE', 'Dr. Reddy'),
        ('supervisor_ece_6', 'ptu123', 'supervisor', 'ECE', 'Dr. Rao'),
        ('supervisor_ece_7', 'ptu123', 'supervisor', 'ECE', 'Dr. Menon'),
        ('supervisor_ece_8', 'ptu123', 'supervisor', 'ECE', 'Dr. Srivastava'),
        ('supervisor_ece_9', 'ptu123', 'supervisor', 'ECE', 'Dr. Saxena'),
        ('supervisor_ece_10', 'ptu123', 'supervisor', 'ECE', 'Dr. Kulkarni'),
        ('supervisor_cse_1', 'ptu123', 'supervisor', 'CSE', 'Dr. Banerjee'),
        ('supervisor_cse_2', 'ptu123', 'supervisor', 'CSE', 'Dr. Dutta'),
        ('supervisor_cse_3', 'ptu123', 'supervisor', 'CSE', 'Dr. Mishra'),
        ('supervisor_cse_4', 'ptu123', 'supervisor', 'CSE', 'Dr. Tripathi'),
        ('supervisor_cse_5', 'ptu123', 'supervisor', 'CSE', 'Dr. Sharma'),
        ('supervisor_cse_6', 'ptu123', 'supervisor', 'CSE', 'Dr. Singh'),
        ('supervisor_cse_7', 'ptu123', 'supervisor', 'CSE', 'Dr. Agarwal'),
        ('supervisor_cse_8', 'ptu123', 'supervisor', 'CSE', 'Dr. Tiwari'),
        ('supervisor_cse_9', 'ptu123', 'supervisor', 'CSE', 'Dr. Dixit'),
        ('supervisor_cse_10', 'ptu123', 'supervisor', 'CSE', 'Dr. Mohan'),
        ('supervisor_eee_1', 'ptu123', 'supervisor', 'EEE', 'Dr. Patel'),
        ('supervisor_eee_2', 'ptu123', 'supervisor', 'EEE', 'Dr. Shah'),
        ('supervisor_eee_3', 'ptu123', 'supervisor', 'EEE', 'Dr. Mehta'),
        ('supervisor_eee_4', 'ptu123', 'supervisor', 'EEE', 'Dr. Jain'),
        ('supervisor_eee_5', 'ptu123', 'supervisor', 'EEE', 'Dr. Rao'),
        ('supervisor_eee_6', 'ptu123', 'supervisor', 'EEE', 'Dr. Kumar'),
        ('supervisor_eee_7', 'ptu123', 'supervisor', 'EEE', 'Dr. Singh'),
        ('supervisor_eee_8', 'ptu123', 'supervisor', 'EEE', 'Dr. Gupta'),
        ('supervisor_eee_9', 'ptu123', 'supervisor', 'EEE', 'Dr. Sharma'),
        ('supervisor_eee_10', 'ptu123', 'supervisor', 'EEE', 'Dr. Verma'),
        ('supervisor_civil_1', 'ptu123', 'supervisor', 'CIVIL', 'Dr. Agarwal'),
        ('supervisor_civil_2', 'ptu123', 'supervisor', 'CIVIL', 'Dr. Tiwari'),
        ('supervisor_civil_3', 'ptu123', 'supervisor', 'CIVIL', 'Dr. Dixit'),
        ('supervisor_civil_4', 'ptu123', 'supervisor', 'CIVIL', 'Dr. Saxena'),
        ('supervisor_civil_5', 'ptu123', 'supervisor', 'CIVIL', 'Dr. Kulkarni'),
        ('supervisor_civil_6', 'ptu123', 'supervisor', 'CIVIL', 'Dr. Deshmukh'),
        ('supervisor_civil_7', 'ptu123', 'supervisor', 'CIVIL', 'Dr. Joshi'),
        ('supervisor_civil_8', 'ptu123', 'supervisor', 'CIVIL', 'Dr. Pandey'),
        ('supervisor_civil_9', 'ptu123', 'supervisor', 'CIVIL', 'Dr. Sinha'),
        ('supervisor_civil_10', 'ptu123', 'supervisor', 'CIVIL', 'Dr. Bhat'),
        ('supervisor_mech_1', 'ptu123', 'supervisor', 'MECHANICAL', 'Dr. Reddy'),
        ('supervisor_mech_2', 'ptu123', 'supervisor', 'MECHANICAL', 'Dr. Nair'),
        ('supervisor_mech_3', 'ptu123', 'supervisor', 'MECHANICAL', 'Dr. Iyer'),
        ('supervisor_mech_4', 'ptu123', 'supervisor', 'MECHANICAL', 'Dr. Chopra'),
        ('supervisor_mech_5', 'ptu123', 'supervisor', 'MECHANICAL', 'Dr. Menon'),
        ('supervisor_mech_6', 'ptu123', 'supervisor', 'MECHANICAL', 'Dr. Srivastava'),
        ('supervisor_mech_7', 'ptu123', 'supervisor', 'MECHANICAL', 'Dr. Tripathi'),
        ('supervisor_mech_8', 'ptu123', 'supervisor', 'MECHANICAL', 'Dr. Banerjee'),
        ('supervisor_mech_9', 'ptu123', 'supervisor', 'MECHANICAL', 'Dr. Dutta'),
        ('supervisor_mech_10', 'ptu123', 'supervisor', 'MECHANICAL', 'Dr. Mishra'),
        ('supervisor_chemical_1', 'ptu123', 'supervisor', 'CHEMICAL', 'Dr. Tripathi'),
        ('supervisor_chemical_2', 'ptu123', 'supervisor', 'CHEMICAL', 'Dr. Banerjee'),
        ('supervisor_chemical_3', 'ptu123', 'supervisor', 'CHEMICAL', 'Dr. Dutta'),
        ('supervisor_chemical_4', 'ptu123', 'supervisor', 'CHEMICAL', 'Dr. Mishra'),
        ('supervisor_chemical_5', 'ptu123', 'supervisor', 'CHEMICAL', 'Dr. Agarwal'),
        ('supervisor_chemical_6', 'ptu123', 'supervisor', 'CHEMICAL', 'Dr. Tiwari'),
        ('supervisor_chemical_7', 'ptu123', 'supervisor', 'CHEMICAL', 'Dr. Dixit'),
        ('supervisor_chemical_8', 'ptu123', 'supervisor', 'CHEMICAL', 'Dr. Saxena'),
        ('supervisor_chemical_9', 'ptu123', 'supervisor', 'CHEMICAL', 'Dr. Kulkarni'),
        ('supervisor_chemical_10', 'ptu123', 'supervisor', 'CHEMICAL', 'Dr. Deshmukh'),
        ('qec_it', 'ptu123', 'qec_scrutinizer', 'IT', 'QEC IT Evaluator'),
        ('qec_cse', 'ptu123', 'qec_scrutinizer', 'CSE', 'QEC CSE Evaluator'),
        ('qec_ece', 'ptu123', 'qec_scrutinizer', 'ECE', 'QEC ECE Evaluator'),
        ('qec_eee', 'ptu123', 'qec_scrutinizer', 'EEE', 'QEC EEE Evaluator'),
        ('qec_civil', 'ptu123', 'qec_scrutinizer', 'CIVIL', 'QEC Civil Evaluator'),
        ('qec_mech', 'ptu123', 'qec_scrutinizer', 'MECHANICAL', 'QEC Mechanical Evaluator'),
        ('qec_chemical', 'ptu123', 'qec_scrutinizer', 'CHEMICAL', 'QEC Chemical Evaluator'),
        ('committee2', 'ptu123', 'committee', NULL, 'Committee Member 2'),
        ('committee3', 'ptu123', 'committee', NULL, 'Committee Member 3'),
        ('committee4', 'ptu123', 'committee', NULL, 'Committee Member 4'),
        ('admin1', 'ptu123', 'admin', NULL, 'Administrator')
    `, (err) => {
        if (err) console.log("Insert user error:", err);
        else console.log("Default users inserted");
    });
};

/* ================================
   INSERT DEFAULT SCHOLARS WITH GUIDE ASSIGNMENTS
================================ */

exports.insertDefaultScholars = () => {
    db.run(`
        INSERT OR IGNORE INTO scholars (username, full_name, registration_number, department, programme, broad_area, research_title, guide_username) VALUES
        ('scholar1', 'Rahul Kumar', 'REG-001', 'IT', 'PhD', 'Artificial Intelligence', 'Deep Learning for Image Classification', 'supervisor_it_1'),
        ('scholar2', 'Priya Singh', 'REG-002', 'CSE', 'PhD', 'Cloud Computing', 'Serverless Architecture Optimization', 'supervisor_cse_2'),
        ('scholar3', 'Amit Patel', 'REG-003', 'ECE', 'PhD', 'Signal Processing', 'Advanced Filter Design', 'supervisor_ece_1'),
        ('scholar4', 'Neha Verma', 'REG-004', 'ECE', 'PhD', 'Wireless Networks', '5G Communication Systems', 'supervisor_ece_2'),
        ('scholar5', 'Arjun Reddy', 'REG-005', 'CSE', 'PhD', 'Software Engineering', 'Agile Development Practices', 'supervisor_cse_1'),
        ('scholar6', 'Vikas Sharma', 'REG-006', 'IT', 'PhD', 'Cybersecurity', 'Blockchain Security Protocols', 'supervisor_it_4'),
        ('scholar7', 'Sneha Gupta', 'REG-007', 'EEE', 'PhD', 'Power Systems', 'Smart Grid Optimization', 'supervisor_eee_1'),
        ('scholar8', 'Rajesh Kumar', 'REG-008', 'CIVIL', 'PhD', 'Structural Engineering', 'Earthquake Resistant Design', 'supervisor_civil_1'),
        ('scholar9', 'Meera Joshi', 'REG-009', 'MECHANICAL', 'PhD', 'Thermal Engineering', 'Heat Transfer in Turbines', 'supervisor_mech_1'),
        ('scholar10', 'Anil Pandey', 'REG-010', 'CHEMICAL', 'PhD', 'Process Engineering', 'Catalyst Design for Petrochemicals', 'supervisor_chemical_1')
    `, (err) => {
        if (err) console.log("Insert scholars error:", err);
        else console.log("Default scholars inserted");
    });
};

/* ================================
   AUTH FUNCTIONS
================================ */

exports.findUser = (username, password, role, callback) => {
    db.get(
        `SELECT * FROM users WHERE username=? AND password=? AND role=?`,
        [username, password, role],
        callback
    );
};

const db = require('./config/db');

// Add missing supervisors and QEC users
const newUsers = [
    // EEE supervisors
    ['supervisor_eee_1', 'ptu123', 'supervisor', 'EEE', 'Dr. Patel'],
    ['supervisor_eee_2', 'ptu123', 'supervisor', 'EEE', 'Dr. Shah'],
    ['supervisor_eee_3', 'ptu123', 'supervisor', 'EEE', 'Dr. Mehta'],
    ['supervisor_eee_4', 'ptu123', 'supervisor', 'EEE', 'Dr. Jain'],
    ['supervisor_eee_5', 'ptu123', 'supervisor', 'EEE', 'Dr. Rao'],
    ['supervisor_eee_6', 'ptu123', 'supervisor', 'EEE', 'Dr. Kumar'],
    ['supervisor_eee_7', 'ptu123', 'supervisor', 'EEE', 'Dr. Singh'],
    ['supervisor_eee_8', 'ptu123', 'supervisor', 'EEE', 'Dr. Gupta'],
    ['supervisor_eee_9', 'ptu123', 'supervisor', 'EEE', 'Dr. Sharma'],
    ['supervisor_eee_10', 'ptu123', 'supervisor', 'EEE', 'Dr. Verma'],
    // CIVIL supervisors
    ['supervisor_civil_1', 'ptu123', 'supervisor', 'CIVIL', 'Dr. Agarwal'],
    ['supervisor_civil_2', 'ptu123', 'supervisor', 'CIVIL', 'Dr. Tiwari'],
    ['supervisor_civil_3', 'ptu123', 'supervisor', 'CIVIL', 'Dr. Dixit'],
    ['supervisor_civil_4', 'ptu123', 'supervisor', 'CIVIL', 'Dr. Saxena'],
    ['supervisor_civil_5', 'ptu123', 'supervisor', 'CIVIL', 'Dr. Kulkarni'],
    ['supervisor_civil_6', 'ptu123', 'supervisor', 'CIVIL', 'Dr. Deshmukh'],
    ['supervisor_civil_7', 'ptu123', 'supervisor', 'CIVIL', 'Dr. Joshi'],
    ['supervisor_civil_8', 'ptu123', 'supervisor', 'CIVIL', 'Dr. Pandey'],
    ['supervisor_civil_9', 'ptu123', 'supervisor', 'CIVIL', 'Dr. Sinha'],
    ['supervisor_civil_10', 'ptu123', 'supervisor', 'CIVIL', 'Dr. Bhat'],
    // MECHANICAL supervisors
    ['supervisor_mech_1', 'ptu123', 'supervisor', 'MECHANICAL', 'Dr. Reddy'],
    ['supervisor_mech_2', 'ptu123', 'supervisor', 'MECHANICAL', 'Dr. Nair'],
    ['supervisor_mech_3', 'ptu123', 'supervisor', 'MECHANICAL', 'Dr. Iyer'],
    ['supervisor_mech_4', 'ptu123', 'supervisor', 'MECHANICAL', 'Dr. Chopra'],
    ['supervisor_mech_5', 'ptu123', 'supervisor', 'MECHANICAL', 'Dr. Menon'],
    ['supervisor_mech_6', 'ptu123', 'supervisor', 'MECHANICAL', 'Dr. Srivastava'],
    ['supervisor_mech_7', 'ptu123', 'supervisor', 'MECHANICAL', 'Dr. Tripathi'],
    ['supervisor_mech_8', 'ptu123', 'supervisor', 'MECHANICAL', 'Dr. Banerjee'],
    ['supervisor_mech_9', 'ptu123', 'supervisor', 'MECHANICAL', 'Dr. Dutta'],
    ['supervisor_mech_10', 'ptu123', 'supervisor', 'MECHANICAL', 'Dr. Mishra'],
    // CHEMICAL supervisors
    ['supervisor_chemical_1', 'ptu123', 'supervisor', 'CHEMICAL', 'Dr. Tripathi'],
    ['supervisor_chemical_2', 'ptu123', 'supervisor', 'CHEMICAL', 'Dr. Banerjee'],
    ['supervisor_chemical_3', 'ptu123', 'supervisor', 'CHEMICAL', 'Dr. Dutta'],
    ['supervisor_chemical_4', 'ptu123', 'supervisor', 'CHEMICAL', 'Dr. Mishra'],
    ['supervisor_chemical_5', 'ptu123', 'supervisor', 'CHEMICAL', 'Dr. Agarwal'],
    ['supervisor_chemical_6', 'ptu123', 'supervisor', 'CHEMICAL', 'Dr. Tiwari'],
    ['supervisor_chemical_7', 'ptu123', 'supervisor', 'CHEMICAL', 'Dr. Dixit'],
    ['supervisor_chemical_8', 'ptu123', 'supervisor', 'CHEMICAL', 'Dr. Saxena'],
    ['supervisor_chemical_9', 'ptu123', 'supervisor', 'CHEMICAL', 'Dr. Kulkarni'],
    ['supervisor_chemical_10', 'ptu123', 'supervisor', 'CHEMICAL', 'Dr. Deshmukh'],
    // QEC users
    ['qec_it', 'ptu123', 'qec_scrutinizer', 'IT', 'QEC IT Evaluator'],
    ['qec_cse', 'ptu123', 'qec_scrutinizer', 'CSE', 'QEC CSE Evaluator'],
    ['qec_ece', 'ptu123', 'qec_scrutinizer', 'ECE', 'QEC ECE Evaluator'],
    ['qec_eee', 'ptu123', 'qec_scrutinizer', 'EEE', 'QEC EEE Evaluator'],
    ['qec_civil', 'ptu123', 'qec_scrutinizer', 'CIVIL', 'QEC Civil Evaluator'],
    ['qec_mech', 'ptu123', 'qec_scrutinizer', 'MECHANICAL', 'QEC Mechanical Evaluator'],
    ['qec_chemical', 'ptu123', 'qec_scrutinizer', 'CHEMICAL', 'QEC Chemical Evaluator'],
    ['supervisor_it', 'ptu123', 'supervisor', 'IT', 'IT Supervisor'],
    ['supervisor_cse', 'ptu123', 'supervisor', 'CSE', 'CSE Supervisor'],
    ['supervisor_ece', 'ptu123', 'supervisor', 'ECE', 'ECE Supervisor'],
    ['supervisor_eee', 'ptu123', 'supervisor', 'EEE', 'EEE Supervisor'],
    ['supervisor_eie', 'ptu123', 'supervisor', 'EIE', 'EIE Supervisor'],
    ['supervisor_mechatronics', 'ptu123', 'supervisor', 'MECHATRONICS', 'Mechatronics Supervisor'],
    ['supervisor_mechanical', 'ptu123', 'supervisor', 'MECHANICAL', 'Mechanical Supervisor'],
    ['supervisor_civil', 'ptu123', 'supervisor', 'CIVIL', 'Civil Supervisor'],
    ['supervisor_chemical', 'ptu123', 'supervisor', 'CHEMICAL', 'Chemical Supervisor'],
    ['qec_eie', 'ptu123', 'qec_scrutinizer', 'EIE', 'QEC Scrutinizer EIE'],
    ['qec_mechatronics', 'ptu123', 'qec_scrutinizer', 'MECHATRONICS', 'QEC Scrutinizer Mechatronics'],
    ['associate_dean_ece', 'ptu123', 'associate_dean', 'ECE', 'Associate Dean ECE'],
    ['associate_dean_it', 'ptu123', 'associate_dean', 'IT', 'Associate Dean IT'],
    ['associate_dean_cse', 'ptu123', 'associate_dean', 'CSE', 'Associate Dean CSE'],
    ['associate_dean_eee', 'ptu123', 'associate_dean', 'EEE', 'Associate Dean EEE'],
    ['associate_dean_eie', 'ptu123', 'associate_dean', 'EIE', 'Associate Dean EIE'],
    ['associate_dean_mechatronics', 'ptu123', 'associate_dean', 'MECHATRONICS', 'Associate Dean Mechatronics'],
    ['associate_dean_mechanical', 'ptu123', 'associate_dean', 'MECHANICAL', 'Associate Dean Mechanical'],
    ['associate_dean_civil', 'ptu123', 'associate_dean', 'CIVIL', 'Associate Dean Civil'],
    ['associate_dean_chemical', 'ptu123', 'associate_dean', 'CHEMICAL', 'Associate Dean Chemical']
    ,['faculty_it_1', 'ptu123', 'faculty', 'IT', 'IT Faculty 1']
    ,['faculty_it_2', 'ptu123', 'faculty', 'IT', 'IT Faculty 2']
    ,['faculty_cse_1', 'ptu123', 'faculty', 'CSE', 'CSE Faculty 1']
    ,['faculty_cse_2', 'ptu123', 'faculty', 'CSE', 'CSE Faculty 2']
    ,['faculty_ece_1', 'ptu123', 'faculty', 'ECE', 'ECE Faculty 1']
    ,['faculty_ece_2', 'ptu123', 'faculty', 'ECE', 'ECE Faculty 2']
    ,['faculty_eee_1', 'ptu123', 'faculty', 'EEE', 'EEE Faculty 1']
    ,['faculty_eee_2', 'ptu123', 'faculty', 'EEE', 'EEE Faculty 2']
    ,['faculty_eie_1', 'ptu123', 'faculty', 'EIE', 'EIE Faculty 1']
    ,['faculty_eie_2', 'ptu123', 'faculty', 'EIE', 'EIE Faculty 2']
    ,['faculty_mechatronics_1', 'ptu123', 'faculty', 'MECHATRONICS', 'Mechatronics Faculty 1']
    ,['faculty_mechatronics_2', 'ptu123', 'faculty', 'MECHATRONICS', 'Mechatronics Faculty 2']
    ,['faculty_mechanical_1', 'ptu123', 'faculty', 'MECHANICAL', 'Mechanical Faculty 1']
    ,['faculty_mechanical_2', 'ptu123', 'faculty', 'MECHANICAL', 'Mechanical Faculty 2']
    ,['faculty_civil_1', 'ptu123', 'faculty', 'CIVIL', 'Civil Faculty 1']
    ,['faculty_civil_2', 'ptu123', 'faculty', 'CIVIL', 'Civil Faculty 2']
    ,['faculty_chemical_1', 'ptu123', 'faculty', 'CHEMICAL', 'Chemical Faculty 1']
    ,['faculty_chemical_2', 'ptu123', 'faculty', 'CHEMICAL', 'Chemical Faculty 2']
];

const newScholars = [
    ['scholar6', 'Vikas Sharma', 'REG-006', 'IT', 'PhD', 'Cybersecurity', 'Blockchain Security Protocols', 'supervisor_it_4'],
    ['scholar7', 'Sneha Gupta', 'REG-007', 'EEE', 'PhD', 'Power Systems', 'Smart Grid Optimization', 'supervisor_eee_1'],
    ['scholar8', 'Rajesh Kumar', 'REG-008', 'CIVIL', 'PhD', 'Structural Engineering', 'Earthquake Resistant Design', 'supervisor_civil_1'],
    ['scholar9', 'Meera Joshi', 'REG-009', 'MECHANICAL', 'PhD', 'Thermal Engineering', 'Heat Transfer in Turbines', 'supervisor_mech_1'],
    ['scholar10', 'Anil Pandey', 'REG-010', 'CHEMICAL', 'PhD', 'Process Engineering', 'Catalyst Design for Petrochemicals', 'supervisor_chemical_1']
];

let completed = 0;
const total = newUsers.length + newScholars.length;

function checkComplete() {
    completed++;
    if (completed === total) {
        console.log('All users and scholars added successfully!');
        db.close();
    }
}

// Add new users
newUsers.forEach(user => {
    db.run(`INSERT OR IGNORE INTO users (username, password, role, department, full_name) VALUES (?, ?, ?, ?, ?)`,
        user, function(err) {
            if (err) {
                console.error('Error adding user:', user[0], err.message);
            } else {
                console.log('Added user:', user[0]);
            }
            checkComplete();
        });
});

// Add new scholars
newScholars.forEach(scholar => {
    db.run(`INSERT OR IGNORE INTO scholars (username, full_name, registration_number, department, programme, broad_area, research_title, guide_username) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        scholar, function(err) {
            if (err) {
                console.error('Error adding scholar:', scholar[0], err.message);
            } else {
                console.log('Added scholar:', scholar[0]);
            }
            checkComplete();
        });
});
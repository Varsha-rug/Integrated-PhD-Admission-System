const db = require('./config/db');

// Update supervisor usernames to match normalized department names
const updates = [
    // Mechanical supervisors
    { old: 'supervisor_mech_1', new: 'supervisor_mechanical_1' },
    { old: 'supervisor_mech_2', new: 'supervisor_mechanical_2' },
    { old: 'supervisor_mech_3', new: 'supervisor_mechanical_3' },
    { old: 'supervisor_mech_4', new: 'supervisor_mechanical_4' },
    { old: 'supervisor_mech_5', new: 'supervisor_mechanical_5' },
    { old: 'supervisor_mech_6', new: 'supervisor_mechanical_6' },
    { old: 'supervisor_mech_7', new: 'supervisor_mechanical_7' },
    { old: 'supervisor_mech_8', new: 'supervisor_mechanical_8' },
    { old: 'supervisor_mech_9', new: 'supervisor_mechanical_9' },
    { old: 'supervisor_mech_10', new: 'supervisor_mechanical_10' },
    // Chemical supervisors
    { old: 'supervisor_chemical_1', new: 'supervisor_chemical_1' },
    { old: 'supervisor_chemical_2', new: 'supervisor_chemical_2' },
    { old: 'supervisor_chemical_3', new: 'supervisor_chemical_3' },
    { old: 'supervisor_chemical_4', new: 'supervisor_chemical_4' },
    { old: 'supervisor_chemical_5', new: 'supervisor_chemical_5' },
    { old: 'supervisor_chemical_6', new: 'supervisor_chemical_6' },
    { old: 'supervisor_chemical_7', new: 'supervisor_chemical_7' },
    { old: 'supervisor_chemical_8', new: 'supervisor_chemical_8' },
    { old: 'supervisor_chemical_9', new: 'supervisor_chemical_9' },
    { old: 'supervisor_chemical_10', new: 'supervisor_chemical_10' }
];

let completed = 0;

updates.forEach(update => {
    // Update users table
    db.run(`UPDATE users SET username = ? WHERE username = ?`, [update.new, update.old], function(err) {
        if (err) {
            console.error('Error updating user:', update.old, '->', update.new, err.message);
        } else {
            console.log('Updated user:', update.old, '->', update.new);
        }

        // Update scholars table guide_username
        db.run(`UPDATE scholars SET guide_username = ? WHERE guide_username = ?`, [update.new, update.old], function(err) {
            if (err) {
                console.error('Error updating scholar guide:', err.message);
            }

            completed++;
            if (completed === updates.length * 2) {
                console.log('All supervisor names updated!');
                db.close();
            }
        });
    });
});
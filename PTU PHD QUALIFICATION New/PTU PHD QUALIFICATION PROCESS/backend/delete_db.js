const fs = require('fs');
const path = require('path');

const dbPath = path.join(__dirname, 'database.db');

try {
    if (fs.existsSync(dbPath)) {
        // Try to delete, but if it's locked, wait and try again
        setTimeout(() => {
            try {
                fs.unlinkSync(dbPath);
                console.log('Database file deleted successfully');
            } catch (err) {
                console.log('Could not delete database file:', err.message);
                console.log('Please manually delete backend/database.db and restart the server');
            }
        }, 1000);
    } else {
        console.log('Database file does not exist');
    }
} catch (err) {
    console.log('Error checking database file:', err.message);
}
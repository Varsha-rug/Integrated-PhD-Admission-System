const nodemailer = require("nodemailer");

let otpStore = {}; // temp memory store { email: { otp, time } }

/* EMAIL CONFIG */
const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
        user: "yourprojectemail@gmail.com",
        pass: "your_app_password"   // Gmail App Password
    }
});

/* SEND OTP */
exports.sendOTP = async (req, res) => {
    const { username, email } = req.body;

    if (!username || !email)
        return res.status(400).json({ error: "All fields required" });

    const otp = Math.floor(100000 + Math.random() * 900000); // 6 digit OTP

    otpStore[email] = {
        otp,
        time: Date.now()
    };

    const mailOptions = {
        from: "PTU Portal <yourprojectemail@gmail.com>",
        to: email,
        subject: "PTU PhD Portal - Password Reset OTP",
        html: `
            <h2>Password Reset OTP</h2>
            <p>Hello ${username},</p>
            <h1>${otp}</h1>
            <p>OTP valid for 5 minutes.</p>
            <p>PTU PhD Qualifying Exam Portal</p>
        `
    };

    try {
        await transporter.sendMail(mailOptions);
        res.json({ message: "OTP sent to email" });
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Email failed" });
    }
};

/* LOGIN */
const db = require('../config/db');
exports.login = (req, res) => {
    const { username, password, role } = req.body;
    if (!username) return res.status(400).json({ error: 'Username is required' });
    if (!password) return res.status(400).json({ error: 'Password is required' });
    if (!role) return res.status(400).json({ error: 'Role selection is required' });

    if (role === 'scholar') {
        db.get(
            `SELECT username, role FROM users
             WHERE UPPER(TRIM(username)) = UPPER(TRIM(?))
               AND password = ? AND role = ?`,
            [username, password, role],
            (accountError, account) => {
                if (accountError) {
                    return res.status(500).json({
                        error: 'DB error',
                        detail: accountError.message
                    });
                }
                if (!account) {
                    return res.status(401).json({ error: 'Invalid credentials' });
                }

                db.all(
                    `SELECT username, full_name, department, registration_number,
                            department_application_id
                     FROM scholars
                     WHERE UPPER(TRIM(registration_number)) = UPPER(TRIM(?))
                     ORDER BY department, department_application_id, username`,
                    [account.username],
                    (profileError, profiles) => {
                        if (profileError) {
                            return res.status(500).json({
                                error: 'Could not load scholar applications',
                                detail: profileError.message
                            });
                        }
                        if (!profiles || profiles.length === 0) {
                            return res.status(401).json({ error: 'Invalid credentials' });
                        }

                        const selectedProfile = req.body.profile_username
                            ? profiles.find(
                                profile =>
                                    profile.username === req.body.profile_username
                            )
                            : profiles.length === 1
                                ? profiles[0]
                                : null;

                        if (req.body.profile_username && !selectedProfile) {
                            return res.status(400).json({
                                error: 'Select a valid application for this registration number'
                            });
                        }
                        if (!selectedProfile) {
                            return res.status(409).json({
                                requires_application_selection: true,
                                applications: profiles.map(profile => ({
                                    profile_username: profile.username,
                                    department: profile.department,
                                    department_application_id:
                                        profile.department_application_id
                                }))
                            });
                        }

                        res.json({
                            message: 'Login successful',
                            username: selectedProfile.username,
                            login_username: account.username,
                            role: account.role,
                            department: selectedProfile.department,
                            registration_number:
                                selectedProfile.registration_number,
                            full_name: selectedProfile.full_name,
                            department_application_id:
                                selectedProfile.department_application_id
                        });
                    }
                );
            }
        );
        return;
    }

    db.get('SELECT username, role, department FROM users WHERE username=? AND password=? AND role=?', [username, password, role], (err, row) => {
        if (err) return res.status(500).json({ error: 'DB error', detail: err.message });
        if (!row) return res.status(401).json({ error: 'Invalid credentials' });
        res.json({ message: 'Login successful', username: row.username, role: row.role, department: row.department });
    });
};

/* VERIFY OTP */
exports.verifyOTP = (req, res) => {
    const { email, otp } = req.body;

    const record = otpStore[email];

    if (!record)
        return res.status(400).json({ error: "OTP not found" });

    if (Date.now() - record.time > 5 * 60 * 1000)
        return res.status(400).json({ error: "OTP expired" });

    if (record.otp != otp)
        return res.status(400).json({ error: "Invalid OTP" });

    res.json({ message: "OTP verified" });
};

/* RESET PASSWORD */
exports.resetPassword = (req, res) => {
    const { email, newPassword } = req.body;

    // TODO: update DB password here
    // Example:
    // users[email].password = newPassword;

    delete otpStore[email]; // clear otp

    res.json({ message: "Password updated successfully" });
};

/* SSO EXCHANGE (Module 1 -> Module 4 Single Sign-On) */
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

let _ssoPublicKey = null;
function getSsoPublicKey() {
    if (_ssoPublicKey) return _ssoPublicKey;
    const envPath = process.env.SSO_PUBLIC_KEY_PATH;
    const keyPath = envPath
        ? (path.isAbsolute(envPath) ? envPath : path.join(__dirname, '..', envPath))
        : path.join(__dirname, '..', 'keys', 'sso_public_key.pem');
    if (!fs.existsSync(keyPath)) {
        throw new Error(`SSO public key not found at: ${keyPath}`);
    }
    _ssoPublicKey = fs.readFileSync(keyPath, 'utf8');
    return _ssoPublicKey;
}

const consumedNonces = new Set();

exports.ssoExchange = (req, res) => {
    const { code } = req.body || {};
    if (!code || typeof code !== 'string') {
        return res.status(400).json({ error: "Authorization code is required." });
    }

    try {
        const parts = code.split('.');
        if (parts.length !== 3) {
            return res.status(400).json({ error: "Invalid token format." });
        }

        const [headerB64, payloadB64, signatureB64] = parts;
        const verifier = crypto.createVerify('RSA-SHA256');
        verifier.update(`${headerB64}.${payloadB64}`);

        const publicKeyPem = getSsoPublicKey();
        const isValid = verifier.verify(publicKeyPem, Buffer.from(signatureB64, 'base64url'));
        if (!isValid) {
            return res.status(401).json({ error: "Invalid cryptographic signature." });
        }

        const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
        const now = Math.floor(Date.now() / 1000);

        if (payload.exp && now > payload.exp) {
            return res.status(401).json({ error: "SSO authorization code has expired." });
        }

        if (payload.jti) {
            if (consumedNonces.has(payload.jti)) {
                return res.status(401).json({ error: "SSO authorization code has already been consumed." });
            }
            consumedNonces.add(payload.jti);
            // clean up older nonces if set grows large
            if (consumedNonces.size > 10000) {
                consumedNonces.clear();
            }
        }

        const rawRole = (payload.role || '').toLowerCase().trim();
        const rawDept = (payload.departmentCode || payload.department || '').toUpperCase().trim();
        const primaryDept = rawDept || ((payload.assignedDepartments && payload.assignedDepartments[0]) ? payload.assignedDepartments[0].toUpperCase() : 'IT');

        let targetRole = '';
        let targetUsername = '';
        let targetFullName = payload.name || 'Staff Member';
        let targetDept = primaryDept;
        let targetDashboard = '';

        if (rawRole === 'rd') {
            return res.status(403).json({ error: "Stakeholder RD does not participate in Qualifying Examination. Please access the Interview portal." });
        } else if (['research_director', 'dean'].includes(rawRole)) {
            targetRole = 'research_director';
            targetUsername = 'research_director';
            targetFullName = rawRole === 'dean' ? 'Dean' : (payload.name || 'Research Director');
            targetDept = null;
            targetDashboard = 'dashboards/research_director_dashboard.html';
        } else if (rawRole === 'associate_dean_circuit') {
            targetRole = 'associate_dean';
            targetUsername = 'associate_dean_ece';
            targetFullName = 'Associate Dean (Circuit Branch)';
            targetDept = 'ECE';
            targetDashboard = 'dashboards/associate_dean_dashboard.html';
        } else if (rawRole === 'associate_dean_computer') {
            targetRole = 'associate_dean';
            targetUsername = 'associate_dean_cse';
            targetFullName = 'Associate Dean (Computer Branch)';
            targetDept = 'CSE';
            targetDashboard = 'dashboards/associate_dean_dashboard.html';
        } else if (rawRole === 'associate_dean_civil') {
            targetRole = 'associate_dean';
            targetUsername = 'associate_dean_civil';
            targetFullName = 'Associate Dean (Civil Branch)';
            targetDept = 'CIVIL';
            targetDashboard = 'dashboards/associate_dean_dashboard.html';
        } else if (rawRole === 'associate_dean_mechanical') {
            targetRole = 'associate_dean';
            targetUsername = 'associate_dean_mechanical';
            targetFullName = 'Associate Dean (Mechanical Branch)';
            targetDept = 'MECHANICAL';
            targetDashboard = 'dashboards/associate_dean_dashboard.html';
        } else if (rawRole === 'associate_dean_arts_science' || rawRole === 'associate_dean') {
            targetRole = 'associate_dean';
            targetUsername = `associate_dean_${primaryDept.toLowerCase()}`;
            targetFullName = `Associate Dean (${primaryDept})`;
            targetDept = primaryDept;
            targetDashboard = 'dashboards/associate_dean_dashboard.html';
        } else if (rawRole === 'hod' || rawRole === 'department_hod') {
            targetRole = 'department_hod';
            targetUsername = `hod_${primaryDept.toLowerCase()}`;
            targetFullName = `HOD ${primaryDept}`;
            targetDept = primaryDept;
            targetDashboard = 'dashboards/coursework_approval_dashboard.html';
        } else if (rawRole === 'supervisor') {
            targetRole = 'supervisor';
            targetUsername = `supervisor_${primaryDept.toLowerCase()}_1`;
            targetFullName = `${primaryDept} Supervisor`;
            targetDept = primaryDept;
            targetDashboard = 'dashboards/supervisor_dashboard.html';
        } else if (rawRole === 'qec_scrutinizer') {
            targetRole = 'qec_scrutinizer';
            targetUsername = `qec_${primaryDept.toLowerCase()}`;
            targetFullName = `QEC Scrutinizer ${primaryDept}`;
            targetDept = primaryDept;
            targetDashboard = 'dashboards/qec_scrutinizer-dashboard.html';
        } else if (['department_scrutinizer', 'scrutinizer'].includes(rawRole)) {
            targetRole = 'department_scrutinizer';
            targetUsername = `scrutinizer_${primaryDept.toLowerCase()}`;
            targetFullName = `Department Scrutinizer ${primaryDept}`;
            targetDept = primaryDept;
            targetDashboard = 'dashboards/coursework_approval_dashboard.html';
        } else if (['internal_expert_1', 'internal_examiner_1'].includes(rawRole)) {
            targetRole = 'committee';
            targetUsername = 'internal_expert_1';
            targetFullName = 'Internal Expert 1';
            targetDept = null;
            targetDashboard = 'dashboards/internal_expert_1_dashboard.html';
        } else if (['internal_expert_2', 'internal_examiner_2'].includes(rawRole)) {
            targetRole = 'committee';
            targetUsername = 'internal_expert_2';
            targetFullName = 'Internal Expert 2';
            targetDept = null;
            targetDashboard = 'dashboards/internal_expert_2_dashboard.html';
        } else if (['external_expert_1', 'external_examiner_1'].includes(rawRole)) {
            targetRole = 'committee';
            targetUsername = 'external_expert_1';
            targetFullName = 'External Expert 1';
            targetDept = null;
            targetDashboard = 'dashboards/external_expert_1_dashboard.html';
        } else if (['external_expert_2', 'external_examiner_2'].includes(rawRole)) {
            targetRole = 'committee';
            targetUsername = 'external_expert_2';
            targetFullName = 'External Expert 2';
            targetDept = null;
            targetDashboard = 'dashboards/external_expert_2_dashboard.html';
        } else if (rawRole === 'hod_chairman') {
            targetRole = 'committee';
            targetUsername = 'hod_chairman';
            targetFullName = 'HOD/Chairman';
            targetDept = null;
            targetDashboard = 'dashboards/hod_chairman_dashboard.html';
        } else if (rawRole === 'committee') {
            const isExpert2 = (payload.username && payload.username.includes('2')) ||
                              (payload.email && payload.email.includes('2')) ||
                              (payload.sub && (payload.sub.includes('2') || payload.sub.includes('IE2')));
            targetRole = 'committee';
            targetUsername = isExpert2 ? 'internal_expert_2' : 'internal_expert_1';
            targetFullName = isExpert2 ? 'Internal Expert 2' : 'Internal Expert 1';
            targetDept = null;
            targetDashboard = isExpert2 ? 'dashboards/internal_expert_2_dashboard.html' : 'dashboards/internal_expert_1_dashboard.html';
        } else {
            return res.status(403).json({ error: `Role '${rawRole}' is not mapped to any Qualifying Examination dashboard.` });
        }

        // Check if user exists in database to preserve exact database fields if found
        db.get('SELECT username, role, department, full_name FROM users WHERE username = ? OR username = ? OR (role = ? AND department = ?)', 
            [targetUsername, `${targetRole}_${primaryDept.toLowerCase()}`, targetRole, primaryDept], 
            (err, row) => {
            if (!err && row) {
                targetUsername = row.username || targetUsername;
                targetRole = row.role || targetRole;
                targetFullName = row.full_name || targetFullName;
                targetDept = row.department || targetDept;
            }

            return res.status(200).json({
                message: "SSO authentication successful",
                username: targetUsername,
                role: targetRole,
                department: targetDept,
                full_name: targetFullName,
                dashboard: targetDashboard
            });
        });

    } catch (err) {
        console.error("SSO Exchange Error:", err);
        return res.status(500).json({ error: err.message || "SSO exchange failed." });
    }
};

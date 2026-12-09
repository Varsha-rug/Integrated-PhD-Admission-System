const transporter = require("../config/mailer");

// store OTP temporarily (for demo purpose)
const otpStore = {};

exports.sendOTP = async (req, res) => {
    try {
        const { username, email } = req.body;

        if (!username || !email) {
            return res.status(400).json({ error: "Username and email required" });
        }

        // Generate OTP
        const otp = Math.floor(100000 + Math.random() * 900000).toString();

        // Save OTP
        otpStore[email] = otp;

        // Mail content
        const mailOptions = {
            from: process.env.EMAIL_USER,
            to: email,
            subject: "PTU PhD Portal - OTP Verification",
            html: `
                <h2>OTP Verification</h2>
                <p>Hello ${username},</p>
                <p>Your OTP for password reset is:</p>
                <h1>${otp}</h1>
                <p>Valid for 5 minutes</p>
                <br>
                <b>PTU PhD Qualification Portal</b>
            `
        };

        await transporter.sendMail(mailOptions);

        res.json({ message: "OTP sent successfully" });

    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to send OTP" });
    }
};

exports.verifyOTP = (req, res) => {
    const { email, otp } = req.body;

    if (otpStore[email] === otp) {
        delete otpStore[email];
        return res.json({ message: "OTP verified" });
    } else {
        return res.status(400).json({ error: "Invalid OTP" });
    }
};

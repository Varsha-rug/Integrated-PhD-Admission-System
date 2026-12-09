// backend/controllers/passwordController.js
const User = require('../../models/usermodel');
const bcrypt = require('bcryptjs');
const nodemailer = require('nodemailer');

let otpStore = {}; // Temporary in-memory OTP storage (replace with DB for production)

// 🔹 Send OTP
exports.sendOTP = async (req, res) => {
  const { username, email } = req.body;

  try {
    const user = await User.findOne({ username });
    if (!user) return res.status(404).json({ msg: "User not found" });

    // generate OTP
    const otp = Math.floor(100000 + Math.random() * 900000);
    otpStore[email] = otp;

    // send email
    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
      },
    });

    const mailOptions = {
      from: "PTU Portal <no-reply@ptu.edu>",
      to: email,
      subject: "PTU Password Reset OTP",
      text: `Your OTP for password reset is: ${otp}. It will expire in 5 minutes.`,
    };

    await transporter.sendMail(mailOptions);

    res.json({ msg: "OTP sent to email successfully" });
  } catch (err) {
    res.status(500).json({ msg: "Server error" });
  }
};

// 🔹 Verify OTP and reset password
exports.resetPassword = async (req, res) => {
  const { email, otp, newPassword } = req.body;

  try {
    if (otpStore[email] != otp) return res.status(400).json({ msg: "Invalid OTP" });

    const salt = await bcrypt.genSalt(10);
    const hash = await bcrypt.hash(newPassword, salt);

    await User.findOneAndUpdate({ email }, { passwordHash: hash });
    delete otpStore[email];

    res.json({ msg: "Password updated successfully" });
  } catch (err) {
    res.status(500).json({ msg: "Server error" });
  }
};

const nodemailer = require("nodemailer");
require("dotenv").config();

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

const mailOptions = {
  from: process.env.SMTP_USER,
  to: "ptuphdbportal@gmail.com",
  subject: "Test Email from PTU Portal",
  text: "This is a test to verify Gmail setup is working.",
};

transporter.sendMail(mailOptions, (error, info) => {
  if (error) {
    console.error("❌ Error sending email:", error);
  } else {
    console.log("✅ Email sent:", info.response);
  }
});

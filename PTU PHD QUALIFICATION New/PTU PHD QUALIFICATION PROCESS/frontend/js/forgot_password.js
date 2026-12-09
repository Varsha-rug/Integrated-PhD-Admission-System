let otpStage = false;

async function requestReset() {
  const username = document.getElementById("username").value.trim();
  const email = document.getElementById("email").value.trim();
  const msg = document.getElementById("msg");

  msg.textContent = "";

  if (!username || !email) {
    msg.textContent = "Please fill in both fields.";
    msg.style.color = "red";
    return;
  }

  try {
    const response = await fetch("/api/forgot-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, email }),
    });

    const data = await response.json();

    if (response.ok) {
      msg.style.color = "green";
      msg.textContent = "OTP sent to your email. Please enter it below.";

      showOtpInput(email); // display OTP verification box
    } else {
      msg.style.color = "red";
      msg.textContent = data.message || "Error sending OTP.";
    }
  } catch (error) {
    msg.textContent = "Network error. Please check your connection.";
    msg.style.color = "red";
  }
}

// dynamically show OTP verification
function showOtpInput(email) {
  if (otpStage) return; // already shown
  otpStage = true;

  const container = document.querySelector(".login-container");

  const otpDiv = document.createElement("div");
  otpDiv.innerHTML = `
    <label>Enter OTP</label>
    <input type="text" id="otp" placeholder="Enter OTP from email">
    <button type="button" onclick="verifyOtp('${email}')">Verify OTP</button>
  `;
  container.appendChild(otpDiv);
}

async function verifyOtp(email) {
  const otp = document.getElementById("otp").value.trim();
  const msg = document.getElementById("msg");

  if (!otp) {
    msg.textContent = "Please enter OTP.";
    msg.style.color = "red";
    return;
  }

  try {
    const response = await fetch("/api/verify-otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, otp }),
    });

    const data = await response.json();

    if (response.ok) {
      msg.style.color = "green";
      msg.textContent = "OTP verified successfully. You can now reset your password.";
      alert("OTP verified! Redirecting to reset password page...");
      window.location.href = "reset_password.html";
    } else {
      msg.style.color = "red";
      msg.textContent = data.message;
    }
  } catch (error) {
    msg.textContent = "Network error during OTP verification.";
    msg.style.color = "red";
  }
}

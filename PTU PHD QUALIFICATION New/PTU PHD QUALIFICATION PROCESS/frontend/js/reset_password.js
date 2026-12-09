async function resetPassword() {
  const otp = document.getElementById("otp").value.trim();
  const newPassword = document.getElementById("newPassword").value.trim();
  const msg = document.getElementById("msg");

  if (!otp || !newPassword) {
    msg.textContent = "Please fill all fields.";
    return;
  }

  try {
    const res = await fetch("/api/auth/reset-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: localStorage.getItem("reset_email"), otp, newPassword }),
    });

    const data = await res.json();
    if (!res.ok) {
      msg.textContent = data.msg || "Error resetting password.";
    } else {
      msg.style.color = "green";
      msg.textContent = "Password changed successfully!";
      setTimeout(() => {
        window.location.href = "index.html";
      }, 2000);
    }
  } catch (err) {
    msg.textContent = "Network error!";
  }
}

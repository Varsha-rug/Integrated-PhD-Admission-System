const API_URL = "";

async function login() {

    const username = document.getElementById("username").value;
    const password = document.getElementById("password").value;
    const role = document.getElementById("role").value;
    const msg = document.getElementById("msg");

    if (!username || !password || !role) {
        msg.innerText = "All fields required!";
        return;
    }

    try {
        const res = await fetch(`${API_URL}/api/auth/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ username, password, role })
        });

        const data = await res.json();

        if (data.message === "Login successful") {
            localStorage.setItem('username', username);
            localStorage.setItem('role', role);
            window.location.href = `dashboards/${role}-dashboard.html`;
        } else {
            msg.innerText = data.error || "Login failed";
        }

    } catch (err) {
        msg.innerText = "Server not connected";
    }
}

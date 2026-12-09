const AUTH_URL = "/api/auth/login";
const usernameInput = document.getElementById("username");
const roleSelect = document.getElementById("role");
const applicationSelectionGroup = document.getElementById("applicationSelectionGroup");
const applicationSelection = document.getElementById("applicationSelection");

function resetApplicationSelection() {
  applicationSelection.replaceChildren(
    new Option("-- Select application --", "")
  );
  applicationSelectionGroup.hidden = true;
}

usernameInput.addEventListener("input", resetApplicationSelection);
roleSelect.addEventListener("change", resetApplicationSelection);

function showApplicationSelection(applications) {
  applicationSelection.replaceChildren(
    new Option("-- Select application --", "")
  );
  applications.forEach(application => {
    const applicationId = application.department_application_id
      ? ` — ${application.department_application_id}`
      : "";
    applicationSelection.add(new Option(
      `${application.department}${applicationId}`,
      application.profile_username
    ));
  });
  applicationSelectionGroup.hidden = false;
}

async function login() {
  const username = usernameInput.value.trim();
  const password = document.getElementById("password").value.trim();
  const role = roleSelect.value.trim();
  const msg = document.getElementById("msg");
  msg.textContent = "";

  if (!username) {
    msg.textContent = "⚠️ Please enter username!";
    return;
  }
  if (!password) {
    msg.textContent = "⚠️ Please enter password!";
    return;
  }
  if (!role) {
    msg.textContent = "⚠️ Please select your role!";
    return;
  }

  const payload = { username, password, role };
  if (role === "scholar" && !applicationSelectionGroup.hidden) {
    if (!applicationSelection.value) {
      msg.textContent = "Please select the department application you want to open.";
      return;
    }
    payload.profile_username = applicationSelection.value;
  }

  try {
    const response = await fetch(AUTH_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await response.json();

    if (data.requires_application_selection) {
      showApplicationSelection(data.applications || []);
      msg.textContent = "This application ID is linked to multiple departments. Select the application and log in again.";
      return;
    }
    if (!response.ok) {
      msg.textContent = data.error || "Login failed";
      return;
    }

    localStorage.setItem("username", data.username || username);
    localStorage.setItem("role", data.role);
    localStorage.setItem("user", JSON.stringify(data));

    if (data.role === "scholar") {
      window.location.href = "dashboards/scholar_dashboard.html";
    } else if (data.role === "supervisor") {
      window.location.href = "dashboards/supervisor_dashboard.html";
    } else if (data.role === "committee") {
      const committeeMap = {
        internal_expert_1: "dashboards/internal_expert_1_dashboard.html",
        internal_expert_2: "dashboards/internal_expert_2_dashboard.html",
        external_expert_1: "dashboards/external_expert_1_dashboard.html",
        external_expert_2: "dashboards/external_expert_2_dashboard.html",
        hod_chairman: "dashboards/hod_chairman_dashboard.html"
      };
      window.location.href =
        committeeMap[username] || "dashboards/committee_dashboard.html";
    } else if (data.role === "admin") {
      window.location.href = "dashboards/admin_dashboard.html";
    } else if (data.role === "research_director") {
      window.location.href = "dashboards/research_director_dashboard.html";
    } else if (data.role === "qec_scrutinizer") {
      window.location.href = "dashboards/qec_scrutinizer-dashboard.html";
    } else if (data.role === "department_scrutinizer" || data.role === "department_hod") {
      window.location.href = "dashboards/coursework_approval_dashboard.html";
    } else if (data.role === "associate_dean") {
      window.location.href = "dashboards/associate_dean_dashboard.html";
    }
  } catch (error) {
    msg.textContent = "Network error";
  }
}

(function () {
  const username = localStorage.getItem('username');
  if (!username) return;

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, character => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    })[character]);
  }

  function createDashboardCard() {
    if (document.getElementById('courseworkQualificationDashboardCard')) return;

    const style = document.createElement('style');
    style.textContent = `
      .coursework-qualification-card {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 18px;
        width: calc(100% - 32px);
        max-width: 1200px;
        margin: 20px auto;
        padding: 18px 22px;
        color: #12355b;
        text-decoration: none;
        background: linear-gradient(135deg, #fff 0%, #eff6ff 100%);
        border: 1px solid #bfdbfe;
        border-left: 6px solid #004aad;
        border-radius: 12px;
        box-shadow: 0 5px 16px rgba(16, 42, 67, .1);
        transition: transform .2s ease, box-shadow .2s ease;
      }
      .coursework-qualification-card:hover,
      .coursework-qualification-card:focus-visible {
        color: #12355b;
        transform: translateY(-2px);
        box-shadow: 0 9px 22px rgba(16, 42, 67, .16);
      }
      .coursework-qualification-card h2 {
        margin: 0 0 5px;
        color: #004aad;
        font-size: 1.15rem;
      }
      .coursework-qualification-card p {
        margin: 0;
        color: #475569;
      }
      .coursework-qualification-card span {
        flex: 0 0 auto;
        padding: 9px 14px;
        color: #fff;
        background: #004aad;
        border-radius: 7px;
        font-weight: 700;
      }
      @media (max-width: 560px) {
        .coursework-qualification-card { align-items: flex-start; flex-direction: column; }
      }
    `;
    document.head.appendChild(style);

    const card = document.createElement('a');
    card.id = 'courseworkQualificationDashboardCard';
    card.className = 'coursework-qualification-card';
    card.href = './coursework_qualification_dashboard.html';
    card.innerHTML = `
      <div>
        <h2>Coursework Qualification</h2>
        <p>Open the persistent list of coursework-qualified scholars available to your account.</p>
      </div>
      <span>View Scholars</span>
    `;

    const header = document.querySelector('.header, header');
    const main = document.querySelector('main, .content');
    if (header) header.insertAdjacentElement('afterend', card);
    else if (main) main.insertBefore(card, main.firstChild);
    else document.body.insertBefore(card, document.body.firstChild);
  }

  async function loadQualificationRecords() {
    const panel = document.getElementById('courseworkQualificationRecords');
    const scope = document.getElementById('qualificationScope');
    if (!panel) return;

    panel.textContent = 'Loading coursework qualification records...';
    try {
      const notificationsPanel = document.getElementById('courseworkQualificationNotifications');
      const notificationRequest = notificationsPanel
        ? fetch(`/api/coursework-notifications/${encodeURIComponent(username)}`)
            .then(async response => {
              const result = await response.json();
              if (!response.ok) throw new Error(result.error || 'Could not load notifications.');
              return result.notifications || [];
            })
            .then(notifications => {
              notificationsPanel.innerHTML = notifications.length
                ? notifications.map(item => `<article class="notification">
                    <strong>${escapeHtml(item.title)}</strong>
                    <p>${escapeHtml(item.message)}</p>
                    <small>${escapeHtml(item.department)} · ${escapeHtml(item.created_at)}</small>
                  </article>`).join('')
                : '<p class="empty">No saved notifications yet.</p>';
            })
            .catch(error => {
              notificationsPanel.innerHTML = `<p class="error" role="alert">Notifications are unavailable: ${escapeHtml(error.message)}</p>`;
            })
        : Promise.resolve();
      const [response] = await Promise.all([
        fetch(`/api/coursework-review/qualification-dashboard/${encodeURIComponent(username)}`),
        notificationRequest
      ]);
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not load qualification records.');

      const scholars = result.scholars || [];
      const role = localStorage.getItem('role');
      if (scope) {
        scope.textContent = role === 'scholar'
          ? 'Showing your own qualification record.'
          : result.department
            ? `Showing qualified scholars in ${result.department} only.`
            : 'Showing qualified scholars across all departments.';
      }

      if (!scholars.length) {
        panel.innerHTML = '<p class="empty">No coursework-qualified scholars are recorded yet.</p>';
        return;
      }

      const rows = scholars.map(scholar => {
        const courses = (scholar.courses || []).map(course =>
          `${escapeHtml(course.code || '')} ${escapeHtml(course.name || '')} (${escapeHtml(course.credits)} credits)`
        ).join('<br>');
        const credits = (scholar.courses || []).reduce(
          (total, course) => total + (Number(course.credits) || 0),
          0
        );
        return `<tr>
          <td>${escapeHtml(scholar.scholar_name || scholar.scholar_username)}</td>
          <td>${escapeHtml(scholar.registration_number || '')}</td>
          <td>${escapeHtml(scholar.department || '')}</td>
          <td>${courses || 'Course details unavailable'}</td>
          <td>${credits}</td>
          <td>${escapeHtml(scholar.hod_reviewed_at || scholar.reviewed_at || '')}</td>
        </tr>`;
      }).join('');

      panel.innerHTML = `
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Scholar</th>
                <th>Registration No.</th>
                <th>Department</th>
                <th>Coursework</th>
                <th>Credits</th>
                <th>Qualified</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
        <p class="record-count">Persistent qualification records: ${scholars.length} scholar(s).</p>
      `;
    } catch (error) {
      panel.innerHTML = `<p class="error" role="alert">Qualification records are unavailable: ${escapeHtml(error.message)}</p>`;
    }
  }

  if (document.body.dataset.page === 'coursework-qualification') {
    const backLink = document.getElementById('backToDashboard');
    const referrer = document.referrer || '';
    const role = localStorage.getItem('role');
    const dashboards = {
      scholar: 'scholar_dashboard.html',
      supervisor: 'supervisor_dashboard.html',
      department_scrutinizer: 'qec_scrutinizer-dashboard.html',
      qec_scrutinizer: 'qec_scrutinizer-dashboard.html',
      department_hod: 'hod_chairman_dashboard.html',
      research_director: 'research_director_dashboard.html',
      associate_dean: 'associate_dean_dashboard.html',
      admin: 'admin_dashboard.html',
      committee: 'committee_dashboard.html'
    };
    if (backLink) {
      backLink.href = referrer.startsWith(`${window.location.origin}/`) &&
        referrer.includes('/dashboards/')
        ? referrer
        : (dashboards[role] || '../index.html');
    }
    loadQualificationRecords();
  } else {
    createDashboardCard();
  }

  // Role-aware return to respective dashboard / portal
  window.getRespectiveDashboardInfo = function() {
    const role = localStorage.getItem('role') || '';
    const host = window.location.hostname || 'localhost';

    if (window.location.pathname.includes('scholar_profile')) {
      return { label: '← Back to Scholar Dashboard', url: './scholar_dashboard.html' };
    }
    if (window.location.pathname.includes('validation') || window.location.pathname.includes('consolidated_marks')) {
      return { label: '← Back to Scrutinizer Dashboard', url: './qec_scrutinizer-dashboard.html' };
    }
    if (window.location.pathname.includes('supervisor_coursework_review')) {
      return { label: '← Back to Supervisor Dashboard', url: './supervisor_dashboard.html' };
    }
    if (window.location.pathname.includes('coursework_approval_dashboard')) {
      if (role === 'supervisor') {
        return { label: '← Back to Supervisor Dashboard', url: './supervisor_dashboard.html' };
      }
      return { label: '← Back to PhD Portal', url: `http://${host}:8000/#admin` };
    }

    if (role === 'research_director') {
      return { label: '← Back to Research Director Dashboard', url: `http://${host}:8000/#rd` };
    }
    if (role === 'associate_dean') {
      return { label: '← Back to Associate Dean Dashboard', url: `http://${host}:8000/#admin` };
    }
    if (role === 'scholar') {
      return { label: '← Back to Portal', url: `http://${host}:8000` };
    }
    return { label: '← Back to PhD Portal', url: `http://${host}:8000/#admin` };
  };

  window.goBackToRespectiveDashboard = function() {
    const info = window.getRespectiveDashboardInfo();
    window.location.href = info.url;
  };
  window.goBackToResearchDirector = window.goBackToRespectiveDashboard;
  window.logout = window.goBackToRespectiveDashboard;

  // Dynamically ensure any logout/back buttons display respective dashboard label
  function applyBackButtons() {
    const info = window.getRespectiveDashboardInfo();
    const logoutBtns = document.querySelectorAll('.logout-mini, .logout-btn, button[onclick*="logout"], button[onclick*="goBack"]');
    logoutBtns.forEach(btn => {
      btn.textContent = info.label;
      btn.setAttribute('onclick', 'goBackToRespectiveDashboard()');
      btn.style.width = 'auto';
      btn.style.whiteSpace = 'nowrap';
      btn.style.cursor = 'pointer';
    });
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', applyBackButtons);
  } else {
    applyBackButtons();
  }
})();

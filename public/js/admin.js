/* ==========================================================================
   AGÊNCIA EB · PAINEL ADMINISTRATIVO JS
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
  let authToken = localStorage.getItem('eb_admin_token') || '';
  let currentAdmin = null;
  let allLeads = [];
  let activeLead = null;

  // Views
  const loginView = document.getElementById('login-view');
  const dashboardView = document.getElementById('dashboard-view');
  const firstLoginBanner = document.getElementById('first-login-banner');
  const firstLoginPill = document.getElementById('first-login-alert-pill');

  // Expandable Drawer Elements
  const drawerToggle = document.getElementById('menu-drawer-toggle');
  const drawerClose = document.getElementById('menu-drawer-close');
  const sidebarDrawer = document.getElementById('sidebar-drawer');
  const drawerBackdrop = document.getElementById('drawer-backdrop');

  function openDrawer() {
    if (!sidebarDrawer) return;
    sidebarDrawer.classList.add('is-open');
    sidebarDrawer.setAttribute('aria-hidden', 'false');
    if (drawerToggle) drawerToggle.setAttribute('aria-expanded', 'true');
    if (drawerBackdrop) {
      drawerBackdrop.hidden = false;
      requestAnimationFrame(() => drawerBackdrop.classList.add('is-open'));
    }
  }

  function closeDrawer() {
    if (!sidebarDrawer) return;
    sidebarDrawer.classList.remove('is-open');
    sidebarDrawer.setAttribute('aria-hidden', 'true');
    if (drawerToggle) drawerToggle.setAttribute('aria-expanded', 'false');
    if (drawerBackdrop) {
      drawerBackdrop.classList.remove('is-open');
      setTimeout(() => {
        drawerBackdrop.hidden = true;
      }, 280);
    }
  }

  drawerToggle?.addEventListener('click', () => {
    const isOpen = sidebarDrawer?.classList.contains('is-open');
    if (isOpen) closeDrawer();
    else openDrawer();
  });

  drawerClose?.addEventListener('click', closeDrawer);
  drawerBackdrop?.addEventListener('click', closeDrawer);

  // Login Elements
  const loginForm = document.getElementById('login-form');
  const loginEmail = document.getElementById('login-email');
  const loginPassword = document.getElementById('login-password');
  const loginError = document.getElementById('login-error');

  // Navigation Tabs
  const navTabs = document.querySelectorAll('.nav-tab');
  const tabLeads = document.getElementById('tab-leads');
  const tabNotifications = document.getElementById('tab-notifications');
  const tabSettings = document.getElementById('tab-settings');
  const topbarTitle = document.getElementById('topbar-title');

  // Helper: Authenticated Fetch
  async function apiFetch(url, options = {}) {
    const headers = {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    };
    if (authToken) {
      headers['Authorization'] = `Bearer ${authToken}`;
    }
    const response = await fetch(url, { ...options, headers });
    const data = await response.json().catch(() => ({}));
    if (response.status === 401 && !url.includes('/api/auth/login')) {
      showLoginView();
      throw new Error(data.error || 'Sessão expirada.');
    }
    if (!response.ok) {
      throw new Error(data.error || 'Erro na requisição.');
    }
    return data;
  }

  // Format Date
  function formatDate(isoStr) {
    if (!isoStr) return '—';
    const d = new Date(isoStr);
    return d.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function statusLabel(status) {
    const map = {
      novo: 'Novo · Aguardando',
      em_atendimento: 'Em Atendimento',
      qualificado: 'Qualificado',
      convertido: 'Convertido (Cliente)',
      arquivado: 'Arquivado'
    };
    return map[status] || status;
  }

  // Switch Tabs
  function switchTab(tabName) {
    navTabs.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tabName);
    });
    if (tabLeads) tabLeads.hidden = tabName !== 'leads';
    if (tabNotifications) tabNotifications.hidden = tabName !== 'notifications';
    if (tabSettings) tabSettings.hidden = tabName !== 'settings';

    const titles = {
      leads: 'Central de Leads & Atendimento',
      notifications: 'Notificações & Integração Resend',
      settings: 'Conta do Administrador & Configurações'
    };
    if (topbarTitle) topbarTitle.textContent = titles[tabName] || titles.leads;
    closeDrawer();
  }

  navTabs.forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  document.getElementById('go-to-security-btn')?.addEventListener('click', () => {
    switchTab('settings');
  });

  // Check Public Auth Status (First Login Hint)
  async function checkAuthStatusHint() {
    try {
      const res = await fetch('/api/auth/status');
      const data = await res.json();
      if (data.isFirstLogin && firstLoginBanner) {
        firstLoginBanner.hidden = false;
        if (loginEmail && data.hintEmail) loginEmail.value = data.hintEmail;
      } else if (firstLoginBanner) {
        firstLoginBanner.hidden = true;
      }
    } catch (e) {}
  }

  function showLoginView() {
    authToken = '';
    localStorage.removeItem('eb_admin_token');
    closeDrawer();
    if (dashboardView) dashboardView.hidden = true;
    if (loginView) loginView.hidden = false;
    checkAuthStatusHint();
  }

  function populateAdminSettings(admin) {
    currentAdmin = admin;
    const sName = document.getElementById('sidebar-admin-name');
    const sEmail = document.getElementById('sidebar-admin-email');
    if (sName) sName.textContent = admin.name || 'Emilly Brito';
    if (sEmail) sEmail.textContent = admin.email || 'admin@agenciaeb.com';

    if (firstLoginPill) {
      firstLoginPill.hidden = !admin.is_first_login;
    }

    // Settings Form Fields
    const setName = document.getElementById('set-name');
    const setEmail = document.getElementById('set-email');
    const setAgencyWa = document.getElementById('set-agency-wa');
    const setWaTpl = document.getElementById('set-wa-template');
    const setNotifEmail = document.getElementById('set-notif-email');
    const setResendFrom = document.getElementById('set-resend-from');
    const resendKeyStatus = document.getElementById('resend-key-status');

    if (setName) setName.value = admin.name || '';
    if (setEmail) setEmail.value = admin.email || '';
    if (setAgencyWa) setAgencyWa.value = admin.agency_whatsapp || '559581060221';
    if (setWaTpl) setWaTpl.value = admin.whatsapp_template || '';
    if (setNotifEmail) setNotifEmail.value = admin.notification_email || admin.email || '';
    if (setResendFrom) setResendFrom.value = admin.resend_from_email || 'Agência EB <onboarding@resend.dev>';

    if (resendKeyStatus) {
      resendKeyStatus.textContent = admin.has_resend_key
        ? `✓ Chave Resend configurada (${admin.resend_api_key_masked || 'Ativa'}). Preencha apenas se desejar substituir.`
        : 'Nenhuma chave Resend ativa no momento. Cole sua chave re_... para habilitar envio externo de e-mails.';
    }
  }

  // Load Leads & Stats
  async function loadLeads() {
    const status = document.getElementById('filter-status')?.value || 'todos';
    const segment = document.getElementById('filter-segment')?.value || 'todos';
    const classification = document.getElementById('filter-classification')?.value || 'todos';
    const search = document.getElementById('filter-search')?.value.trim() || '';

    const qs = new URLSearchParams({ status, segment, classification, search });
    const data = await apiFetch(`/api/leads?${qs.toString()}`);
    allLeads = data.leads || [];
    const stats = data.stats || {};

    // Update KPIs
    if (document.getElementById('kpi-total')) document.getElementById('kpi-total').textContent = stats.total || 0;
    if (document.getElementById('kpi-prioritarios')) document.getElementById('kpi-prioritarios').textContent = stats.prioritarios || 0;
    if (document.getElementById('kpi-week')) document.getElementById('kpi-week').textContent = `${stats.ultimos_7_dias || 0} nos últimos 7 dias`;
    if (document.getElementById('kpi-novos')) document.getElementById('kpi-novos').textContent = stats.novos || 0;
    if (document.getElementById('kpi-atendimento')) document.getElementById('kpi-atendimento').textContent = stats.em_atendimento || 0;
    if (document.getElementById('kpi-convertidos')) document.getElementById('kpi-convertidos').textContent = (stats.qualificados || 0) + (stats.convertidos || 0);
    if (document.getElementById('nav-leads-badge')) document.getElementById('nav-leads-badge').textContent = stats.novos || stats.total || 0;

    renderLeadsList(allLeads);
  }

  function renderLeadsList(leads) {
    const container = document.getElementById('leads-list');
    const emptyEl = document.getElementById('leads-empty');
    if (!container) return;

    container.innerHTML = '';
    if (!leads || leads.length === 0) {
      if (emptyEl) emptyEl.hidden = false;
      return;
    }
    if (emptyEl) emptyEl.hidden = true;

    leads.forEach((lead) => {
      const card = document.createElement('article');
      card.className = 'lead-item';

      const classType = lead.classification || 'Em avaliação';
      const classPillClass = classType === 'Prioritário' ? 'class-pill-prioritario' : classType === 'Nutrição' ? 'class-pill-nutricao' : 'class-pill-avaliacao';

      // Parse services chips
      let servicesArray = [];
      if (Array.isArray(lead.services)) {
        servicesArray = lead.services;
      } else if (typeof lead.services === 'string' && lead.services.startsWith('[')) {
        try { servicesArray = JSON.parse(lead.services); } catch (e) {}
      } else if (lead.service_interest) {
        servicesArray = [lead.service_interest];
      }

      const servicesChipsHtml = servicesArray.slice(0, 3).map((s) => `<span class="service-mini-chip">${escapeHtml(s)}</span>`).join('');
      const moreServicesCount = servicesArray.length > 3 ? `<span class="service-mini-chip">+${servicesArray.length - 3}</span>` : '';

      card.innerHTML = `
        <div class="lead-main-info">
          <div class="lead-meta-top" style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;">
            <span class="class-pill ${classPillClass}">★ ${escapeHtml(classType)}</span>
            <span class="status-pill status-${lead.status}">${statusLabel(lead.status)}</span>
            <span class="segment-tag">${escapeHtml(lead.segment || 'Geral')}</span>
          </div>
          <h3 class="lead-name-title">${escapeHtml(lead.name)}</h3>
          <span class="lead-company-sub"><strong>${escapeHtml(lead.company || 'Marca / Empresa não informada')}</strong></span>
          ${lead.next_action ? `<div style="margin-top:4px;"><span class="next-action-tag">Ação: ${escapeHtml(lead.next_action)}</span></div>` : ''}
        </div>

        <div class="lead-contact-col">
          <span class="lead-phone-strong">WhatsApp: ${escapeHtml(lead.phone)}</span>
          <span>${escapeHtml(lead.email)}</span>
          ${lead.instagram ? `<small style="color:var(--text-muted);display:block;margin-top:2px;">${escapeHtml(lead.instagram)}</small>` : ''}
        </div>

        <div class="lead-service-col">
          <strong>${escapeHtml(lead.service_interest || 'Diagnóstico & Estratégia')}</strong>
          <div class="lead-services-chips">
            ${servicesChipsHtml} ${moreServicesCount}
          </div>
          <div style="margin-top:6px;font-size:0.75rem;color:var(--text-muted);">
            ${lead.budget_range ? `<span>Investimento: <strong>${escapeHtml(lead.budget_range)}</strong></span> · ` : ''}
            <span>${formatDate(lead.created_at)}</span>
          </div>
        </div>

        <div class="lead-actions-col">
          <a
            href="${lead.whatsapp_url}"
            target="_blank"
            rel="noopener"
            class="btn btn-whatsapp js-wa-shortcut"
            data-id="${lead.id}"
            title="Abrir conversa direta no WhatsApp com mensagem personalizada"
          >
            <span>WHATSAPP</span>
            <span>↗</span>
          </a>
          <a
            href="/admin/relatorio/${lead.id}"
            target="_blank"
            class="btn btn-secondary"
            title="Abrir PDF das respostas do cliente (Capa + Contracapa com Índice + Respostas)"
          >
            <span>📄 PDF do Cliente</span>
          </a>
          <button type="button" class="btn btn-secondary js-open-lead" data-id="${lead.id}">
            <span>Ver Diagnóstico</span>
          </button>
        </div>
      `;
      container.appendChild(card);
    });

    // Attach WhatsApp click tracker
    container.querySelectorAll('.js-wa-shortcut').forEach((link) => {
      link.addEventListener('click', async () => {
        const id = Number(link.getAttribute('data-id'));
        try {
          await apiFetch(`/api/leads/${id}`, {
            method: 'PATCH',
            body: JSON.stringify({ markWhatsappContacted: true })
          });
          loadLeads();
        } catch (e) {}
      });
    });

    // Attach Detail Modal opener
    container.querySelectorAll('.js-open-lead').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number(btn.getAttribute('data-id'));
        const found = allLeads.find((l) => l.id === id);
        if (found) openLeadModal(found);
      });
    });
  }

  // Load Notifications
  async function loadNotifications() {
    try {
      const data = await apiFetch('/api/notifications');
      const list = data.notifications || [];
      const badge = document.getElementById('nav-notif-badge');
      if (badge) badge.textContent = data.unreadCount || 0;

      const container = document.getElementById('notifications-list');
      if (!container) return;
      container.innerHTML = '';

      if (list.length === 0) {
        container.innerHTML = `
          <div class="empty-state">
            <span class="empty-index">CENTRAL RESEND</span>
            <h3>Nenhuma notificação registrada ainda.</h3>
            <p>Assim que um novo lead solicitar atendimento na Landing Page, o registro do disparo Resend aparecerá aqui.</p>
          </div>
        `;
        return;
      }

      list.forEach((n) => {
        const item = document.createElement('div');
        item.className = `notif-card ${!n.is_read ? 'is-unread' : ''}`;
        const statusText =
          n.resend_status === 'sent'
            ? '✓ E-mail Enviado via Resend'
            : n.resend_status === 'queued_no_api_key'
            ? 'Registrado no Painel (Sem chave API externa)'
            : 'Alerta Resend';
        item.innerHTML = `
          <div>
            <span class="card-index">${formatDate(n.created_at)} · PARA: ${escapeHtml(n.recipient_email || 'admin@agenciaeb.com')}</span>
            <h4>${escapeHtml(n.title)}</h4>
            <p class="panel-sub">${escapeHtml(n.message)}</p>
          </div>
          <div>
            <span class="notif-status-badge ${n.resend_status === 'sent' ? 'notif-status-sent' : ''}">
              ${statusText}
            </span>
          </div>
        `;
        container.appendChild(item);
      });
    } catch (e) {}
  }

  // Open Lead Modal
  const leadModal = document.getElementById('lead-modal');
  function openLeadModal(lead) {
    activeLead = lead;

    const classType = lead.classification || 'Em avaliação';
    const classEl = document.getElementById('modal-lead-classification');
    if (classEl) {
      classEl.textContent = `★ ${classType.toUpperCase()}`;
      classEl.className = `class-pill ${classType === 'Prioritário' ? 'class-pill-prioritario' : classType === 'Nutrição' ? 'class-pill-nutricao' : 'class-pill-avaliacao'}`;
    }

    const nextActionEl = document.getElementById('modal-lead-next-action');
    if (nextActionEl) {
      nextActionEl.textContent = `Próxima Ação: ${lead.next_action || 'Conversa de diagnóstico'}`;
    }

    const sourceEl = document.getElementById('modal-lead-source');
    if (sourceEl) {
      sourceEl.textContent = lead.source || 'Formulário de Atendimento';
    }

    document.getElementById('modal-lead-name').textContent = lead.name;
    document.getElementById('modal-lead-phone').textContent = lead.phone;
    document.getElementById('modal-lead-email').textContent = lead.email;
    document.getElementById('modal-lead-company').textContent = lead.company || 'Não informada';
    document.getElementById('modal-lead-segment').textContent = lead.segment || 'Geral';
    document.getElementById('modal-lead-instagram').textContent = lead.instagram || 'Não informado';
    document.getElementById('modal-lead-timeline').textContent = lead.start_timeline || 'Não informado';
    document.getElementById('modal-lead-budget').textContent = lead.budget_range || 'Não informado';
    document.getElementById('modal-lead-marketing').textContent = lead.current_marketing || 'Não informado';

    // Parse services list
    let servicesArray = [];
    if (Array.isArray(lead.services)) {
      servicesArray = lead.services;
    } else if (typeof lead.services === 'string' && lead.services.startsWith('[')) {
      try { servicesArray = JSON.parse(lead.services); } catch (e) {}
    } else if (lead.service_interest) {
      servicesArray = [lead.service_interest];
    }

    const servicesListEl = document.getElementById('modal-lead-services-list');
    if (servicesListEl) {
      if (servicesArray.length > 0) {
        servicesListEl.innerHTML = `<ul style="margin:0;padding-left:18px;">${servicesArray.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}</ul>`;
      } else {
        servicesListEl.textContent = lead.service_interest || 'Diagnóstico Estratégico';
      }
    }

    document.getElementById('modal-lead-objective').textContent =
      lead.objective || 'O cliente não descreveu objetivos específicos.';

    const clientNotesBox = document.getElementById('modal-lead-notes-client-box');
    const clientNotes = document.getElementById('modal-lead-notes-client');
    if (clientNotesBox && clientNotes) {
      if (lead.additional_notes) {
        clientNotes.textContent = lead.additional_notes;
        clientNotesBox.hidden = false;
      } else {
        clientNotesBox.hidden = true;
      }
    }

    document.getElementById('modal-lead-status').value = lead.status || 'novo';
    document.getElementById('modal-lead-notes').value = lead.notes || '';
    document.getElementById('modal-wa-btn').href = lead.whatsapp_url;
    const modalPdfBtn = document.getElementById('modal-pdf-btn');
    if (modalPdfBtn) {
      modalPdfBtn.href = `/admin/relatorio/${lead.id}`;
    }

    const fb = document.getElementById('modal-feedback');
    if (fb) fb.hidden = true;
    if (leadModal) leadModal.hidden = false;
  }

  document.getElementById('modal-close-btn')?.addEventListener('click', () => {
    if (leadModal) leadModal.hidden = true;
  });

  // Save Lead Modal Changes
  document.getElementById('modal-save-btn')?.addEventListener('click', async () => {
    if (!activeLead) return;
    const status = document.getElementById('modal-lead-status').value;
    const notes = document.getElementById('modal-lead-notes').value;
    const fb = document.getElementById('modal-feedback');

    try {
      await apiFetch(`/api/leads/${activeLead.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, notes })
      });
      if (fb) {
        fb.textContent = 'Dados do lead atualizados com sucesso.';
        fb.className = 'alert alert-success';
        fb.hidden = false;
      }
      await loadLeads();
      setTimeout(() => {
        if (leadModal) leadModal.hidden = true;
      }, 600);
    } catch (err) {
      if (fb) {
        fb.textContent = err.message;
        fb.className = 'alert alert-error';
        fb.hidden = false;
      }
    }
  });

  // Trigger Resend Notification from Modal
  document.getElementById('modal-resend-btn')?.addEventListener('click', async () => {
    if (!activeLead) return;
    const fb = document.getElementById('modal-feedback');
    try {
      const res = await apiFetch(`/api/leads/${activeLead.id}/notify`, { method: 'POST' });
      if (fb) {
        fb.textContent = res.message || 'Notificação processada.';
        fb.className = 'alert alert-success';
        fb.hidden = false;
      }
      loadNotifications();
    } catch (err) {
      if (fb) {
        fb.textContent = err.message;
        fb.className = 'alert alert-error';
        fb.hidden = false;
      }
    }
  });

  // Delete Lead from Modal
  document.getElementById('modal-delete-btn')?.addEventListener('click', async () => {
    if (!activeLead) return;
    try {
      await apiFetch(`/api/leads/${activeLead.id}`, { method: 'DELETE' });
      if (leadModal) leadModal.hidden = true;
      loadLeads();
    } catch (err) {}
  });

  // Filters Listeners
  document.getElementById('filter-classification')?.addEventListener('change', loadLeads);
  document.getElementById('filter-status')?.addEventListener('change', loadLeads);
  document.getElementById('filter-segment')?.addEventListener('change', loadLeads);
  let searchTimer = null;
  document.getElementById('filter-search')?.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(loadLeads, 250);
  });

  document.getElementById('refresh-data-btn')?.addEventListener('click', () => {
    loadLeads();
    loadNotifications();
  });

  document.getElementById('mark-all-read-btn')?.addEventListener('click', async () => {
    await apiFetch('/api/notifications/read-all', { method: 'POST' });
    loadNotifications();
  });

  // Login Form Submit
  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (loginError) loginError.hidden = true;

      try {
        const data = await apiFetch('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({
            email: loginEmail.value.trim(),
            password: loginPassword.value
          })
        });
        authToken = data.token;
        localStorage.setItem('eb_admin_token', authToken);
        populateAdminSettings(data.admin);
        if (loginView) loginView.hidden = true;
        if (dashboardView) dashboardView.hidden = false;
        await Promise.all([loadLeads(), loadNotifications()]);
      } catch (err) {
        if (loginError) {
          loginError.textContent = err.message || 'Falha no login.';
          loginError.hidden = false;
        }
      }
    });
  }

  // Logout
  document.getElementById('logout-btn')?.addEventListener('click', async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch (e) {}
    showLoginView();
  });

  // Update Admin Credentials Form (Change Email & Password)
  const credentialsForm = document.getElementById('credentials-form');
  if (credentialsForm) {
    credentialsForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fb = document.getElementById('credentials-feedback');
      if (fb) fb.hidden = true;

      try {
        const payload = {
          name: document.getElementById('set-name').value.trim(),
          email: document.getElementById('set-email').value.trim(),
          currentPassword: document.getElementById('set-current-password').value,
          newPassword: document.getElementById('set-new-password').value
        };

        const data = await apiFetch('/api/auth/credentials', {
          method: 'PUT',
          body: JSON.stringify(payload)
        });

        if (data.token) {
          authToken = data.token;
          localStorage.setItem('eb_admin_token', authToken);
        }
        populateAdminSettings(data.admin);
        document.getElementById('set-current-password').value = '';
        document.getElementById('set-new-password').value = '';

        if (fb) {
          fb.textContent = '✓ E-mail e credenciais atualizados com sucesso!';
          fb.className = 'alert alert-success';
          fb.hidden = false;
        }
      } catch (err) {
        if (fb) {
          fb.textContent = err.message;
          fb.className = 'alert alert-error';
          fb.hidden = false;
        }
      }
    });
  }

  // Update Communication & Resend Form
  const commForm = document.getElementById('communication-form');
  if (commForm) {
    commForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fb = document.getElementById('comm-feedback');
      if (fb) fb.hidden = true;

      try {
        const payload = {
          agency_whatsapp: document.getElementById('set-agency-wa').value.trim(),
          whatsapp_template: document.getElementById('set-wa-template').value,
          notification_email: document.getElementById('set-notif-email').value.trim(),
          resend_api_key: document.getElementById('set-resend-key').value.trim() || undefined,
          resend_from_email: document.getElementById('set-resend-from').value.trim()
        };

        const data = await apiFetch('/api/auth/credentials', {
          method: 'PUT',
          body: JSON.stringify(payload)
        });

        populateAdminSettings(data.admin);
        document.getElementById('set-resend-key').value = '';
        await loadLeads();

        if (fb) {
          fb.textContent = '✓ Configurações de WhatsApp e Resend salvas com sucesso!';
          fb.className = 'alert alert-success';
          fb.hidden = false;
        }
      } catch (err) {
        if (fb) {
          fb.textContent = err.message;
          fb.className = 'alert alert-error';
          fb.hidden = false;
        }
      }
    });
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // Initial Session Verification
  async function initSession() {
    try {
      const data = await apiFetch('/api/auth/me');
      populateAdminSettings(data.admin);
      if (loginView) loginView.hidden = true;
      if (dashboardView) dashboardView.hidden = false;
      await Promise.all([loadLeads(), loadNotifications()]);
    } catch (e) {
      showLoginView();
    }
  }

  initSession();
});

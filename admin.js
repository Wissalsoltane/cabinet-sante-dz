/* Admin dashboard for Cabinet Santé DZ */
'use strict';

const SUPABASE_CONFIG = window.SUPABASE_CONFIG || {};
const SUPABASE = (() => {
  if (!window.supabase || !SUPABASE_CONFIG.url || !SUPABASE_CONFIG.anonKey) return null;
  return window.supabase.createClient(SUPABASE_CONFIG.url, SUPABASE_CONFIG.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
      storageKey: 'csdz-admin-auth'
    }
  });
})();

const ADMIN_NAME = (SUPABASE_CONFIG.admin && SUPABASE_CONFIG.admin.name) || 'wissal';
const ADMIN_EMAIL = (SUPABASE_CONFIG.admin && SUPABASE_CONFIG.admin.email) || 'wissal@cabinet-sante-dz.local';

const els = {
  loginView: document.getElementById('loginView'),
  dashboardView: document.getElementById('dashboardView'),
  loginForm: document.getElementById('loginForm'),
  loginError: document.getElementById('loginError'),
  loginBtn: document.getElementById('loginBtn'),
  adminName: document.getElementById('adminName'),
  adminPassword: document.getElementById('adminPassword'),
  adminUserName: document.getElementById('adminUserName'),
  signOutBtn: document.getElementById('signOutBtn'),
  adminDate: document.getElementById('adminDate'),
  adminSearch: document.getElementById('adminSearch'),
  refreshBtn: document.getElementById('refreshBtn'),
  appointmentsBody: document.getElementById('appointmentsBody'),
  adminEmpty: document.getElementById('adminEmpty'),
  panelDateLabel: document.getElementById('panelDateLabel'),
  kpiTotal: document.getElementById('kpiTotal'),
  kpiCheckedIn: document.getElementById('kpiCheckedIn'),
  kpiCompleted: document.getElementById('kpiCompleted'),
  kpiFees: document.getElementById('kpiFees'),
  toast: document.getElementById('toast'),
};

let allAppointments = [];
let loading = false;

function refreshIcons() {
  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    window.lucide.createIcons();
  }
}

function showToast(message, tone = 'success') {
  const icon = tone === 'error' ? 'alert-circle' : 'check';
  els.toast.dataset.tone = tone;
  els.toast.innerHTML = `<i data-lucide="${icon}"></i><span>${escapeHtml(message)}</span>`;
  refreshIcons();
  els.toast.classList.add('is-visible');
  window.clearTimeout(showToast._t);
  showToast._t = window.setTimeout(() => els.toast.classList.remove('is-visible'), 3200);
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function pad2(n) { return String(n).padStart(2, '0'); }
function toISODate(date) { return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`; }
function formatDateLong(iso) {
  const d = new Date(iso + 'T00:00:00');
  return new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(d);
}
function formatDA(amount) {
  return `${String(Number(amount) || 0).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} DA`;
}
function formatPhone(value) {
  return String(value || '').replace(/\D/g, '').slice(0, 10).replace(/(\d{2})(?=\d)/g, '$1 ').trim();
}

function statusLabel(status) {
  switch (status) {
    case 'checked_in': return 'Enregistré';
    case 'completed': return 'Terminé';
    case 'cancelled': return 'Annulé';
    default: return 'Planifié';
  }
}

function statusClass(status) {
  switch (status) {
    case 'checked_in': return 'is-checkedin';
    case 'completed': return 'is-completed';
    case 'cancelled': return 'is-cancelled';
    default: return 'is-scheduled';
  }
}

function nextAction(status) {
  if (status === 'scheduled') return { label: 'Enregistrer', next: 'checked_in', icon: 'user-check' };
  if (status === 'checked_in') return { label: 'Terminer', next: 'completed', icon: 'check-circle-2' };
  return null;
}

function setLoginError(message) {
  els.loginError.textContent = message || '';
  els.loginError.style.display = message ? 'block' : 'none';
}

function setLoginLoading(isLoading) {
  els.loginBtn.disabled = isLoading;
  els.loginBtn.classList.toggle('is-loading', isLoading);
}

function showDashboard() {
  els.loginView.hidden = true;
  els.dashboardView.hidden = false;
}

function showLogin() {
  els.dashboardView.hidden = true;
  els.loginView.hidden = false;
}

async function getSession() {
  if (!SUPABASE) return null;
  const { data } = await SUPABASE.auth.getSession();
  return data.session || null;
}

async function handleLogin(event) {
  event.preventDefault();
  setLoginError('');
  if (!SUPABASE) {
    setLoginError("Configuration Supabase manquante. Vérifiez config.js.");
    return;
  }

  const name = els.adminName.value.trim().toLowerCase();
  const password = els.adminPassword.value;
  if (!name || !password) {
    setLoginError('Veuillez saisir le nom et le mot de passe.');
    return;
  }
  if (name !== ADMIN_NAME.toLowerCase()) {
    setLoginError('Nom ou mot de passe incorrect.');
    return;
  }

  setLoginLoading(true);
  try {
    const { data, error } = await SUPABASE.auth.signInWithPassword({
      email: ADMIN_EMAIL,
      password,
    });
    if (error) {
      // Fallback: if the email is different in project, try by constructing from name
      const { error: err2 } = await SUPABASE.auth.signInWithPassword({
        email: `${name}@cabinet-sante-dz.local`,
        password,
      });
      if (err2) throw err2;
    }
    const session = (await getSession());
    if (!session) throw new Error('Session non créée.');
    els.adminUserName.textContent = ADMIN_NAME;
    showDashboard();
    await loadAppointments();
    showToast('Connexion réussie.');
  } catch (err) {
    console.error(err);
    setLoginError('Nom ou mot de passe incorrect.');
  } finally {
    setLoginLoading(false);
  }
}

async function handleSignOut() {
  if (!SUPABASE) return;
  await SUPABASE.auth.signOut();
  allAppointments = [];
  renderAppointments();
  showLogin();
  els.adminPassword.value = '';
  showToast('Déconnecté.');
}

async function loadAppointments() {
  if (!SUPABASE) return;
  const date = els.adminDate.value;
  if (!date) return;
  loading = true;
  els.refreshBtn.classList.add('is-loading');
  try {
    const { data, error } = await SUPABASE
      .from('clinic_appointments')
      .select('*')
      .eq('appointment_date', date)
      .order('time_slot', { ascending: true })
      .order('created_at', { ascending: true });
    if (error) throw error;
    allAppointments = data || [];
    renderAppointments();
  } catch (err) {
    console.error(err);
    showToast('Impossible de charger les rendez-vous.', 'error');
  } finally {
    loading = false;
    els.refreshBtn.classList.remove('is-loading');
  }
}

function getFilteredAppointments() {
  const q = els.adminSearch.value.trim().toLowerCase();
  if (!q) return allAppointments;
  const digits = q.replace(/\D/g, '');
  return allAppointments.filter((a) => {
    const code = String(a.rdv_code || '').toLowerCase();
    const phone = String(a.patient_phone || '').replace(/\D/g, '');
    const name = String(a.patient_name || '').toLowerCase();
    return code.includes(q) || (digits && phone.includes(digits)) || name.includes(q);
  });
}

function renderKpis(items) {
  const active = items.filter((a) => a.status !== 'cancelled');
  const checkedIn = items.filter((a) => a.status === 'checked_in').length;
  const completed = items.filter((a) => a.status === 'completed').length;
  const fees = active.reduce((sum, a) => sum + (Number(a.fee_dzd) || 0), 0);
  els.kpiTotal.textContent = String(active.length);
  els.kpiCheckedIn.textContent = String(checkedIn);
  els.kpiCompleted.textContent = String(completed);
  els.kpiFees.textContent = formatDA(fees);
}

function renderAppointments() {
  const items = getFilteredAppointments();
  renderKpis(allAppointments);

  const date = els.adminDate.value;
  els.panelDateLabel.textContent = date ? formatDateLong(date) : '—';

  if (items.length === 0) {
    els.appointmentsBody.innerHTML = '';
    els.adminEmpty.hidden = false;
    refreshIcons();
    return;
  }

  els.adminEmpty.hidden = true;
  els.appointmentsBody.innerHTML = items.map((a) => {
    const action = nextAction(a.status);
    const actionHtml = action
      ? `<button type="button" class="status-action-btn" data-action="advance" data-id="${escapeHtml(a.id)}" data-next="${action.next}">
           <i data-lucide="${action.icon}"></i><span>${action.label}</span>
         </button>`
      : `<span class="status-done-mark">${a.status === 'completed' ? '<i data-lucide="check"></i> Clôturé' : '—'}</span>`;

    const note = a.note ? `<div class="admin-note" title="${escapeHtml(a.note)}">${escapeHtml(a.note)}</div>` : '';
    const visit = a.is_first_visit ? '<span class="visit-pill is-first">1ère visite</span>' : '<span class="visit-pill is-follow">Suivi</span>';

    return `
      <tr class="status-row ${statusClass(a.status)}">
        <td class="td-time"><span class="time-mono">${escapeHtml(a.time_slot)}</span></td>
        <td class="td-code"><span class="code-mono">${escapeHtml(a.rdv_code)}</span></td>
        <td class="td-patient">
          <div class="patient-cell">
            <span class="patient-name">${escapeHtml(a.patient_name)}</span>
            <span class="patient-meta">${a.patient_age != null ? escapeHtml(String(a.patient_age)) + ' ans' : ''} ${visit}</span>
            ${note}
          </div>
        </td>
        <td class="td-phone"><span class="phone-mono">${escapeHtml(formatPhone(a.patient_phone))}</span></td>
        <td class="td-motif">${escapeHtml(a.consultation_name)}</td>
        <td class="td-fee"><span class="fee-mono">${formatDA(a.fee_dzd)}</span></td>
        <td class="td-status"><span class="status-badge ${statusClass(a.status)}"><span class="status-dot-sm"></span>${statusLabel(a.status)}</span></td>
        <td class="td-action">${actionHtml}</td>
      </tr>
    `;
  }).join('');
  refreshIcons();
}

async function advanceStatus(id, nextStatus) {
  if (!SUPABASE) return;
  const btn = els.appointmentsBody.querySelector(`[data-id="${CSS.escape(id)}"]`);
  if (btn) { btn.disabled = true; btn.classList.add('is-busy'); }
  try {
    const { error } = await SUPABASE
      .from('clinic_appointments')
      .update({ status: nextStatus })
      .eq('id', id);
    if (error) throw error;
    const item = allAppointments.find((a) => a.id === id);
    if (item) item.status = nextStatus;
    renderAppointments();
    const msg = nextStatus === 'checked_in' ? 'Patient enregistré.' : 'Consultation terminée.';
    showToast(msg);
  } catch (err) {
    console.error(err);
    showToast('Mise à jour impossible.', 'error');
    if (btn) { btn.disabled = false; btn.classList.remove('is-busy'); }
  }
}

function bindEvents() {
  els.loginForm.addEventListener('submit', handleLogin);
  els.signOutBtn.addEventListener('click', handleSignOut);
  els.adminDate.addEventListener('change', loadAppointments);
  els.adminSearch.addEventListener('input', renderAppointments);
  els.refreshBtn.addEventListener('click', loadAppointments);
  els.appointmentsBody.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action="advance"]');
    if (!btn) return;
    advanceStatus(btn.dataset.id, btn.dataset.next);
  });
}

async function init() {
  bindEvents();
  els.adminDate.value = toISODate(new Date());
  refreshIcons();

  if (!SUPABASE) {
    showLogin();
    setLoginError("Configuration Supabase manquante.");
    return;
  }

  const session = await getSession();
  if (session) {
    els.adminUserName.textContent = ADMIN_NAME;
    showDashboard();
    await loadAppointments();
  } else {
    showLogin();
  }
}

init();

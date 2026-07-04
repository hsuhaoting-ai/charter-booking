const API_BASE = '/api';

function getToken() { return localStorage.getItem('token'); }
function setToken(t) { localStorage.setItem('token', t); }
function clearToken() { localStorage.removeItem('token'); localStorage.removeItem('user'); }
function getUser() { try { return JSON.parse(localStorage.getItem('user')); } catch (e) { return null; } }
function setUser(u) { localStorage.setItem('user', JSON.stringify(u)); }

async function api(path, { method = 'GET', body, auth = false } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (auth) {
    const t = getToken();
    if (t) headers['Authorization'] = 'Bearer ' + t;
  }
  const res = await fetch(API_BASE + path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || t('generic_error'));
  return data;
}

// Backward-compatible label maps (kept for any legacy references), driven by i18n.js
const CAR_TYPE_LABELS = new Proxy({}, { get: (_, id) => carTypeLabel(id) });
const SERVICE_TYPE_LABELS = new Proxy({}, { get: (_, id) => serviceTypeLabel(id) });
const STATUS_LABELS = new Proxy({}, { get: (_, id) => statusLabel(id) });

function renderNav() {
  const user = getUser();
  let rightLinks = '';
  if (user && user.role === 'admin') {
    rightLinks = `<a href="/admin.html">${t('nav_admin')}</a><a href="#" id="logoutLink">${t('nav_logout_prefix')} (${user.name})</a>`;
  } else if (user && user.role === 'driver') {
    rightLinks = `<a href="/driver.html">${t('nav_driver_portal')}</a><a href="#" id="logoutLink">${t('nav_logout_prefix')} (${user.name})</a>`;
  } else if (user) {
    rightLinks = `<a href="/member.html">${t('nav_myorders')}</a><a href="#" id="logoutLink">${t('nav_logout_prefix')} (${user.name})</a>`;
  } else {
    rightLinks = `<a href="/login.html">${t('nav_login')}</a>`;
  }
  const el = document.getElementById('site-nav');
  if (!el) return;
  el.innerHTML = `
    <div class="nav-wrap">
      <a href="/" class="logo">逸程<span> EasyGo</span></a>
      <nav class="main-nav">
        <a href="/">${t('nav_home')}</a>
        <a href="/attractions.html">${t('nav_attractions')}</a>
        <a href="/food.html">${t('nav_food')}</a>
        <a href="/itinerary.html">${t('nav_itinerary')}</a>
        <a href="/driver-recruiting.html">${t('nav_recruiting')}</a>
        ${rightLinks}
        <select id="langSwitch" style="width:auto; padding:6px 8px; font-size:13px;">
          <option value="zh-Hant" ${CURRENT_LANG === 'zh-Hant' ? 'selected' : ''}>中文</option>
          <option value="en" ${CURRENT_LANG === 'en' ? 'selected' : ''}>English</option>
        </select>
        <a href="/search.html" class="cta">${t('nav_cta')}</a>
      </nav>
    </div>`;
  const logoutLink = document.getElementById('logoutLink');
  if (logoutLink) {
    logoutLink.addEventListener('click', (e) => {
      e.preventDefault();
      clearToken();
      window.location.href = '/';
    });
  }
  document.getElementById('langSwitch').addEventListener('change', (e) => setLang(e.target.value));
}

function renderFooter() {
  const el = document.getElementById('site-footer');
  if (!el) return;
  el.innerHTML = `
    <div class="container">
      <div class="flex-between" style="flex-wrap:wrap; gap:16px;">
        <div>
          <strong style="color:#fff; font-size:16px;">逸程 EasyGo</strong>
          <p class="muted" style="color:rgba(255,255,255,0.7); margin-top:6px;">${t('footer_desc')}</p>
        </div>
        <div style="display:flex; gap:16px; flex-wrap:wrap;">
          <a href="/attractions.html">${t('nav_attractions')}</a>
          <a href="/food.html">${t('nav_food')}</a>
          <a href="/driver-recruiting.html">${t('nav_recruiting')}</a>
          <a href="/admin.html">${t('nav_admin')}</a>
          <a href="/driver.html">${t('nav_driver_portal')}</a>
        </div>
      </div>
    </div>`;
}

async function loginRequest(email, password) {
  const data = await api('/auth/login', { method: 'POST', body: { email, password } });
  if (data.requireOtp) {
    const code = prompt(`${t('enter_otp_prompt')} (${data.maskedEmail})`);
    if (!code) throw new Error(t('otp_required'));
    return api('/auth/verify-otp', { method: 'POST', body: { otpId: data.otpId, code } });
  }
  return data;
}

document.addEventListener('DOMContentLoaded', () => {
  renderNav();
  renderFooter();
  applyI18n();
});

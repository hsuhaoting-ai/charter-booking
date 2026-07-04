let allDrivers = [];
let allCarTypes = [];

function statusPill(status) {
  return `<span class="status-pill status-${status}">${statusLabel(status)}</span>`;
}

async function checkAdminAuth() {
  const user = getUser();
  if (!user || user.role !== 'admin' || !getToken()) {
    document.getElementById('adminLoginBox').style.display = 'block';
    return false;
  }
  document.getElementById('adminDashboard').style.display = 'block';
  return true;
}

async function loadSummary() {
  const data = await api('/admin/summary', { auth: true });
  document.getElementById('summaryCards').innerHTML = `
    <div class="card"><div class="muted">總訂單數</div><div style="font-size:26px; font-weight:800;">${data.totalOrders}</div></div>
    <div class="card"><div class="muted">待配對訂單</div><div style="font-size:26px; font-weight:800; color:#b3690a;">${data.pending}</div></div>
    <div class="card"><div class="muted">總營收 (未取消)</div><div style="font-size:26px; font-weight:800; color:var(--success);">NT$ ${data.revenue.toLocaleString()}</div></div>
    <div class="card"><div class="muted">待審核司機申請</div><div style="font-size:26px; font-weight:800; color:#2969b0;">${data.pendingApplications || 0}</div></div>
  `;
}

async function loadDriversData() {
  const data = await api('/admin/drivers', { auth: true });
  allDrivers = data.drivers;
}

async function renderOrdersTab() {
  const data = await api('/admin/orders', { auth: true });
  const panel = document.getElementById('tab-orders');
  panel.innerHTML = `<table class="card">
    <thead><tr><th>訂單編號</th><th>行程</th><th>聯絡人</th><th>金額</th><th>狀態</th><th>指派司機</th><th></th></tr></thead>
    <tbody>
      ${data.orders.map((o) => `
        <tr>
          <td>${o.orderNo}<br><span class="muted" style="font-size:12px;">${o.rideDate} ${o.rideTime}</span></td>
          <td>${SERVICE_TYPE_LABELS[o.serviceType] || o.serviceType}<br><span class="muted" style="font-size:12px;">${o.serviceType === 'hourly' ? o.pickup + '（' + o.hours + 'hr）' : o.pickup + ' → ' + (o.dropoff || '')}</span></td>
          <td>${o.contactName}<br><span class="muted" style="font-size:12px;">${o.contactPhone}</span></td>
          <td>NT$ ${o.finalPrice.toLocaleString()}</td>
          <td>${statusPill(o.status)}</td>
          <td>
            <select data-order="${o.id}" class="driverSelect" style="font-size:13px; padding:6px;">
              <option value="">未指派</option>
              ${allDrivers.filter(d => d.carType === o.carType).map(d => `<option value="${d.id}" ${o.driverId === d.id ? 'selected' : ''}>${d.name}（${d.plateNumber || ''}）</option>`).join('')}
            </select>
          </td>
          <td>
            <select data-order-status="${o.id}" style="font-size:13px; padding:6px;">
              ${['pending','matched','confirmed','en_route','completed','cancelled'].map(s => `<option value="${s}" ${o.status === s ? 'selected' : ''}>${statusLabel(s)}</option>`).join('')}
            </select>
          </td>
        </tr>`).join('')}
    </tbody>
  </table>`;

  panel.querySelectorAll('.driverSelect').forEach((sel) => {
    sel.addEventListener('change', async () => {
      await api(`/admin/orders/${sel.dataset.order}`, { method: 'PATCH', auth: true, body: { driverId: sel.value || null, status: 'assigned' } });
      renderOrdersTab();
      loadSummary();
    });
  });
  panel.querySelectorAll('[data-order-status]').forEach((sel) => {
    sel.addEventListener('change', async () => {
      await api(`/admin/orders/${sel.dataset.orderStatus}`, { method: 'PATCH', auth: true, body: { status: sel.value } });
      renderOrdersTab();
      loadSummary();
    });
  });
}

async function renderDriversTab() {
  await loadDriversData();
  const panel = document.getElementById('tab-drivers');
  panel.innerHTML = `
    <div class="card">
      <h3>新增司機</h3>
      <div class="form-row">
        <div><label>姓名</label><input id="dName"></div>
        <div><label>電話</label><input id="dPhone"></div>
      </div>
      <div class="form-row">
        <div><label>車型</label>
          <select id="dCarType">${allCarTypes.map(c => `<option value="${c.id}">${c.name}</option>`).join('')}</select>
        </div>
        <div><label>車款</label><input id="dCarModel"></div>
        <div><label>車牌</label><input id="dPlate"></div>
      </div>
      <button class="btn mt-20" id="addDriverBtn">新增司機</button>
    </div>
    <table class="card mt-20">
      <thead><tr><th>姓名</th><th>電話</th><th>車型</th><th>車款/車牌</th><th>評分</th><th>狀態</th></tr></thead>
      <tbody>
        ${allDrivers.map(d => `
          <tr>
            <td>${d.name}</td><td>${d.phone || '-'}</td>
            <td>${CAR_TYPE_LABELS[d.carType] || d.carType}</td>
            <td>${d.carModel || '-'} / ${d.plateNumber || '-'}</td>
            <td>⭐ ${d.rating}</td>
            <td>
              <select data-driver="${d.id}" style="font-size:13px; padding:6px;">
                <option value="active" ${d.status==='active'?'selected':''}>上線中</option>
                <option value="inactive" ${d.status==='inactive'?'selected':''}>停用</option>
              </select>
            </td>
          </tr>`).join('')}
      </tbody>
    </table>`;

  document.getElementById('addDriverBtn').addEventListener('click', async () => {
    try {
      await api('/admin/drivers', { method: 'POST', auth: true, body: {
        name: document.getElementById('dName').value.trim(),
        phone: document.getElementById('dPhone').value.trim(),
        carType: document.getElementById('dCarType').value,
        carModel: document.getElementById('dCarModel').value.trim(),
        plateNumber: document.getElementById('dPlate').value.trim(),
      }});
      renderDriversTab();
    } catch (e) { alert(e.message); }
  });
  panel.querySelectorAll('[data-driver]').forEach((sel) => {
    sel.addEventListener('change', async () => {
      await api(`/admin/drivers/${sel.dataset.driver}`, { method: 'PATCH', auth: true, body: { status: sel.value } });
    });
  });
}

async function renderApplicationsTab() {
  const data = await api('/admin/driver-applications', { auth: true });
  const panel = document.getElementById('tab-applications');
  const pending = data.applications.filter(a => a.status === 'pending');
  const done = data.applications.filter(a => a.status !== 'pending');

  function row(a, actionable) {
    return `<tr>
      <td>${a.name}<br><span class="muted" style="font-size:12px;">${a.email} / ${a.phone}</span></td>
      <td>${a.city}</td>
      <td>${CAR_TYPE_LABELS[a.carType]}<br><span class="muted" style="font-size:12px;">${a.carModel || ''} ${a.plateNumber || ''}</span></td>
      <td>${a.experienceYears ?? '-'} yr</td>
      <td>${actionable
        ? `<button class="btn" data-approve="${a.id}" style="padding:6px 12px; font-size:13px;">核准</button>
           <button class="btn outline" data-reject="${a.id}" style="padding:6px 12px; font-size:13px;">拒絕</button>`
        : `<span class="status-pill status-${a.status === 'approved' ? 'completed' : 'cancelled'}">${a.status}</span>`}
      </td>
    </tr>`;
  }

  panel.innerHTML = `
    <h3>待審核申請</h3>
    <table class="card">
      <thead><tr><th>司機</th><th>服務地區</th><th>車型/車輛</th><th>年資</th><th></th></tr></thead>
      <tbody>${pending.length ? pending.map(a => row(a, true)).join('') : '<tr><td colspan="5" class="muted text-center">目前沒有待審核申請</td></tr>'}</tbody>
    </table>
    ${done.length ? `<h3 class="mt-20">處理紀錄</h3><table class="card"><thead><tr><th>司機</th><th>服務地區</th><th>車型/車輛</th><th>年資</th><th>狀態</th></tr></thead><tbody>${done.map(a => row(a, false)).join('')}</tbody></table>` : ''}
  `;

  panel.querySelectorAll('[data-approve]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        const res = await api(`/admin/driver-applications/${btn.dataset.approve}/approve`, { method: 'POST', auth: true });
        alert(`已核准！司機登入帳號：${res.loginEmail}\n臨時密碼：${res.tempPassword}\n請將帳密提供給司機並提醒盡快登入司機後台修改密碼。`);
        renderApplicationsTab();
        loadSummary();
      } catch (e) { alert(e.message); }
    });
  });
  panel.querySelectorAll('[data-reject]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!confirm('確定要拒絕此申請嗎？')) return;
      await api(`/admin/driver-applications/${btn.dataset.reject}/reject`, { method: 'POST', auth: true });
      renderApplicationsTab();
      loadSummary();
    });
  });
}

async function renderPromoTab() {
  const data = await api('/admin/promo-codes', { auth: true });
  const panel = document.getElementById('tab-promo');
  panel.innerHTML = `
    <div class="card">
      <h3>新增優惠碼</h3>
      <div class="form-row">
        <div><label>代碼</label><input id="pCode" placeholder="例如 NEWYEAR20"></div>
        <div><label>類型</label>
          <select id="pType"><option value="percent">百分比折扣 (%)</option><option value="fixed">固定金額折抵 (NT$)</option></select>
        </div>
        <div><label>數值</label><input id="pValue" type="number"></div>
      </div>
      <div class="form-row">
        <div><label>使用次數上限（選填）</label><input id="pLimit" type="number"></div>
        <div><label>到期日（選填）</label><input id="pExpires" type="date"></div>
      </div>
      <button class="btn mt-20" id="addPromoBtn">新增優惠碼</button>
    </div>
    <table class="card mt-20">
      <thead><tr><th>代碼</th><th>優惠內容</th><th>已使用</th><th>狀態</th></tr></thead>
      <tbody>
        ${data.promoCodes.map(p => `
          <tr>
            <td><strong>${p.code}</strong></td>
            <td>${p.type === 'percent' ? p.value + '% 折扣' : 'NT$' + p.value + ' 折抵'}</td>
            <td>${p.usedCount}${p.usageLimit ? ' / ' + p.usageLimit : ''}</td>
            <td>
              <select data-promo="${p.id}" style="font-size:13px; padding:6px;">
                <option value="1" ${p.active?'selected':''}>啟用中</option>
                <option value="0" ${!p.active?'selected':''}>已停用</option>
              </select>
            </td>
          </tr>`).join('')}
      </tbody>
    </table>`;

  document.getElementById('addPromoBtn').addEventListener('click', async () => {
    try {
      await api('/admin/promo-codes', { method: 'POST', auth: true, body: {
        code: document.getElementById('pCode').value.trim(),
        type: document.getElementById('pType').value,
        value: Number(document.getElementById('pValue').value),
        usageLimit: document.getElementById('pLimit').value ? Number(document.getElementById('pLimit').value) : null,
        expiresAt: document.getElementById('pExpires').value || null,
      }});
      renderPromoTab();
    } catch (e) { alert(e.message); }
  });
  panel.querySelectorAll('[data-promo]').forEach((sel) => {
    sel.addEventListener('change', async () => {
      await api(`/admin/promo-codes/${sel.dataset.promo}`, { method: 'PATCH', auth: true, body: { active: sel.value === '1' } });
    });
  });
}

async function renderPricingTab() {
  const data = await api('/admin/car-types', { auth: true });
  allCarTypes = data.carTypes;
  const panel = document.getElementById('tab-pricing');
  panel.innerHTML = `<table class="card">
    <thead><tr><th>車型</th><th>每小時包車費率</th><th>起跳價</th><th>每公里費率</th><th></th></tr></thead>
    <tbody>
      ${data.carTypes.map(c => `
        <tr data-row="${c.id}">
          <td>${c.name}</td>
          <td><input type="number" value="${c.hourlyRate}" data-field="hourlyRate" style="width:100px;"></td>
          <td><input type="number" value="${c.baseFare}" data-field="baseFare" style="width:100px;"></td>
          <td><input type="number" value="${c.perKmRate}" data-field="perKmRate" style="width:100px;"></td>
          <td><button class="btn outline saveCarType" data-id="${c.id}" style="padding:6px 12px; font-size:13px;">儲存</button></td>
        </tr>`).join('')}
    </tbody>
  </table>`;

  panel.querySelectorAll('.saveCarType').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const row = panel.querySelector(`tr[data-row="${btn.dataset.id}"]`);
      const payload = {};
      row.querySelectorAll('input[data-field]').forEach((inp) => { payload[inp.dataset.field] = Number(inp.value); });
      await api(`/admin/car-types/${btn.dataset.id}`, { method: 'PATCH', auth: true, body: payload });
      btn.textContent = '已儲存 ✓';
      setTimeout(() => btn.textContent = '儲存', 1500);
    });
  });
}

async function renderReviewsTab() {
  const data = await api('/admin/reviews', { auth: true });
  const panel = document.getElementById('tab-reviews');
  if (data.reviews.length === 0) {
    panel.innerHTML = '<p class="muted">目前尚無顧客評價</p>';
    return;
  }
  panel.innerHTML = data.reviews.map((r) => `
    <div class="card" style="margin-bottom:10px;">
      <div class="flex-between">
        <strong>${r.driverName || '(司機已刪除)'}</strong>
        <span>${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)}</span>
      </div>
      ${r.comment ? `<p class="muted mt-20">${r.comment}</p>` : ''}
      <div class="muted" style="font-size:12px;">${new Date(r.createdAt).toLocaleString()}</div>
    </div>`).join('');
}

function renderAccountTab() {
  const panel = document.getElementById('tab-account');
  panel.innerHTML = `
    <div class="card" style="max-width:420px;">
      <h3>變更登入密碼</h3>
      <div id="pwAlert"></div>
      <label>目前密碼</label>
      <input type="password" id="currentPw">
      <label>新密碼（至少 8 碼，建議英數混合）</label>
      <input type="password" id="newPw">
      <label>再次輸入新密碼</label>
      <input type="password" id="newPw2">
      <button class="btn mt-20" id="changePwBtn">更新密碼</button>
    </div>`;

  document.getElementById('changePwBtn').addEventListener('click', async () => {
    const box = document.getElementById('pwAlert');
    box.innerHTML = '';
    const currentPassword = document.getElementById('currentPw').value;
    const newPassword = document.getElementById('newPw').value;
    const newPassword2 = document.getElementById('newPw2').value;
    if (newPassword !== newPassword2) { box.innerHTML = '<div class="alert error">兩次輸入的新密碼不一致</div>'; return; }
    try {
      await api('/auth/change-password', { method: 'POST', auth: true, body: { currentPassword, newPassword } });
      box.innerHTML = '<div class="alert success">密碼已更新，下次登入請使用新密碼。</div>';
      document.getElementById('currentPw').value = '';
      document.getElementById('newPw').value = '';
      document.getElementById('newPw2').value = '';
    } catch (e) {
      box.innerHTML = `<div class="alert error">${e.message}</div>`;
    }
  });
}

function setupTabs() {
  document.querySelectorAll('.tabs .tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tabs .tab-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      document.querySelectorAll('.tab-panel').forEach((p) => p.style.display = 'none');
      document.getElementById('tab-' + btn.dataset.tab).style.display = 'block';
    });
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  const ok = await checkAdminAuth();
  document.getElementById('adminLoginBtn').addEventListener('click', async () => {
    const alertBox = document.getElementById('loginAlert');
    alertBox.innerHTML = '';
    try {
      const data = await loginRequest(
        document.getElementById('adminEmail').value.trim(),
        document.getElementById('adminPassword').value
      );
      if (data.user.role !== 'admin') { alertBox.innerHTML = '<div class="alert error">此帳號無管理權限</div>'; return; }
      setToken(data.token);
      setUser(data.user);
      window.location.reload();
    } catch (e) {
      alertBox.innerHTML = `<div class="alert error">${e.message}</div>`;
    }
  });

  if (!ok) return;
  await loadDriversData();
  const ct = await api('/admin/car-types', { auth: true });
  allCarTypes = ct.carTypes;
  setupTabs();
  loadSummary();
  renderOrdersTab();
  renderDriversTab();
  renderApplicationsTab();
  renderPromoTab();
  renderPricingTab();
  renderReviewsTab();
  renderAccountTab();
});

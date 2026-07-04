function statusPill(status) {
  return `<span class="status-pill status-${status}">${statusLabel(status)}</span>`;
}

async function checkDriverAuth() {
  const user = getUser();
  if (!user || user.role !== 'driver' || !getToken()) {
    document.getElementById('driverLoginBox').style.display = 'block';
    return false;
  }
  document.getElementById('driverDashboard').style.display = 'block';
  return true;
}

async function loadProfile() {
  const data = await api('/driver/me', { auth: true });
  const d = data.driver;
  document.getElementById('driverProfileBox').innerHTML = `
    <div class="flex-between" style="flex-wrap:wrap; gap:10px;">
      <div>
        <strong style="font-size:18px;">${d.name}</strong>
        <div class="muted">${carTypeLabel(d.carType)} ・ ${d.carModel || ''} ・ ${d.plateNumber || ''}</div>
        <div class="muted">${t('label_city')}: ${d.serviceArea || '-'}</div>
      </div>
      <div class="text-center">
        <div style="font-size:22px; font-weight:800; color:var(--primary-dark);">⭐ ${d.rating}</div>
        <div class="muted" style="font-size:12px;">${d.status === 'active' ? 'Active' : 'Inactive'}</div>
      </div>
    </div>`;
}

async function loadOrders() {
  const data = await api('/driver/orders', { auth: true });
  const wrap = document.getElementById('ordersWrap');
  const active = data.orders.filter(o => !['completed', 'cancelled'].includes(o.status));
  const past = data.orders.filter(o => ['completed', 'cancelled'].includes(o.status));

  function orderCard(o) {
    const route = o.serviceType === 'hourly' ? `${o.pickup}（${o.hours}hr）` : `${o.pickup} → ${o.dropoff || ''}`;
    let actions = '';
    if (o.status === 'matched') {
      actions = `<button class="btn" data-action="accept" data-id="${o.id}">${t('accept')}</button>
                 <button class="btn outline" data-action="decline" data-id="${o.id}">${t('decline')}</button>`;
    } else if (o.status === 'confirmed') {
      actions = `<button class="btn secondary" data-action="start" data-id="${o.id}">${t('start_trip')}</button>`;
    } else if (o.status === 'en_route') {
      actions = `<button class="btn secondary" data-action="complete" data-id="${o.id}">${t('complete_trip')}</button>`;
    }
    return `<div class="card" style="margin-bottom:14px;">
      <div class="flex-between" style="flex-wrap:wrap; gap:10px;">
        <div>
          <strong>${o.orderNo}</strong> ${statusPill(o.status)}<br>
          <span class="muted">${serviceTypeLabel(o.serviceType)} ・ ${route}</span><br>
          <span class="muted">${o.rideDate} ${o.rideTime} ・ ${o.contactName} ${o.contactPhone}</span>
        </div>
        <div>${formatPricePlain(o.finalPrice)}</div>
      </div>
      <div class="mt-20">${actions}</div>
    </div>`;
  }

  wrap.innerHTML = `
    <h3>${t('driver_portal_title')}</h3>
    ${active.length ? active.map(orderCard).join('') : `<p class="muted">${t('no_orders')}</p>`}
    ${past.length ? `<h3 class="mt-20">${t('status_completed')} / ${t('status_cancelled')}</h3>${past.map(orderCard).join('')}` : ''}
  `;

  wrap.querySelectorAll('button[data-action]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await api(`/driver/orders/${btn.dataset.id}/${btn.dataset.action}`, { method: 'POST', auth: true });
        loadOrders();
      } catch (e) {
        alert(e.message);
      }
    });
  });
}

async function loadReviews() {
  const data = await api('/driver/reviews', { auth: true });
  const wrap = document.getElementById('reviewsWrap');
  if (!wrap) return;
  if (data.reviews.length === 0) {
    wrap.innerHTML = `<h3 class="mt-20">${t('my_reviews')}</h3><p class="muted">${t('no_reviews_yet')}</p>`;
    return;
  }
  wrap.innerHTML = `<h3 class="mt-20">${t('my_reviews')} (⭐ ${data.averageRating})</h3>` + data.reviews.map((r) => `
    <div class="card testimonial" style="margin-bottom:10px;">
      <p>${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)} ${r.comment ? '— ' + r.comment : ''}</p>
      <div class="who">${new Date(r.createdAt).toLocaleDateString()}</div>
    </div>`).join('');
}

function renderAccountSection() {
  const wrap = document.getElementById('accountWrap');
  if (!wrap) return;
  wrap.innerHTML = `
    <div class="card">
      <h3>變更登入密碼</h3>
      <div id="pwAlert"></div>
      <label>目前密碼</label>
      <input type="password" id="currentPw">
      <label>新密碼（至少 8 碼）</label>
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
    } catch (e) {
      box.innerHTML = `<div class="alert error">${e.message}</div>`;
    }
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  const ok = await checkDriverAuth();
  document.getElementById('driverLoginBtn').addEventListener('click', async () => {
    const box = document.getElementById('loginAlert');
    box.innerHTML = '';
    try {
      const data = await loginRequest(
        document.getElementById('driverEmail').value.trim(),
        document.getElementById('driverPassword').value
      );
      if (data.user.role !== 'driver') { box.innerHTML = '<div class="alert error">此帳號非司機帳號</div>'; return; }
      setToken(data.token);
      setUser(data.user);
      window.location.reload();
    } catch (e) {
      box.innerHTML = `<div class="alert error">${e.message}</div>`;
    }
  });

  if (!ok) return;
  await loadProfile();
  await loadOrders();
  await loadReviews();
  renderAccountSection();
  setInterval(loadOrders, 15000);
});

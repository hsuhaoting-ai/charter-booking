function showAlert(msg, type = 'error') {
  document.getElementById('alertBox').innerHTML = msg ? `<div class="alert ${type}">${msg}</div>` : '';
}

function statusPill(status) {
  return `<span class="status-pill status-${status}">${statusLabel(status)}</span>`;
}

function starPicker(orderId) {
  return `<div class="card" style="margin-top:8px;" id="reviewForm-${orderId}">
    <div class="star-row" data-order="${orderId}">
      ${[1,2,3,4,5].map((n) => `<span class="star-pick" data-order="${orderId}" data-value="${n}" style="cursor:pointer; font-size:22px; color:#ccc;">★</span>`).join('')}
    </div>
    <textarea data-comment-for="${orderId}" rows="2" placeholder="${t('comment_placeholder')}" style="margin-top:8px;"></textarea>
    <button class="btn mt-20" data-submit-review="${orderId}" style="padding:8px 16px; font-size:14px;">${t('submit_review')}</button>
  </div>`;
}

async function loadOrders() {
  const wrap = document.getElementById('ordersWrap');
  try {
    const data = await api('/orders/mine', { auth: true });
    if (data.orders.length === 0) {
      wrap.innerHTML = `<div class="card text-center"><p class="muted">${t('no_orders')}</p><a href="/search.html" class="btn mt-20">${t('book_now')}</a></div>`;
      return;
    }
    wrap.innerHTML = `<table class="card">
      <thead><tr><th>#</th><th>${t('quote_title')}</th><th>${t('label_pickup')}</th><th>${t('label_ridedate')}</th><th>$</th><th>${t('driver_portal_title')}</th><th></th></tr></thead>
      <tbody>
        ${data.orders.map((o) => `
          <tr>
            <td>${o.orderNo}</td>
            <td>${serviceTypeLabel(o.serviceType)}</td>
            <td>${o.serviceType === 'hourly' ? (o.pickup + '（' + o.hours + 'hr）') : (o.pickup + ' → ' + (o.dropoff || ''))}</td>
            <td>${o.rideDate} ${o.rideTime}</td>
            <td>${formatPricePlain(o.finalPrice)}</td>
            <td>${statusPill(o.status)}</td>
            <td>
              ${['pending','matched','confirmed'].includes(o.status) ? `<button class="btn outline" data-id="${o.id}" style="padding:6px 12px; font-size:13px;">${t('cancel_order')}</button>` : ''}
              ${o.status === 'completed' && !o.reviewed ? `<button class="btn outline" data-rate="${o.id}" style="padding:6px 12px; font-size:13px;">${t('rate_this_ride')}</button>` : ''}
              ${o.status === 'completed' && o.reviewed ? `<span class="muted" style="font-size:12px;">✓ ${t('already_reviewed')}</span>` : ''}
            </td>
          </tr>`).join('')}
      </tbody>
    </table>
    <div id="reviewFormsWrap"></div>`;

    wrap.querySelectorAll('button[data-id]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!confirm(t('cancel_order') + '?')) return;
        try {
          await api(`/orders/${btn.dataset.id}/cancel`, { method: 'POST', auth: true });
          loadOrders();
        } catch (e) {
          showAlert(e.message);
        }
      });
    });

    wrap.querySelectorAll('button[data-rate]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const container = document.getElementById('reviewFormsWrap');
        container.innerHTML = starPicker(btn.dataset.rate);
        wireReviewForm(btn.dataset.rate);
        document.getElementById(`reviewForm-${btn.dataset.rate}`).scrollIntoView({ behavior: 'smooth' });
      });
    });
  } catch (e) {
    showAlert(e.message);
  }
}

function wireReviewForm(orderId) {
  let selected = 0;
  const stars = document.querySelectorAll(`.star-pick[data-order="${orderId}"]`);
  stars.forEach((star) => {
    star.addEventListener('click', () => {
      selected = Number(star.dataset.value);
      stars.forEach((s) => { s.style.color = Number(s.dataset.value) <= selected ? '#b7893f' : '#ccc'; });
    });
  });
  document.querySelector(`[data-submit-review="${orderId}"]`).addEventListener('click', async () => {
    if (!selected) return showAlert(t('your_rating'));
    const comment = document.querySelector(`[data-comment-for="${orderId}"]`).value.trim();
    try {
      await api(`/orders/${orderId}/review`, { method: 'POST', auth: true, body: { rating: selected, comment } });
      showAlert(t('review_thanks'), 'success');
      loadOrders();
    } catch (e) {
      showAlert(e.message);
    }
  });
}

async function checkVerification() {
  try {
    const data = await api('/auth/me', { auth: true });
    const box = document.getElementById('verifyNotice');
    if (data.user && !data.user.emailVerified) {
      box.innerHTML = `<div class="alert info">${t('email_unverified_notice')} <button class="btn outline" id="resendBtn" style="padding:4px 10px; font-size:12px; margin-left:8px;">${t('resend_verification')}</button></div>`;
      document.getElementById('resendBtn').addEventListener('click', async () => {
        await api('/auth/resend-verification', { method: 'POST', auth: true });
        box.innerHTML = `<div class="alert success">${t('verification_resent')}</div>`;
      });
    }
  } catch (e) { /* ignore */ }
}

document.addEventListener('DOMContentLoaded', () => {
  if (!getToken()) {
    window.location.href = '/login.html';
    return;
  }
  loadOrders();
  checkVerification();
});

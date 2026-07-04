let state = { serviceType: 'hourly', carTypeId: null, carTypes: [] };
let lastQuote = null;

function showAlert(msg, type = 'error') {
  const box = document.getElementById('alertBox');
  box.innerHTML = msg ? `<div class="alert ${type}">${msg}</div>` : '';
}

function initServiceFromQuery() {
  const params = new URLSearchParams(window.location.search);
  const s = params.get('service');
  if (s && ['hourly', 'point_to_point', 'airport'].includes(s)) state.serviceType = s;
  const pickup = params.get('pickup');
  const dropoff = params.get('dropoff');
  const hours = params.get('hours');
  if (pickup) {
    document.getElementById('pickupHourly').value = pickup;
    document.getElementById('pickup').value = pickup;
  }
  if (dropoff) document.getElementById('dropoff').value = dropoff;
  if (hours) document.getElementById('hoursSelect').value = hours;
}

function renderTabs() {
  document.querySelectorAll('#serviceTabs .tab-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.value === state.serviceType);
  });
  document.getElementById('hourlyFields').style.display = state.serviceType === 'hourly' ? 'block' : 'none';
  document.getElementById('ptpFields').style.display = state.serviceType !== 'hourly' ? 'block' : 'none';
}

function renderCarTypes() {
  const wrap = document.getElementById('carTypeOptions');
  wrap.innerHTML = state.carTypes.map((c) => `
    <div class="tag-option ${state.carTypeId === c.id ? 'active' : ''}" data-id="${c.id}">
      <strong>${carTypeLabel(c.id)}</strong>
      <small>${CURRENT_LANG === 'zh-Hant' ? '最多 ' + c.maxPassengers + ' 人' : 'up to ' + c.maxPassengers + ' pax'}</small>
    </div>`).join('');
  wrap.querySelectorAll('.tag-option').forEach((el) => {
    el.addEventListener('click', () => {
      state.carTypeId = el.dataset.id;
      renderCarTypes();
    });
  });
}

async function loadCarTypes() {
  const data = await api('/car-types');
  state.carTypes = data.carTypes;
  state.carTypeId = data.carTypes[0].id;
  renderCarTypes();
}

async function doQuote() {
  showAlert('');
  document.getElementById('priceBox').style.display = 'none';
  document.getElementById('distanceHint').style.display = 'none';

  const payload = { serviceType: state.serviceType, carTypeId: state.carTypeId };
  if (state.serviceType === 'hourly') {
    payload.hours = document.getElementById('hoursSelect').value;
    payload.pickup = document.getElementById('pickupHourly').value;
    if (!payload.pickup) return showAlert(t('label_pickup'));
  } else {
    payload.pickup = document.getElementById('pickup').value;
    payload.dropoff = document.getElementById('dropoff').value;
    if (!payload.pickup || !payload.dropoff) return showAlert(t('label_pickup') + ' / ' + t('label_dropoff'));
    const manual = document.getElementById('manualDistance').value;
    if (manual) payload.manualDistanceKm = manual;
  }
  const promoCode = document.getElementById('promoCode').value.trim();
  if (promoCode) payload.promoCode = promoCode;

  try {
    const result = await api('/quote', { method: 'POST', body: payload });
    if (result.needDistance) {
      document.getElementById('distanceHint').style.display = 'block';
      return showAlert(result.message, 'info');
    }
    lastQuote = { ...result, ...payload };
    document.getElementById('priceBox').style.display = 'block';
    document.getElementById('priceAmount').innerHTML = formatPrice(result.finalPrice);
    let note = result.discount > 0
      ? (CURRENT_LANG === 'zh-Hant' ? `已折抵 ${formatPricePlain(result.discount)}（原價 ${formatPricePlain(result.price)}）` : `Discount applied: ${formatPricePlain(result.discount)} off (was ${formatPricePlain(result.price)})`)
      : t('price_note_default');
    document.getElementById('priceNote').textContent = note;
    if (result.promoError) showAlert(result.promoError, 'error');
  } catch (e) {
    showAlert(e.message);
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  initServiceFromQuery();
  renderTabs();
  await loadCarTypes();

  document.querySelectorAll('#serviceTabs .tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.serviceType = btn.dataset.value;
      renderTabs();
      document.getElementById('priceBox').style.display = 'none';
    });
  });

  document.getElementById('quoteBtn').addEventListener('click', doQuote);

  document.getElementById('bookBtn').addEventListener('click', () => {
    if (!lastQuote) return;
    sessionStorage.setItem('pendingQuote', JSON.stringify(lastQuote));
    window.location.href = '/booking.html';
  });
});

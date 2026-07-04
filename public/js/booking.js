function showAlert(msg, type = 'error') {
  const box = document.getElementById('alertBox');
  box.innerHTML = msg ? `<div class="alert ${type}">${msg}</div>` : '';
}

document.addEventListener('DOMContentLoaded', () => {
  const raw = sessionStorage.getItem('pendingQuote');
  if (!raw) {
    showAlert(t('label_pickup'));
    setTimeout(() => window.location.href = '/search.html', 1500);
    return;
  }
  const quote = JSON.parse(raw);
  document.getElementById('bookingForm').style.display = 'block';

  const carName = carTypeLabel(quote.carTypeId);
  const serviceName = serviceTypeLabel(quote.serviceType);
  let routeText = quote.serviceType === 'hourly'
    ? `${quote.pickup}（${quote.hours}${CURRENT_LANG === 'zh-Hant' ? ' 小時' : ' hr'}）`
    : `${quote.pickup} → ${quote.dropoff}`;
  document.getElementById('summaryBox').innerHTML = `${serviceName}・${carName}<br>${routeText}`;
  document.getElementById('finalPriceDisplay').innerHTML = formatPrice(quote.finalPrice);

  const user = getUser();
  if (user) document.getElementById('contactName').value = user.name;

  document.getElementById('submitBtn').addEventListener('click', async () => {
    showAlert('');
    const payload = {
      serviceType: quote.serviceType,
      carTypeId: quote.carTypeId,
      pickup: quote.pickup,
      dropoff: quote.dropoff || null,
      hours: quote.hours || null,
      manualDistanceKm: quote.manualDistanceKm || null,
      rideDate: document.getElementById('rideDate').value,
      rideTime: document.getElementById('rideTime').value,
      passengers: Number(document.getElementById('passengers').value) || 1,
      contactName: document.getElementById('contactName').value.trim(),
      contactPhone: document.getElementById('contactPhone').value.trim(),
      paymentMethod: document.getElementById('paymentMethod').value,
      note: document.getElementById('note').value.trim(),
      promoCode: quote.promoCode || null,
    };
    if (!payload.rideDate || !payload.rideTime || !payload.contactName || !payload.contactPhone) {
      return showAlert(t('booking_title'));
    }
    try {
      const data = await api('/orders', { method: 'POST', body: payload, auth: !!getToken() });
      sessionStorage.removeItem('pendingQuote');
      document.getElementById('bookingForm').style.display = 'none';
      document.getElementById('successBox').style.display = 'block';
      document.getElementById('orderNoDisplay').textContent = data.order.orderNo;
    } catch (e) {
      showAlert(e.message);
    }
  });
});

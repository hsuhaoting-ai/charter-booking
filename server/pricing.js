const db = require('./db');

function findRouteDistance(pickup, dropoff) {
  const routes = db.get('routes').value();
  const norm = (s) => (s || '').trim();
  const p = norm(pickup), d = norm(dropoff);

  for (const r of routes) {
    if ((r.origin === p && r.destination === d) || (r.origin === d && r.destination === p)) {
      return r.distanceKm;
    }
  }
  for (const r of routes) {
    if ((p.includes(r.origin) || r.origin.includes(p)) && (d.includes(r.destination) || r.destination.includes(d))) {
      return r.distanceKm;
    }
    if ((p.includes(r.destination) || r.destination.includes(p)) && (d.includes(r.origin) || r.origin.includes(d))) {
      return r.distanceKm;
    }
  }
  return null;
}

function calcQuote({ serviceType, carTypeId, pickup, dropoff, hours, manualDistanceKm }) {
  const carType = db.get('carTypes').find({ id: carTypeId }).value();
  if (!carType) throw new Error('無效的車型');

  if (serviceType === 'hourly') {
    const h = Math.max(parseInt(hours || 2, 10), 2);
    const price = carType.hourlyRate * h;
    return { ok: true, price, breakdown: { carType: carType.name, hours: h, hourlyRate: carType.hourlyRate }, hours: h };
  }

  let distanceKm = findRouteDistance(pickup, dropoff);
  let estimated = false;
  if (distanceKm == null) {
    if (manualDistanceKm && Number(manualDistanceKm) > 0) {
      distanceKm = Number(manualDistanceKm);
      estimated = true;
    } else {
      return { ok: false, needDistance: true, message: '找不到此路線的預設距離，請輸入預估里程數（公里）以計算報價。' };
    }
  }
  const price = carType.baseFare + Math.round(distanceKm * carType.perKmRate);
  return {
    ok: true,
    price,
    distanceKm,
    estimated,
    breakdown: { carType: carType.name, baseFare: carType.baseFare, perKmRate: carType.perKmRate, distanceKm },
  };
}

function applyPromo(basePrice, code) {
  if (!code) return { discount: 0, finalPrice: basePrice, promo: null };
  const promo = db.get('promoCodes').find((p) => p.code.toUpperCase() === code.trim().toUpperCase()).value();
  if (!promo || !promo.active) return { discount: 0, finalPrice: basePrice, promo: null, error: '優惠碼無效或已停用' };
  if (promo.expiresAt && new Date(promo.expiresAt) < new Date()) return { discount: 0, finalPrice: basePrice, promo: null, error: '優惠碼已過期' };
  if (promo.usageLimit != null && promo.usedCount >= promo.usageLimit) return { discount: 0, finalPrice: basePrice, promo: null, error: '優惠碼已達使用上限' };

  let discount = 0;
  if (promo.type === 'percent') discount = Math.round(basePrice * (promo.value / 100));
  else discount = promo.value;
  discount = Math.min(discount, basePrice);
  return { discount, finalPrice: basePrice - discount, promo };
}

module.exports = { calcQuote, applyPromo, findRouteDistance };

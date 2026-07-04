const express = require('express');
const { nanoid } = require('nanoid');
const db = require('../db');
const { calcQuote, applyPromo } = require('../pricing');
const { autoMatchDriver } = require('../match');
const { recalcDriverRating } = require('../reviews');
const { authOptional, requireAuth } = require('../middleware/auth');

const router = express.Router();

function genOrderNo() {
  const date = new Date();
  const ymd = date.toISOString().slice(0, 10).replace(/-/g, '');
  return `TP${ymd}${nanoid(6).toUpperCase()}`;
}

router.post('/orders', authOptional, (req, res) => {
  const {
    serviceType, carTypeId, pickup, dropoff, rideDate, rideTime, hours,
    manualDistanceKm, passengers, contactName, contactPhone, paymentMethod,
    promoCode, note,
  } = req.body;

  if (!serviceType || !carTypeId || !pickup || !rideDate || !rideTime || !contactName || !contactPhone || !paymentMethod) {
    return res.status(400).json({ error: '請完整填寫預約資訊' });
  }

  let quote;
  try {
    quote = calcQuote({ serviceType, carTypeId, pickup, dropoff, hours, manualDistanceKm });
  } catch (e) {
    return res.status(400).json({ error: e.message });
  }
  if (!quote.ok) return res.status(400).json(quote);

  let discount = 0, finalPrice = quote.price;
  let appliedPromo = null;
  if (promoCode) {
    const p = applyPromo(quote.price, promoCode);
    if (p.error) return res.status(400).json({ error: p.error });
    discount = p.discount;
    finalPrice = p.finalPrice;
    appliedPromo = p.promo;
  }

  const matchedDriver = autoMatchDriver({ carType: carTypeId, pickup, dropoff, rideDate, rideTime });

  const order = {
    id: nanoid(12),
    orderNo: genOrderNo(),
    userId: req.user ? req.user.id : null,
    serviceType,
    pickup,
    dropoff: dropoff || null,
    rideDate,
    rideTime,
    hours: hours || null,
    carType: carTypeId,
    passengers: passengers || 1,
    basePrice: quote.price,
    discount,
    finalPrice,
    promoCode: appliedPromo ? appliedPromo.code : null,
    paymentMethod,
    status: matchedDriver ? 'matched' : 'pending',
    driverId: matchedDriver ? matchedDriver.id : null,
    contactName,
    contactPhone,
    note: note || null,
    createdAt: new Date().toISOString(),
  };

  db.get('orders').push(order).write();

  if (appliedPromo) {
    db.get('promoCodes').find({ id: appliedPromo.id }).assign({ usedCount: appliedPromo.usedCount + 1 }).write();
  }

  res.json({ order, matched: !!matchedDriver });
});

router.get('/orders/mine', requireAuth, (req, res) => {
  const rows = db.get('orders')
    .filter({ userId: req.user.id })
    .orderBy(['createdAt'], ['desc'])
    .value();
  res.json({ orders: rows });
});

router.get('/orders/lookup', (req, res) => {
  const { orderNo, phone } = req.query;
  if (!orderNo || !phone) return res.status(400).json({ error: '請輸入訂單編號與聯絡電話' });
  const row = db.get('orders').find({ orderNo, contactPhone: phone }).value();
  if (!row) return res.status(404).json({ error: '查無此訂單，請確認訂單編號與電話' });
  res.json({ order: row });
});

router.post('/orders/:id/cancel', requireAuth, (req, res) => {
  const order = db.get('orders').find({ id: req.params.id }).value();
  if (!order) return res.status(404).json({ error: '找不到訂單' });
  if (order.userId !== req.user.id) return res.status(403).json({ error: '無權限操作此訂單' });
  if (['completed', 'cancelled', 'en_route'].includes(order.status)) return res.status(400).json({ error: '此訂單無法取消' });
  db.get('orders').find({ id: order.id }).assign({ status: 'cancelled' }).write();
  res.json({ ok: true });
});

router.post('/orders/:id/review', requireAuth, (req, res) => {
  const order = db.get('orders').find({ id: req.params.id }).value();
  if (!order) return res.status(404).json({ error: '找不到訂單' });
  if (order.userId !== req.user.id) return res.status(403).json({ error: '無權限操作此訂單' });
  if (order.status !== 'completed') return res.status(400).json({ error: '只能評價已完成的行程' });
  if (order.reviewed) return res.status(400).json({ error: '此訂單已經評價過了' });
  if (!order.driverId) return res.status(400).json({ error: '此訂單沒有指派司機，無法評價' });

  const { rating, comment } = req.body;
  const ratingNum = Number(rating);
  if (!ratingNum || ratingNum < 1 || ratingNum > 5) return res.status(400).json({ error: '評分需為 1 到 5 顆星' });

  const review = {
    id: nanoid(10),
    orderId: order.id,
    driverId: order.driverId,
    userId: req.user.id,
    rating: ratingNum,
    comment: (comment || '').trim() || null,
    createdAt: new Date().toISOString(),
  };
  db.get('reviews').push(review).write();
  db.get('orders').find({ id: order.id }).assign({ reviewed: true }).write();
  recalcDriverRating(order.driverId);

  res.json({ review });
});

module.exports = router;

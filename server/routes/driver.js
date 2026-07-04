const express = require('express');
const db = require('../db');
const { autoMatchDriver } = require('../match');
const { requireDriver } = require('../middleware/auth');

const router = express.Router();
router.use(requireDriver);

function myDriverProfile(req) {
  return db.get('drivers').find({ userId: req.user.id }).value();
}

router.get('/me', (req, res) => {
  const driver = myDriverProfile(req);
  if (!driver) return res.status(404).json({ error: '找不到司機資料，請聯繫管理員' });
  res.json({ driver });
});

router.get('/orders', (req, res) => {
  const driver = myDriverProfile(req);
  if (!driver) return res.status(404).json({ error: '找不到司機資料，請聯繫管理員' });
  const orders = db.get('orders')
    .filter({ driverId: driver.id })
    .orderBy(['rideDate', 'rideTime'], ['asc', 'asc'])
    .value();
  res.json({ orders });
});

router.post('/orders/:id/accept', (req, res) => {
  const driver = myDriverProfile(req);
  const order = db.get('orders').find({ id: req.params.id }).value();
  if (!order || !driver || order.driverId !== driver.id) return res.status(404).json({ error: '找不到訂單' });
  if (order.status !== 'matched') return res.status(400).json({ error: '此訂單目前無法接受' });
  db.get('orders').find({ id: order.id }).assign({ status: 'confirmed' }).write();
  res.json({ order: db.get('orders').find({ id: order.id }).value() });
});

router.post('/orders/:id/decline', (req, res) => {
  const driver = myDriverProfile(req);
  const order = db.get('orders').find({ id: req.params.id }).value();
  if (!order || !driver || order.driverId !== driver.id) return res.status(404).json({ error: '找不到訂單' });
  if (order.status !== 'matched') return res.status(400).json({ error: '此訂單目前無法拒絕' });

  const nextDriver = autoMatchDriver({
    carType: order.carType, pickup: order.pickup, dropoff: order.dropoff,
    rideDate: order.rideDate, rideTime: order.rideTime, excludeDriverIds: [driver.id],
  });
  db.get('orders').find({ id: order.id }).assign({
    status: nextDriver ? 'matched' : 'pending',
    driverId: nextDriver ? nextDriver.id : null,
  }).write();
  res.json({ order: db.get('orders').find({ id: order.id }).value() });
});

router.post('/orders/:id/start', (req, res) => {
  const driver = myDriverProfile(req);
  const order = db.get('orders').find({ id: req.params.id }).value();
  if (!order || !driver || order.driverId !== driver.id) return res.status(404).json({ error: '找不到訂單' });
  if (order.status !== 'confirmed') return res.status(400).json({ error: '訂單尚未確認' });
  db.get('orders').find({ id: order.id }).assign({ status: 'en_route' }).write();
  res.json({ order: db.get('orders').find({ id: order.id }).value() });
});

router.post('/orders/:id/complete', (req, res) => {
  const driver = myDriverProfile(req);
  const order = db.get('orders').find({ id: req.params.id }).value();
  if (!order || !driver || order.driverId !== driver.id) return res.status(404).json({ error: '找不到訂單' });
  if (!['confirmed', 'en_route'].includes(order.status)) return res.status(400).json({ error: '訂單狀態不符' });
  db.get('orders').find({ id: order.id }).assign({ status: 'completed' }).write();
  res.json({ order: db.get('orders').find({ id: order.id }).value() });
});

router.get('/reviews', (req, res) => {
  const driver = myDriverProfile(req);
  if (!driver) return res.status(404).json({ error: '找不到司機資料，請聯繫管理員' });
  const reviews = db.get('reviews')
    .filter({ driverId: driver.id })
    .orderBy(['createdAt'], ['desc'])
    .value();
  res.json({ reviews, averageRating: driver.rating });
});

module.exports = router;

const express = require('express');
const bcrypt = require('bcryptjs');
const { nanoid } = require('nanoid');
const db = require('../db');
const { requireAdmin } = require('../middleware/auth');

const router = express.Router();
router.use(requireAdmin);

// Orders
router.get('/orders', (req, res) => {
  const drivers = db.get('drivers').value();
  const orders = db.get('orders').orderBy(['createdAt'], ['desc']).value().map((o) => {
    const driver = drivers.find((d) => d.id === o.driverId);
    return { ...o, driverName: driver ? driver.name : null, driverPhone: driver ? driver.phone : null, plateNumber: driver ? driver.plateNumber : null };
  });
  res.json({ orders });
});

router.patch('/orders/:id', (req, res) => {
  const order = db.get('orders').find({ id: req.params.id }).value();
  if (!order) return res.status(404).json({ error: '找不到訂單' });
  const { status, driverId } = req.body;
  const patch = {};
  if (status !== undefined) patch.status = status;
  if (driverId !== undefined) patch.driverId = driverId;
  db.get('orders').find({ id: order.id }).assign(patch).write();
  res.json({ order: db.get('orders').find({ id: order.id }).value() });
});

// Drivers
router.get('/drivers', (req, res) => {
  res.json({ drivers: db.get('drivers').value() });
});

router.post('/drivers', (req, res) => {
  const { name, phone, carType, carModel, plateNumber, serviceArea } = req.body;
  if (!name || !carType) return res.status(400).json({ error: '請填寫司機姓名與車型' });
  const driver = { id: nanoid(10), userId: null, name, phone: phone || null, carType, carModel: carModel || null, plateNumber: plateNumber || null, serviceArea: serviceArea || null, status: 'active', rating: 5.0 };
  db.get('drivers').push(driver).write();
  res.json({ driver });
});

router.patch('/drivers/:id', (req, res) => {
  const d = db.get('drivers').find({ id: req.params.id }).value();
  if (!d) return res.status(404).json({ error: '找不到司機' });
  const { name, phone, carType, carModel, plateNumber, status, serviceArea } = req.body;
  const patch = {};
  if (name !== undefined) patch.name = name;
  if (phone !== undefined) patch.phone = phone;
  if (carType !== undefined) patch.carType = carType;
  if (carModel !== undefined) patch.carModel = carModel;
  if (plateNumber !== undefined) patch.plateNumber = plateNumber;
  if (status !== undefined) patch.status = status;
  if (serviceArea !== undefined) patch.serviceArea = serviceArea;
  db.get('drivers').find({ id: d.id }).assign(patch).write();
  res.json({ driver: db.get('drivers').find({ id: d.id }).value() });
});

// Driver recruitment applications
router.get('/driver-applications', (req, res) => {
  res.json({ applications: db.get('driverApplications').orderBy(['createdAt'], ['desc']).value() });
});

router.post('/driver-applications/:id/approve', (req, res) => {
  const app = db.get('driverApplications').find({ id: req.params.id }).value();
  if (!app) return res.status(404).json({ error: '找不到申請資料' });
  if (app.status !== 'pending') return res.status(400).json({ error: '此申請已處理過' });

  const existingUser = db.get('users').find({ email: app.email.toLowerCase() }).value();
  if (existingUser) return res.status(400).json({ error: '此 email 已被使用，請先於會員系統確認' });

  const tempPassword = nanoid(8);
  const newUser = {
    id: nanoid(10),
    name: app.name,
    email: app.email.toLowerCase(),
    phone: app.phone,
    passwordHash: bcrypt.hashSync(tempPassword, 10),
    role: 'driver',
    referralCode: null,
    createdAt: new Date().toISOString(),
  };
  db.get('users').push(newUser).write();

  const driver = {
    id: nanoid(10),
    userId: newUser.id,
    name: app.name,
    phone: app.phone,
    carType: app.carType,
    carModel: app.carModel,
    plateNumber: app.plateNumber,
    serviceArea: app.city,
    status: 'active',
    rating: 5.0,
  };
  db.get('drivers').push(driver).write();

  db.get('driverApplications').find({ id: app.id }).assign({ status: 'approved' }).write();

  res.json({ driver, loginEmail: newUser.email, tempPassword });
});

router.post('/driver-applications/:id/reject', (req, res) => {
  const app = db.get('driverApplications').find({ id: req.params.id }).value();
  if (!app) return res.status(404).json({ error: '找不到申請資料' });
  db.get('driverApplications').find({ id: app.id }).assign({ status: 'rejected' }).write();
  res.json({ ok: true });
});

// Promo codes
router.get('/promo-codes', (req, res) => {
  res.json({ promoCodes: db.get('promoCodes').value() });
});

router.post('/promo-codes', (req, res) => {
  const { code, type, value, expiresAt, usageLimit } = req.body;
  if (!code || !type || value == null) return res.status(400).json({ error: '請填寫完整優惠碼資訊' });
  const codeNorm = code.trim().toUpperCase();
  const exists = db.get('promoCodes').find((p) => p.code === codeNorm).value();
  if (exists) return res.status(400).json({ error: '優惠碼已存在' });
  const promo = { id: nanoid(10), code: codeNorm, type, value: Number(value), active: true, expiresAt: expiresAt || null, usageLimit: usageLimit || null, usedCount: 0 };
  db.get('promoCodes').push(promo).write();
  res.json({ promoCode: promo });
});

router.patch('/promo-codes/:id', (req, res) => {
  const p = db.get('promoCodes').find({ id: req.params.id }).value();
  if (!p) return res.status(404).json({ error: '找不到優惠碼' });
  const { active } = req.body;
  db.get('promoCodes').find({ id: p.id }).assign({ active: !!active }).write();
  res.json({ promoCode: db.get('promoCodes').find({ id: p.id }).value() });
});

// Car types / pricing config
router.get('/car-types', (req, res) => {
  res.json({ carTypes: db.get('carTypes').value() });
});

router.patch('/car-types/:id', (req, res) => {
  const c = db.get('carTypes').find({ id: req.params.id }).value();
  if (!c) return res.status(404).json({ error: '找不到車型' });
  const { hourlyRate, baseFare, perKmRate } = req.body;
  const patch = {};
  if (hourlyRate !== undefined) patch.hourlyRate = Number(hourlyRate);
  if (baseFare !== undefined) patch.baseFare = Number(baseFare);
  if (perKmRate !== undefined) patch.perKmRate = Number(perKmRate);
  db.get('carTypes').find({ id: c.id }).assign(patch).write();
  res.json({ carType: db.get('carTypes').find({ id: c.id }).value() });
});

// Reviews (read-only oversight)
router.get('/reviews', (req, res) => {
  const drivers = db.get('drivers').value();
  const reviews = db.get('reviews').orderBy(['createdAt'], ['desc']).value().map((r) => {
    const driver = drivers.find((d) => d.id === r.driverId);
    return { ...r, driverName: driver ? driver.name : null };
  });
  res.json({ reviews });
});

// Dashboard summary
router.get('/summary', (req, res) => {
  const orders = db.get('orders').value();
  const totalOrders = orders.length;
  const pending = orders.filter((o) => o.status === 'pending').length;
  const revenue = orders.filter((o) => o.status !== 'cancelled').reduce((sum, o) => sum + o.finalPrice, 0);
  const drivers = db.get('drivers').size().value();
  const pendingApplications = db.get('driverApplications').filter({ status: 'pending' }).size().value();
  res.json({ totalOrders, pending, revenue, drivers, pendingApplications });
});

module.exports = router;

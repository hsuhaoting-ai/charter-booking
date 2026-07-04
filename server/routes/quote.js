const express = require('express');
const db = require('../db');
const { calcQuote, applyPromo } = require('../pricing');

const router = express.Router();

router.get('/car-types', (req, res) => {
  res.json({ carTypes: db.get('carTypes').value() });
});

router.post('/quote', (req, res) => {
  const { serviceType, carTypeId, pickup, dropoff, hours, manualDistanceKm, promoCode } = req.body;
  if (!serviceType || !carTypeId) return res.status(400).json({ error: '請選擇服務類型與車型' });
  try {
    const result = calcQuote({ serviceType, carTypeId, pickup, dropoff, hours, manualDistanceKm });
    if (!result.ok) return res.status(200).json(result);
    let discount = 0, finalPrice = result.price, promoError = null;
    if (promoCode) {
      const p = applyPromo(result.price, promoCode);
      discount = p.discount;
      finalPrice = p.finalPrice;
      promoError = p.error || null;
    }
    res.json({ ...result, discount, finalPrice, promoError });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

module.exports = router;

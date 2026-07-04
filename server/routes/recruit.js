const express = require('express');
const { nanoid } = require('nanoid');
const db = require('../db');

const router = express.Router();

router.post('/driver-applications', (req, res) => {
  const { name, phone, email, city, carType, carModel, plateNumber, licenseNumber, experienceYears, note } = req.body;
  if (!name || !phone || !email || !city || !carType) {
    return res.status(400).json({ error: '請填寫姓名、電話、Email、服務地區與車型' });
  }
  const application = {
    id: nanoid(10),
    name, phone, email, city, carType,
    carModel: carModel || null,
    plateNumber: plateNumber || null,
    licenseNumber: licenseNumber || null,
    experienceYears: experienceYears || null,
    note: note || null,
    status: 'pending',
    createdAt: new Date().toISOString(),
  };
  db.get('driverApplications').push(application).write();
  res.json({ application });
});

module.exports = router;

const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { nanoid } = require('nanoid');
const db = require('../db');
const { JWT_SECRET, requireAuth } = require('../middleware/auth');

const router = express.Router();

router.post('/register', (req, res) => {
  const { name, email, phone, password, referralCode } = req.body;
  if (!name || !email || !password) return res.status(400).json({ error: '請填寫姓名、email、密碼' });
  const emailNorm = email.trim().toLowerCase();
  const exists = db.get('users').find({ email: emailNorm }).value();
  if (exists) return res.status(400).json({ error: '此 email 已被註冊' });

  const newUser = {
    id: nanoid(10),
    name,
    email: emailNorm,
    phone: phone || null,
    passwordHash: bcrypt.hashSync(password, 10),
    role: 'customer',
    referralCode: referralCode || null,
    createdAt: new Date().toISOString(),
  };
  db.get('users').push(newUser).write();

  const userPayload = { id: newUser.id, name: newUser.name, email: newUser.email, role: newUser.role };
  const token = jwt.sign(userPayload, JWT_SECRET, { expiresIn: '7d' });
  res.json({ token, user: userPayload });
});

router.post('/login', (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: '請輸入 email 與密碼' });
  const row = db.get('users').find({ email: email.trim().toLowerCase() }).value();
  if (!row || !bcrypt.compareSync(password, row.passwordHash)) return res.status(401).json({ error: '帳號或密碼錯誤' });
  const userPayload = { id: row.id, name: row.name, email: row.email, role: row.role };
  const token = jwt.sign(userPayload, JWT_SECRET, { expiresIn: '7d' });
  res.json({ token, user: userPayload });
});

router.get('/me', requireAuth, (req, res) => {
  const row = db.get('users').find({ id: req.user.id }).value();
  if (!row) return res.status(404).json({ error: '找不到使用者' });
  res.json({ user: { id: row.id, name: row.name, email: row.email, phone: row.phone, role: row.role } });
});

module.exports = router;

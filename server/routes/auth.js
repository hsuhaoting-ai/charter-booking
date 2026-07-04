const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { nanoid } = require('nanoid');
const db = require('../db');
const { sendEmail } = require('../email');
const { JWT_SECRET, requireAuth } = require('../middleware/auth');

const router = express.Router();
const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
const OTP_REQUIRED_ROLES = ['admin', 'driver'];

function issueToken(user) {
  const payload = { id: user.id, name: user.name, email: user.email, role: user.role };
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });
}

function baseUrl(req) {
  return `${req.protocol}://${req.get('host')}`;
}

router.post('/register', async (req, res) => {
  const { name, email, phone, password, referralCode } = req.body;
  if (!name || !email || !password) return res.status(400).json({ error: '請填寫姓名、email、密碼' });
  const emailNorm = email.trim().toLowerCase();
  const exists = db.get('users').find({ email: emailNorm }).value();
  if (exists) return res.status(400).json({ error: '此 email 已被註冊' });

  const verifyToken = nanoid(32);
  const newUser = {
    id: nanoid(10),
    name,
    email: emailNorm,
    phone: phone || null,
    passwordHash: bcrypt.hashSync(password, 10),
    role: 'customer',
    referralCode: referralCode || null,
    emailVerified: false,
    verifyToken,
    createdAt: new Date().toISOString(),
  };
  db.get('users').push(newUser).write();

  const link = `${baseUrl(req)}/verify-email.html?token=${verifyToken}`;
  sendEmail({
    to: newUser.email,
    subject: '請驗證您的逸程 EasyGo 帳號 Email',
    html: `<p>您好 ${name}，</p><p>感謝您註冊逸程 EasyGo。請點擊以下連結完成 Email 驗證：</p><p><a href="${link}">${link}</a></p><p>如果不是您本人操作，請忽略此信。</p>`,
  }).catch(() => {});

  const userPayload = { id: newUser.id, name: newUser.name, email: newUser.email, role: newUser.role };
  const token = issueToken(userPayload);
  res.json({ token, user: userPayload, emailVerificationSent: true });
});

router.get('/verify-email', (req, res) => {
  const { token } = req.query;
  if (!token) return res.status(400).json({ error: '缺少驗證碼' });
  const user = db.get('users').find({ verifyToken: token }).value();
  if (!user) return res.status(400).json({ error: '驗證連結無效或已使用過' });
  db.get('users').find({ id: user.id }).assign({ emailVerified: true, verifyToken: null }).write();
  res.json({ ok: true });
});

router.post('/resend-verification', requireAuth, async (req, res) => {
  const user = db.get('users').find({ id: req.user.id }).value();
  if (!user) return res.status(404).json({ error: '找不到使用者' });
  if (user.emailVerified) return res.status(400).json({ error: '此帳號已完成驗證' });
  const verifyToken = nanoid(32);
  db.get('users').find({ id: user.id }).assign({ verifyToken }).write();
  const link = `${baseUrl(req)}/verify-email.html?token=${verifyToken}`;
  await sendEmail({
    to: user.email,
    subject: '請驗證您的逸程 EasyGo 帳號 Email',
    html: `<p>請點擊以下連結完成 Email 驗證：</p><p><a href="${link}">${link}</a></p>`,
  });
  res.json({ ok: true });
});

router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: '請輸入 email 與密碼' });
  const row = db.get('users').find({ email: email.trim().toLowerCase() }).value();
  if (!row || !bcrypt.compareSync(password, row.passwordHash)) return res.status(401).json({ error: '帳號或密碼錯誤' });

  if (OTP_REQUIRED_ROLES.includes(row.role)) {
    // Invalidate previous OTPs for this user, then issue a fresh one
    db.get('otps').remove({ userId: row.id }).write();
    const code = String(Math.floor(100000 + Math.random() * 900000));
    const otp = { id: nanoid(12), userId: row.id, code, expiresAt: new Date(Date.now() + OTP_TTL_MS).toISOString(), attempts: 0 };
    db.get('otps').push(otp).write();
    await sendEmail({
      to: row.email,
      subject: '您的逸程 EasyGo 登入驗證碼',
      html: `<p>您的登入驗證碼為：</p><h2>${code}</h2><p>驗證碼 10 分鐘內有效。如果不是您本人嘗試登入，請盡快變更密碼。</p>`,
    });
    const maskedEmail = row.email.replace(/^(.{2}).+(@.+)$/, '$1***$2');
    return res.json({ requireOtp: true, otpId: otp.id, maskedEmail });
  }

  const userPayload = { id: row.id, name: row.name, email: row.email, role: row.role };
  const token = issueToken(userPayload);
  res.json({ token, user: userPayload });
});

router.post('/verify-otp', (req, res) => {
  const { otpId, code } = req.body;
  if (!otpId || !code) return res.status(400).json({ error: '請輸入驗證碼' });
  const otp = db.get('otps').find({ id: otpId }).value();
  if (!otp) return res.status(400).json({ error: '驗證碼已失效，請重新登入' });
  if (new Date(otp.expiresAt) < new Date()) {
    db.get('otps').remove({ id: otpId }).write();
    return res.status(400).json({ error: '驗證碼已過期，請重新登入' });
  }
  if (otp.attempts >= 5) {
    db.get('otps').remove({ id: otpId }).write();
    return res.status(400).json({ error: '嘗試次數過多，請重新登入' });
  }
  if (otp.code !== String(code).trim()) {
    db.get('otps').find({ id: otpId }).assign({ attempts: otp.attempts + 1 }).write();
    return res.status(400).json({ error: '驗證碼不正確' });
  }

  db.get('otps').remove({ id: otpId }).write();
  const row = db.get('users').find({ id: otp.userId }).value();
  if (!row) return res.status(404).json({ error: '找不到使用者' });
  const userPayload = { id: row.id, name: row.name, email: row.email, role: row.role };
  const token = issueToken(userPayload);
  res.json({ token, user: userPayload });
});

router.get('/me', requireAuth, (req, res) => {
  const row = db.get('users').find({ id: req.user.id }).value();
  if (!row) return res.status(404).json({ error: '找不到使用者' });
  res.json({ user: { id: row.id, name: row.name, email: row.email, phone: row.phone, role: row.role, emailVerified: !!row.emailVerified } });
});

router.post('/change-password', requireAuth, (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword) return res.status(400).json({ error: '請輸入目前密碼與新密碼' });
  if (newPassword.length < 8) return res.status(400).json({ error: '新密碼至少需要 8 個字元' });

  const row = db.get('users').find({ id: req.user.id }).value();
  if (!row) return res.status(404).json({ error: '找不到使用者' });
  if (!bcrypt.compareSync(currentPassword, row.passwordHash)) return res.status(401).json({ error: '目前密碼不正確' });

  const newHash = bcrypt.hashSync(newPassword, 10);
  db.get('users').find({ id: row.id }).assign({ passwordHash: newHash }).write();
  res.json({ ok: true });
});

module.exports = router;

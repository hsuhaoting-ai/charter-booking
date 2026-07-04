async function sendEmail({ to, subject, html }) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.log(`[email:SKIPPED - no RESEND_API_KEY set] to=${to} subject="${subject}"\n${html}`);
    return { skipped: true };
  }
  const from = process.env.RESEND_FROM || 'EasyGo <onboarding@resend.dev>';
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to, subject, html }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      console.error('[email] send failed', res.status, text);
      return { ok: false };
    }
    return { ok: true };
  } catch (e) {
    console.error('[email] send error', e.message);
    return { ok: false };
  }
}

module.exports = { sendEmail };

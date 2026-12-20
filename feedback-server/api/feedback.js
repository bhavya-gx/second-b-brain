'use strict';
/* Second B Brain feedback inbox for Vercel, backed by a private Vercel Blob store.
   It accepts short written feedback from the app and stores each message as one private file.
   It stores no address, cookie or device details: only what the person typed. */
const { put } = require('@vercel/blob');
const crypto = require('crypto');

const ORIGINS = (process.env.ALLOWED_ORIGINS || 'https://bhavya-gx.github.io').split(',').map(s => s.trim()).filter(Boolean);
const MOODS = ['up', 'down', 'idea', ''];
const clip = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, n);

module.exports = async function handler(req, res) {
  const origin = req.headers.origin || '';
  if (ORIGINS.includes('*')) res.setHeader('Access-Control-Allow-Origin', '*');
  else if (ORIGINS.includes(origin)) res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' });
  if (!ORIGINS.includes('*') && !ORIGINS.includes(origin)) return res.status(403).json({ error: 'Not allowed from here.' });
  try {
    let body; try { body = req.body; } catch (_) { body = null; }
    if (!body || typeof body !== 'object') return res.status(400).json({ error: 'Invalid request.' });
    if (body.website) return res.status(200).json({ ok: true }); /* filled only by bots */
    const text = clip(body.text, 2000);
    if (text.length < 3) return res.status(400).json({ error: 'Write a little more.' });
    const now = new Date();
    const item = { at: now.toISOString(), text, mood: MOODS.includes(body.mood) ? body.mood : '', contact: clip(body.contact, 200), version: clip(body.version, 20), where: clip(body.where, 20) };
    await put(`feedback/${now.toISOString().slice(0, 10)}/${now.getTime()}-${crypto.randomBytes(4).toString('hex')}.json`, JSON.stringify(item), { access: 'private', addRandomSuffix: false, contentType: 'application/json' });
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error('Feedback failed:', (e.constructor && e.constructor.name) || e.name);
    return res.status(503).json({ error: 'Could not save that right now.' });
  }
};

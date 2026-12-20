'use strict';
/* Second B Brain sync endpoint for Vercel, backed by Vercel Blob.
   It stores one encrypted blob per sync id. It never sees a sync code or any readable data:
   the app encrypts everything in the browser and only sends scrambled text. */
const { get, put } = require('@vercel/blob');

const ORIGINS = (process.env.ALLOWED_ORIGINS || 'https://bhavya-gx.github.io').split(',').map(s => s.trim()).filter(Boolean);
const MAX_BYTES = 3000000;
const path = id => `sbb/${id}.json`;

function cors(req, res) {
  const origin = req.headers.origin || '';
  if (ORIGINS.includes(origin) || ORIGINS.includes('*')) res.setHeader('Access-Control-Allow-Origin', ORIGINS.includes('*') ? '*' : origin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 'no-store');
}
async function read(id) {
  const item = await get(path(id), { access: 'private', useCache: false });
  if (!item) return null;
  return { value: await new Response(item.stream).json(), etag: item.blob.etag.replace(/^W\//, '') };
}
const contention = e => /PreconditionFailed|AlreadyExists/.test((e.constructor && e.constructor.name) || e.name || '') || /ETag mismatch|blob already exists/i.test(e.message || '') || [409, 412].includes(e.status);

module.exports = async function handler(req, res) {
  cors(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  try {
    if (req.method === 'GET') {
      const id = String((req.query && req.query.id) || '');
      if (!/^[0-9a-f]{32}$/.test(id)) return res.status(400).json({ error: 'Invalid id.' });
      const cur = await read(id);
      return res.status(200).json({ data: cur ? cur.value.data : null, version: cur ? cur.etag : null });
    }
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' });
    const body = req.body || {}, id = String(body.id || ''), data = body.data;
    if (!/^[0-9a-f]{32}$/.test(id)) return res.status(400).json({ error: 'Invalid id.' });
    if (typeof data !== 'string' || !/^[A-Za-z0-9+/=]+$/.test(data) || data.length > MAX_BYTES) return res.status(400).json({ error: 'Invalid or oversized data.' });
    const cur = await read(id);
    /* The app sends the version it last read. If someone else saved in between, it must read and merge again. */
    if ((cur ? cur.etag : null) !== (body.version || null)) return res.status(409).json({ error: 'Changed since last read.' });
    try {
      await put(path(id), JSON.stringify({ data, savedAt: new Date().toISOString() }), { access: 'private', addRandomSuffix: false, allowOverwrite: !!cur, contentType: 'application/json', ...(cur ? { ifMatch: cur.etag } : {}) });
    } catch (e) { if (contention(e)) return res.status(409).json({ error: 'Changed since last read.' }); throw e; }
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error('Sync failed:', (e.constructor && e.constructor.name) || e.name);
    return res.status(503).json({ error: 'Sync is temporarily unavailable.' });
  }
};

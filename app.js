/* Second B Brain: a deep focus timer, heat maps of your work, and a research reading space.
   Everything is saved in this browser only. There is no account and no server. */
'use strict';
const { pad, iso, today, addDays, weekStart, hm, clock } = Core;
const KEY = 'sbb.v1';
const VERSION = '1.5.0';
const WHATS_NEW = 'Tabs at the bottom, month and year views, weekly goals, a shareable recap and feedback without an account.';
/* Where in-app feedback is sent (see feedback-server/). Leave empty to send people to GitHub issues instead. */
const FEEDBACK_API = 'https://second-b-brain-feedback.vercel.app/api/feedback';
const FEEDBACK_URL = 'https://github.com/bhavya-gx/second-b-brain/issues/new';
/* Optional anonymous visit counter (GoatCounter: no cookies, counts page opens only, never your sessions or notes).
   Leave empty to count nothing. Set it to your GoatCounter code to switch it on. */
const COUNTER_CODE = '';
/* Sync between devices is optional and self-hosted: each person runs their own small sync server
   (see sync-server/README.md) and enters its address in Settings. Until they do, the app never talks to a server.
   DEFAULT_SYNC_URL can pre-fill an address for everyone using this copy of the app; leave it empty for none. */
const DEFAULT_SYNC_URL = '';
const SYNC_GUIDE = 'https://github.com/bhavya-gx/second-b-brain/tree/main/sync-server#readme';
const $ = (s, el) => (el || document).querySelector(s);
const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const shortDate = d => { const x = new Date(d + 'T12:00:00'); return x.getDate() + ' ' + MONTHS[x.getMonth()]; };
const longDate = d => { const x = new Date(d + 'T12:00:00'); return DAYS[x.getDay()] + ' ' + x.getDate() + ' ' + MONTHS[x.getMonth()]; };
const nowHM = () => { const d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };

const PALETTE = ['#4a6fd8', '#12a594', '#e0528c', '#7a5cd6', '#e08a2e', '#3aa0d8', '#c2569b', '#5a9a3c'];
const DEFAULT_CATEGORIES = [
  { id: 'learn', name: 'learn', color: '#4a6fd8' },
  { id: 'build', name: 'build', color: '#12a594' },
  { id: 'create', name: 'create', color: '#e0528c' },
  { id: 'research', name: 'research', color: '#7a5cd6' },
  { id: 'read', name: 'read', color: '#e08a2e' }
];
const STATUSES = ['Not started', 'Pass 1', 'Pass 2', 'Pass 3', 'Finished', 'Dropped'];
const PROMPTS = [
  ['claim', 'In one sentence, what do they claim is true?'],
  ['problem', 'What problem are they solving, and why does it matter?'],
  ['evidence', 'What is the strongest evidence? Keep one figure or number.'],
  ['assumptions', 'What do they assume that might not hold?'],
  ['challenge', 'What would you question or test yourself?'],
  ['use', 'What will you use or cite from this paper?']
];
/* A small starter library so Randomise has something to pick from. Delete or replace them freely. */
const STARTER_PAPERS = [
  { title: 'How to Read a Paper', authors: 'Keshav, S.', year: 2007, topic: 'Reading research', venue: 'ACM SIGCOMM Computer Communication Review, 37(3).', link: 'https://doi.org/10.1145/1273445.1273458' },
  { title: 'Attention Is All You Need', authors: 'Vaswani, A., et al.', year: 2017, topic: 'Machine learning', venue: 'arXiv:1706.03762.', link: 'https://arxiv.org/abs/1706.03762' },
  { title: 'Computing Machinery and Intelligence', authors: 'Turing, A. M.', year: 1950, topic: 'Artificial intelligence', venue: 'Mind, 59(236).', link: 'https://doi.org/10.1093/mind/LIX.236.433' },
  { title: 'A Mathematical Theory of Communication', authors: 'Shannon, C. E.', year: 1948, topic: 'Information theory', venue: 'Bell System Technical Journal, 27(3).', link: 'https://doi.org/10.1002/j.1538-7305.1948.tb01338.x' },
  { title: 'The Case for Energy-Proportional Computing', authors: 'Barroso, L. A., & Hölzle, U.', year: 2007, topic: 'Sustainable computing', venue: 'IEEE Computer, 40(12).', link: 'https://doi.org/10.1109/MC.2007.443' }
];

/* ── state ─────────────────────────────────────────────────── */
function freshState() {
  return {
    v: 1, onboarded: false, tab: 'focus', weekStartsOn: 1, weekOffset: 0, filter: 'all',
    categories: DEFAULT_CATEGORIES.map(c => Object.assign({}, c)),
    sessions: [],
    timer: { running: false, startedAt: 0, accumulated: 0, began: 0, cat: 'learn', target: 0, paperId: '' },
    papers: STARTER_PAPERS.map((p, i) => Object.assign({ id: 'starter' + i, status: 'Not started', answers: {}, notes: [], addedAt: Date.now() }, p)),
    paperId: 'starter0', prompt: 0, drafts: {},
    visits: 0, installDismissed: false, sample: false, lite: 'auto', deleted: {}, catsAt: 0, sync: { url: '', code: '', last: 0 }, period: 'week', seenVersion: '', firstUse: 0, lastBackup: 0, backupSnooze: 0, asked: false
  };
}
function normalise(s) {
  const base = freshState();
  for (const k of Object.keys(base)) if (!(k in s)) s[k] = base[k];
  s.timer = Object.assign(base.timer, s.timer || {});
  s.papers.forEach(p => { p.answers = p.answers || {}; p.notes = p.notes || []; p.status = STATUSES.includes(p.status) ? p.status : 'Not started'; });
  if (!s.categories.length) s.categories = base.categories;
  s.drafts = s.drafts || {};
  s.deleted = s.deleted && typeof s.deleted === 'object' ? s.deleted : {};
  s.sync = Object.assign({ url: '', code: '', last: 0 }, s.sync || {});
  return s;
}
let S;
let storageOK = true;
function load() {
  try { const raw = localStorage.getItem(KEY); if (raw) { const v = JSON.parse(raw); if (Core.validState(v)) return normalise(v); } } catch (_) {}
  return freshState();
}
/* Every session and paper carries `u`, the time it last changed, and removed ones leave a dated entry in S.deleted.
   That is what lets two devices merge their histories without losing or resurrecting anything. */
let snap = null, snapCats = '';
function stamp() {
  const now = Date.now(), next = {};
  for (const kind of ['sessions', 'papers']) for (const x of S[kind]) {
    const u = x.u || 0; delete x.u; const j = JSON.stringify(x), k = kind[0] + x.id; x.u = u; next[k] = j;
    if (snap && snap[k] !== j) x.u = now;
    if (S.deleted[k] && x.u > S.deleted[k]) delete S.deleted[k];
  }
  if (snap) for (const k in snap) if (!(k in next)) S.deleted[k] = now;
  const cats = JSON.stringify(S.categories);
  if (snap && cats !== snapCats) S.catsAt = now;
  snap = next; snapCats = cats;
}
function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); storageOK = true; }
  catch (_) { if (storageOK) toast('Could not save in this browser. Export a backup from Settings.'); storageOK = false; }
}
function save() { stamp(); persist(); queueSync(); }
const CAT = id => S.categories.find(c => c.id === id) || { id: '', name: 'other', color: '#8a8f9c' };
const catOptions = sel => S.categories.map(c => `<option value="${esc(c.id)}" ${c.id === sel ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
const paper = id => S.papers.find(p => p.id === id);
const currentPaper = () => paper(S.paperId) || S.papers[0] || null;
const paperMs = id => S.sessions.reduce((n, x) => n + (x.paperId === id ? x.ms : 0), 0);

/* ── small UI helpers ──────────────────────────────────────── */
let toastTimer;
let toastUndo = null;
function toast(msg, undo) {
  const t = $('#toast'); toastUndo = undo || null;
  t.textContent = msg; t.classList.toggle('has-undo', !!undo);
  if (undo) { const b = document.createElement('button'); b.type = 'button'; b.className = 'textbtn'; b.dataset.act = 'undo'; b.textContent = 'Undo'; t.append(' ', b); }
  t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.classList.remove('on'); toastUndo = null; }, undo ? 7000 : 2600);
}
function dialog(html, onOpen) {
  const d = document.createElement('dialog');
  d.innerHTML = `<div class="dlg">${html}</div>`; document.body.appendChild(d);
  d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
  d.addEventListener('close', () => d.remove());
  d.showModal();
  if (onOpen) onOpen(d);
  return d;
}
function download(name, text) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* ── timer ─────────────────────────────────────────────────── */
const timerMs = () => S.timer.accumulated + (S.timer.running ? Date.now() - S.timer.startedAt : 0);
const timerActive = () => S.timer.running || S.timer.accumulated > 0;
let audioCtx = null;
function chime() {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    [[660, 0], [880, 0.18], [1320, 0.36]].forEach(([f, at]) => {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain(), t0 = audioCtx.currentTime + at;
      o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.18, t0 + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.55);
      o.connect(g); g.connect(audioCtx.destination); o.start(t0); o.stop(t0 + 0.6);
    });
  } catch (_) {}
}
/* Called once when a session passes its ring target: a chime, a buzz, and a notification if you allowed them. */
function targetReached() {
  const t = S.timer, text = t.target + ' minutes of ' + CAT(t.cat).name + ' done. Keep going or finish.';
  chime();
  try { if (navigator.vibrate && navigator.userActivation && navigator.userActivation.hasBeenActive) navigator.vibrate([200, 100, 200]); } catch (_) {}
  toast('Target reached. Keep going or finish.');
  try {
    if ('Notification' in window && Notification.permission === 'granted' && document.hidden) {
      const opts = { body: text, icon: 'icons/icon-192.png', tag: 'sbb-target' };
      if (navigator.serviceWorker && navigator.serviceWorker.controller) navigator.serviceWorker.ready.then(r => r.showNotification('Target reached', opts)).catch(() => {});
      else new Notification('Target reached', opts);
    }
  } catch (_) {}
}
function startFocus(cat, paperId) {
  const t = S.timer;
  try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); if (audioCtx.state === 'suspended') audioCtx.resume(); } catch (_) {}
  if (timerActive()) {
    if (!t.running) { t.running = true; t.startedAt = Date.now(); }
  } else {
    S.timer = { running: true, startedAt: Date.now(), accumulated: 0, began: Date.now(), cat: cat || t.cat || S.categories[0].id, target: t.target || 0, paperId: paperId || '' };
  }
  S.tab = 'focus'; save(); render(); window.scrollTo(0, 0);
}
function pauseFocus() { const t = S.timer; if (!t.running) return; t.accumulated += Date.now() - t.startedAt; t.running = false; save(); render(); }
function resetTimer() { S.timer = { running: false, startedAt: 0, accumulated: 0, began: 0, cat: S.timer.cat, target: S.timer.target, paperId: '' }; }
function finishFocus() {
  const t = S.timer, ms = timerMs();
  if (ms < 60000) {
    if (!confirm('This session is under a minute, so it will not be saved. Stop the timer?')) return;
    resetTimer(); save(); render(); return;
  }
  if (t.running) { t.accumulated = ms; t.running = false; save(); }
  const p = paper(t.paperId);
  dialog(`<h2>Session done</h2><p class="lead">${hm(ms)} of ${esc(CAT(t.cat).name)}${p ? ' · ' + esc(p.title) : ''}</p>
    <form id="finishForm"><label class="f"><span>What did you work on? (optional)</span><input id="finishNote" maxlength="300" autocomplete="off" placeholder="e.g. drafted chapter 2"></label>
    <div class="foot"><button class="btn" type="button" data-close>Keep going</button><button class="btn dark" type="submit">Save session</button></div></form>`, d => {
    $('form', d).onsubmit = e => {
      e.preventDefault();
      const began = new Date(t.began || Date.now() - ms);
      S.sessions.push({ id: uid(), date: iso(began), start: pad(began.getHours()) + ':' + pad(began.getMinutes()), end: nowHM(), ms: Math.round(ms), cat: t.cat, note: $('#finishNote', d).value.trim(), paperId: t.paperId || '' });
      resetTimer(); save(); d.close(); render(); toast('Saved ' + hm(ms) + '. Nice work.');
    };
  });
}
function tick() {
  const el = $('#clock');
  if (el) {
    const ms = timerMs(), t = S.timer;
    el.textContent = clock(ms);
    const ring = $('#focusRing');
    if (ring) ring.style.setProperty('--ring-progress', (t.target ? Math.min(1, ms / (t.target * 60000)) : 0) * 360 + 'deg');
    const st = $('#ringStatus');
    if (st) st.textContent = t.target ? (ms >= t.target * 60000 ? 'Target reached' : t.target + ' min session') : 'Elapsed time';
  }
  const tm = S.timer;
  if (tm.running && tm.target && !tm.cued && timerMs() >= tm.target * 60000) { tm.cued = true; persist(); targetReached(); }
  document.title = S.timer.running ? clock(timerMs()) + ' · Second B Brain' : 'Second B Brain';
}

/* ── screens ───────────────────────────────────────────────── */
const ic = d => `<svg class="icon" viewBox="0 0 24 24">${d}</svg>`;
const I = {
  check: ic('<polyline points="20 6 9 17 4 12"/>'),
  play: ic('<polygon points="6 4 20 12 6 20 6 4"/>'),
  pause: ic('<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>'),
  plus: ic('<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>'),
  pen: ic('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>')
};
/* Each category wears one of five colour slots, so your own categories get a colour too. */
const SLOTS = ['learn', 'build', 'create', 'research', 'read'];
const cc = id => { const i = S.categories.findIndex(c => c.id === id); return 'category-' + (SLOTS.includes(id) ? id : i < 0 ? 'other' : SLOTS[i % SLOTS.length]); };
const hLabel = h => (h % 12 || 12) + (h < 12 ? 'am' : 'pm');
function nav() {
  const dark = document.documentElement.dataset.theme === 'dark';
  return `<div class="navigation"><nav class="tabs" aria-label="Views">${[['focus', 'today'], ['research', 'research'], ['progress', 'progress']].map(([k, l]) =>
    `<button data-tab="${k}" class="${S.tab === k ? 'on' : ''}" aria-current="${S.tab === k ? 'page' : 'false'}">${l}</button>`).join('')}</nav>
    <button class="theme-toggle" type="button" data-theme-toggle aria-label="Switch to ${dark ? 'light' : 'dark'} mode" title="Switch to ${dark ? 'light' : 'dark'} mode"><span aria-hidden="true">${dark ? '☼' : '◐'}</span></button>
    <div class="topbar"><button class="save-menu" id="syncBtn" data-act="settings" aria-haspopup="dialog" aria-label="Settings and backup" title="Settings and backup"><span aria-hidden="true">⌄</span><i class="save-indicator" aria-hidden="true"></i></button></div></div>`;
}
function focusCard() {
  const t = S.timer, ms = timerMs(), active = timerActive(), c = CAT(t.cat), p = paper(t.paperId), slot = cc(t.cat).slice(9);
  const deg = (t.target ? Math.min(1, ms / (t.target * 60000)) : 0) * 360;
  return `<section class="card timer category-focus-${slot} ${active ? 'timer-active' : 'timer-idle'} ${t.running ? 'timer-running' : ''}"><div class="rowb"><h2>deep focus</h2><span class="session-state ${t.running ? 'is-running' : ''}">${t.running ? 'In progress' : active ? 'Paused' : 'Ready when you are'}</span></div>
    <div class="focus-ring" id="focusRing" style="--ring-progress:${deg}deg"><div class="focus-ring-face"><span class="ring-caption">${esc(c.name)}</span><div class="clock" id="clock">${clock(ms)}</div><small id="ringStatus">${t.target ? t.target + ' min session' : 'Elapsed time'}</small></div></div>
    ${p && active ? `<p class="muted small reading">Reading: ${esc(p.title)}</p>` : ''}
    <div class="f timer-category"><label for="focusCategory">Category</label><select id="focusCategory" class="${cc(t.cat)}" ${active ? 'disabled' : ''}>${catOptions(t.cat)}</select></div>
    <div class="timerbtns"><button class="btn ${active ? 'soft' : 'dark'}" id="pauseBtn" data-act="${t.running ? 'pause' : 'start'}">${t.running ? I.pause + ' Pause' : I.play + (active ? ' Resume' : ' Start focus')}</button>${active ? `<button class="btn dark" id="stopBtn" data-act="finish">${I.check} Finish</button>` : ''}</div>
    <details class="timer-more"><summary>Options${t.target ? ' · ' + t.target + ' min' : ''}</summary><div class="f"><label for="focusTarget">Ring target (optional)</label><select id="focusTarget">${[[0, 'Open session'], [25, '25 minutes'], [30, '30 minutes'], [45, '45 minutes'], [60, '60 minutes'], [90, '90 minutes']].map(([n, l]) => `<option value="${n}" ${t.target === n ? 'selected' : ''}>${l}</option>`).join('')}</select></div><p class="muted small">The timer keeps running until you finish. With a target set, it chimes when you get there.</p>${'Notification' in window && Notification.permission === 'default' ? '<button class="textbtn" data-act="allowNotify">Also notify me when I am in another app</button>' : ''}${active ? '<button class="textbtn" id="resetBtn" data-act="discard">Discard this session</button>' : ''}</details>
  </section>`;
}
function allocation(from, to, f) {
  const rows = S.categories.map(c => ({ c, ms: S.sessions.reduce((n, x) => n + (x.cat === c.id && x.date >= from && x.date <= to && (!f || f === 'all' || f === c.id) ? x.ms : 0), 0) })).filter(r => r.ms > 0);
  const total = rows.reduce((n, r) => n + r.ms, 0);
  return { rows, total, html: total ? `<div class="allocation-wrap"><div class="allocation-bar" role="img" aria-label="${esc(rows.map(r => r.c.name + ' ' + hm(r.ms)).join(', '))}">${rows.map(r => `<i class="${cc(r.c.id)}" style="width:${r.ms / total * 100}%"></i>`).join('')}</div>
    <div class="allocation-key">${rows.map(r => `<button class="${cc(r.c.id)}" data-filter-go="${esc(r.c.id)}"><i></i>${esc(r.c.name)} <b>${hm(r.ms)}</b></button>`).join('')}</div></div>` : '<p class="muted small">Finish a session to see where your time goes.</p>' };
}
/* Minutes worked in each hour of each weekday (Mon first), from sessions that have a start time. */
function hourGrid(list, from) {
  const grid = Array.from({ length: 7 }, () => new Array(24).fill(0));
  for (const x of list) {
    if (x.date < from || !x.start) continue;
    const p = x.start.split(':'), row = (new Date(x.date + 'T12:00:00').getDay() + 6) % 7;
    let t = Number(p[0]) * 60 + Number(p[1]), left = Math.round(x.ms / 60000);
    while (left > 0) { const take = Math.min(left, 60 - (t % 60)); grid[(row + Math.floor(t / 1440)) % 7][Math.floor(t / 60) % 24] += take; t += take; left -= take; }
  }
  return grid;
}
function rhythmPreview(totals) {
  const end = today(), cols = Core.heatmap(totals, end, S.weekStartsOn, 16);
  let days = 0, total = 0;
  cols.forEach(col => col.forEach(c => { if (!c.future && c.ms) { days++; total += c.ms; } }));
  const grid = hourGrid(S.sessions, addDays(end, -55)), byHour = Array.from({ length: 24 }, (_, h) => grid.reduce((a, r) => a + r[h], 0)), top = Math.max(...byHour, 1);
  const peaks = byHour.map((v, h) => [h, v]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 2).map(x => hLabel(x[0]));
  return `<section class="card analysis-card analysis-preview"><div class="rowb"><h2>Your rhythm</h2><button class="textbtn" data-tab="progress">See analysis ↗</button></div>
    <div class="pv-body"><div class="pv-heat"><div class="hm-grid" role="img" aria-label="Heat map of the last 16 weeks: ${days} active days, ${hm(total)} tracked. Tap a day for its sessions.">${cols.map(col => `<div class="hm-col">${col.map(c => c.future ? '<i class="hm-cell hm-future"></i>' : `<i class="hm-cell l${c.level}" data-day="${c.date}" title="${c.date} · ${c.ms ? hm(c.ms) : 'nothing tracked'}"></i>`).join('')}</div>`).join('')}</div><small>${days} active day${days === 1 ? '' : 's'} · ${hm(total)} in 16 weeks</small></div>
    <div class="pv-hours"><strong>${peaks.length ? 'Peak ' + peaks.join(' · ') : 'Your peak hours will show here'}</strong><div class="pv-strip">${byHour.map((v, h) => `<i style="height:${Math.max(6, v / top * 100)}%" title="${hLabel(h)} · ${hm(v * 60000)}"></i>`).join('')}</div><div class="pv-axis"><span>12am</span><span>6am</span><span>12pm</span><span>6pm</span><span>12am</span></div></div></div></section>`;
}
function goalsHtml(ws) {
  const rows = S.categories.filter(c => c.goal > 0), we = addDays(ws, 6);
  if (!rows.length) return S.sessions.length ? '<button class="textbtn goal-add" data-act="settings">Set a weekly goal ↗</button>' : '';
  return `<div class="goals" aria-label="Weekly goals">${rows.map(c => {
    const ms = S.sessions.reduce((n, x) => n + (x.cat === c.id && x.date >= ws && x.date <= we ? x.ms : 0), 0), pct = Math.min(100, ms / (c.goal * 3600000) * 100);
    return `<div class="goal ${cc(c.id)} ${pct >= 100 ? 'met' : ''}"><span>${esc(c.name)}</span><div class="goal-bar" role="img" aria-label="${Math.round(pct)}% of goal"><i style="width:${pct}%"></i></div><small>${hm(ms)} / ${c.goal}h${pct >= 100 ? ' ✓' : ''}</small></div>`;
  }).join('')}</div>`;
}
function focusScreen() {
  const d = today(), ws = weekStart(d, S.weekStartsOn), totals = Core.dayTotals(S.sessions);
  const week = Array.from({ length: 7 }, (_, i) => totals[addDays(ws, i)] || 0).reduce((a, b) => a + b, 0);
  const draft = S.drafts.log || '', mins = Core.parseMinutes(draft), p = currentPaper();
  const catToday = id => S.sessions.reduce((n, x) => n + (x.cat === id && x.date === d ? x.ms : 0), 0);
  const active = Object.keys(totals).filter(k => totals[k] > 0).length;
  return `<main class="today-shell view-stage view-enter"><div id="deepFocus">${focusCard()}</div>
    <div class="today-main"><section class="card capture"><div class="rowb"><h2>What did you do?</h2><button class="textbtn" data-act="history">History</button></div>
      ${S.sessions.length ? '' : '<p class="muted small first-hint">New here? Start the timer above, or type what you did below, like “45 mins reading”.</p>'}
      <form id="smartLogForm"><label class="sr-only" for="smartLogText">What did you do, and for how long?</label>
      <textarea id="smartLogText" rows="2" maxlength="300" placeholder="e.g. 45 mins reading, or 2-4pm build">${esc(draft)}</textarea>
      <div class="rowb"><span class="muted small"><span id="logHint">${mins ? '= ' + hm(mins * 60000) : ''}</span> Time and category are picked up as you type.</span>
      <span class="log-actions"><label class="sr-only" for="logCat">Category</label><select id="logCat" class="log-chip">${catOptions(Core.guessCategory(draft, S.categories) || S.timer.cat)}</select><button class="btn dark" type="submit">Log it</button></span></div></form>
      <div class="capture-grid">${S.categories.slice(0, 4).map(c => `<button class="capture-tile ${cc(c.id)}" data-quick-cat="${esc(c.id)}" aria-label="Add ${esc(c.name)} time"><span class="capture-plus">+</span><b>${esc(c.name)}</b><small>${hm(catToday(c.id))} today</small></button>`).join('')}</div>
      <div class="capture-foot"><button class="textbtn" data-act="addSession">Add past session</button><button class="textbtn" data-act="settings">Edit categories</button></div></section>
    <div class="today-summary"><section class="card time-pulse"><div class="rowb"><h2>Your time</h2><button class="textbtn" data-tab="progress">Explore ↗</button></div>
      <div class="time-totals"><button data-day="${d}"><span>Today</span><strong>${hm(totals[d])}</strong></button><button data-day="${addDays(d, -1)}"><span>Yesterday</span><strong>${hm(totals[addDays(d, -1)])}</strong></button><button data-tab="progress"><span>This week</span><strong>${hm(week)}</strong></button></div>
      <div class="rowb allocation-heading"><span>This week’s mix</span><small>Focused sessions</small></div><div id="todayAllocation" class="allocation-wrap">${allocation(ws, addDays(ws, 6)).html}</div>${goalsHtml(ws)}</section>
    <div class="utility-shortcuts"><button class="category-research" data-tab="research"><i aria-hidden="true">↗</i><span>Research</span><small>${p ? esc(p.status) : 'Add a paper'}</small></button>
      <button class="category-read" data-tab="progress"><i aria-hidden="true">↗</i><span>Heat map</span><small>${active} active day${active === 1 ? '' : 's'}</small></button>
      <button class="category-create" data-act="settings"><i aria-hidden="true">↗</i><span>Backup</span><small>Export & settings</small></button></div></div></div>
    ${rhythmPreview(totals)}</main>`;
}
function heatCard(totals) {
  const end = today(), cols = Core.heatmap(totals, end, S.weekStartsOn), st = Core.streaks(totals, end);
  const labels = Array.from({ length: 7 }, (_, i) => i % 2 ? DAYS[(S.weekStartsOn + i) % 7] : '');
  let last = -1;
  const months = cols.map((col, i) => { const x = new Date(col[0].date + 'T12:00:00'), m = x.getMonth(); if (m !== last && x.getDate() <= 7) { last = m; return `<span style="grid-column:${i + 1}">${MONTHS[m]}</span>`; } return ''; }).join('');
  return `<section class="card analysis-card heatmap-card"><div class="rowb"><h2>Your year</h2><span class="small">${S.filter === 'all' ? 'All focused time' : esc(CAT(S.filter).name) + ' only'}</span></div>
    <div class="an-stats"><div><strong>${hm(st.total)}</strong><small>tracked</small></div><div><strong>${st.active}</strong><small>active days</small></div><div><strong>${st.current}d</strong><small>current streak</small></div><div><strong>${st.longest}d</strong><small>longest streak</small></div></div>
    <div class="hm-scroll" id="hmScroll"><div class="hm-wrap"><div class="hm-days">${labels.map(l => `<span>${l}</span>`).join('')}</div><div>
      <div class="hm-months" style="grid-template-columns:repeat(${cols.length},var(--hm-cell))">${months}</div>
      <div class="hm-grid" role="img" aria-label="Heat map of the last year: ${st.active} active days, ${hm(st.total)} tracked">${cols.map(col => `<div class="hm-col">${col.map(c => c.future ? '<i class="hm-cell hm-future"></i>' : `<i class="hm-cell l${c.level}" data-day=""${c.date}" title="${esc(longDate(c.date))} · ${c.ms ? hm(c.ms) : 'nothing tracked'}"></i>`).join('')}</div>`).join('')}</div></div></div></div>
    <div class="an-legend"><span>Less</span>${[0, 1, 2, 3, 4].map(l => `<i class="hm-cell l${l}"></i>`).join('')}<span>More</span><small>${st.best ? 'Best day ' + shortDate(st.best) + ' · ' + hm(totals[st.best]) : 'Tap a day for its sessions'}</small></div></section>`;
}
function rhythmCard() {
  const from = addDays(today(), -55), list = S.sessions.filter(x => S.filter === 'all' || x.cat === S.filter);
  const grid = hourGrid(list, from), byHour = Array.from({ length: 24 }, (_, h) => grid.reduce((a, r) => a + r[h], 0)), total = byHour.reduce((a, b) => a + b, 0);
  if (!total) return `<section class="card analysis-card rhythm-card"><div class="rowb"><h2>When you work</h2><span class="small">Last 8 weeks</span></div><p class="chart-caption">Use the timer, or add a start time to a session, and your working hours will show here.</p></section>`;
  const DAY = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], byDay = grid.map(r => r.reduce((a, b) => a + b, 0));
  const top = byHour.map((v, h) => [h, v]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => hLabel(x[0]));
  const max = Math.max(...grid.map(r => Math.max(...r)), 1), lvl = v => !v ? 0 : v < max * .25 ? 1 : v < max * .5 ? 2 : v < max * .75 ? 3 : 4;
  const before = byHour.slice(0, 12).reduce((a, b) => a + b, 0), late = byHour.slice(21).reduce((a, b) => a + b, 0);
  return `<section class="card analysis-card rhythm-card"><div class="rowb"><h2>When you work</h2><span class="small">Last 8 weeks</span></div>
    <div class="an-stats"><div><strong>${top.join(' · ')}</strong><small>peak hours</small></div><div><strong>${DAY[byDay.indexOf(Math.max(...byDay))]}</strong><small>busiest day</small></div><div><strong>${Math.round(before / total * 100)}%</strong><small>before noon</small></div><div><strong>${Math.round(late / total * 100)}%</strong><small>after 9pm</small></div></div>
    <div class="rh-scroll"><div class="rh-grid"><div class="rh-bars"><span></span>${byHour.map((v, h) => `<i style="height:${Math.max(3, v / Math.max(...byHour, 1) * 100)}%" title="${hLabel(h)} · ${hm(v * 60000)}"></i>`).join('')}</div>
    ${grid.map((r, d) => `<div class="rh-row"><span class="rh-day">${DAY[d]}</span>${r.map((v, h) => `<i class="rh-cell l${lvl(v)}" title="${DAY[d]} ${hLabel(h)} · ${v ? hm(v * 60000) : 'nothing'}"></i>`).join('')}</div>`).join('')}
    <div class="rh-row rh-hours"><span class="rh-day"></span>${byHour.map((_, h) => `<span>${h % 3 === 0 ? hLabel(h) : ''}</span>`).join('')}</div></div></div>
    <p class="chart-caption">Each square is one hour of the week. Sessions are spread across the hours they covered.</p></section>`;
}
function sessionRow(x) {
  const c = CAT(x.cat), p = paper(x.paperId);
  return `<div class="item"><div class="body"><div class="hd"><span class="dur">${hm(x.ms)}</span><span class="chip ${cc(x.cat)}"><i></i>${esc(c.name)}</span></div>
    <div class="meta">${esc(longDate(x.date))}${x.start ? ' · ' + esc(x.start) + (x.end ? ' – ' + esc(x.end) : '') : ''}</div>${x.note || p ? `<div class="meta">${esc(x.note || p.title)}</div>` : ''}</div>
    <button class="iconbtn" data-session="${esc(x.id)}" aria-label="Edit session">${I.pen}</button></div>`;
}
/* The stretch of time the progress tab is showing: a week, a month or a year, `offset` steps back from now. */
function periodRange(kind, offset) {
  const t = today();
  if (kind === 'year') {
    const y = Number(t.slice(0, 4)) + offset;
    return { kind, from: y + '-01-01', to: y + '-12-31', label: offset ? String(y) : 'This year', sub: 'Jan to Dec ' + y, noun: 'year' };
  }
  if (kind === 'month') {
    const d = new Date(t.slice(0, 7) + '-01T12:00:00'); d.setMonth(d.getMonth() + offset);
    const e = new Date(d); e.setMonth(e.getMonth() + 1); e.setDate(0);
    return { kind, from: iso(d), to: iso(e), label: offset === 0 ? 'This month' : offset === -1 ? 'Last month' : MONTH_NAMES[d.getMonth()], sub: MONTH_NAMES[d.getMonth()] + ' ' + d.getFullYear(), noun: 'month' };
  }
  const ws = addDays(weekStart(t, S.weekStartsOn), 7 * offset), we = addDays(ws, 6);
  return { kind: 'week', from: ws, to: we, label: offset === 0 ? 'This week' : offset === -1 ? 'Last week' : 'Week of ' + shortDate(ws), sub: shortDate(ws) + ' to ' + shortDate(we), noun: 'week' };
}
const rangeTotal = (totals, r) => Object.keys(totals).reduce((n, d) => n + (d >= r.from && d <= r.to ? totals[d] : 0), 0);
function progressScreen() {
  const kind = ['month', 'year'].includes(S.period) ? S.period : 'week', off = Math.min(0, S.weekOffset || 0), f = S.filter, current = !off;
  const r = periodRange(kind, off), totals = Core.dayTotals(S.sessions, f), total = rangeTotal(totals, r), prev = rangeTotal(totals, periodRange(kind, off - 1));
  let bars;
  if (kind === 'year') bars = MONTHS.map((m, i) => { const key = r.from.slice(0, 5) + pad(i + 1); const ms = Object.keys(totals).reduce((n, d) => n + (d.slice(0, 7) === key ? totals[d] : 0), 0); return { ms, label: m[0], value: ms ? Math.round(ms / 3600000) + 'h' : '', attr: `data-month="${key}"`, name: MONTH_NAMES[i], now: key === today().slice(0, 7), future: key > today().slice(0, 7) }; });
  else { bars = []; for (let d = r.from; d <= r.to; d = addDays(d, 1)) { const ms = totals[d] || 0, n = Number(d.slice(8)); bars.push({ ms, label: kind === 'week' ? DAYS[new Date(d + 'T12:00:00').getDay()] : (n === 1 || n % 5 === 0 ? String(n) : ''), value: kind === 'week' ? hm(ms) : '', attr: `data-day="${d}"`, name: longDate(d), now: d === today(), future: d > today() }); } }
  const peak = Math.max(kind === 'year' ? 36000000 : 3600000, ...bars.map(b => b.ms));
  const list = S.sessions.filter(x => x.date >= r.from && x.date <= r.to && (f === 'all' || x.cat === f)).sort((a, b) => (b.date + (b.start || '')).localeCompare(a.date + (a.start || '')));
  const mix = allocation(r.from, r.to, f), barCat = f === 'all' ? 'category-build' : cc(f), shown = list.slice(0, 60);
  return `<main class="progress-layout view-stage view-enter">
    <div class="category-filters period-switch" role="group" aria-label="Period">${[['week', 'Week'], ['month', 'Month'], ['year', 'Year']].map(([k, l]) => `<button class="category-all ${kind === k ? 'selected' : ''}" data-period="${k}" aria-pressed="${kind === k}">${l}</button>`).join('')}<button class="category-all recap-btn" data-act="recap">Share recap ↗</button></div>
    <div class="weeknav"><button class="btn" data-week="-1" aria-label="Previous ${r.noun}">‹</button><div><b>${esc(r.label)}</b><span class="muted">${esc(r.sub)}</span></div><button class="btn" data-week="1" aria-label="Next ${r.noun}" ${current ? 'disabled' : ''}>›</button></div>
    <div class="category-filters" role="group" aria-label="Filter by category"><button class="category-all ${f === 'all' ? 'selected' : ''}" data-filter="all" aria-pressed="${f === 'all'}">All</button>${S.categories.map(c => `<button class="${cc(c.id)} ${f === c.id ? 'selected' : ''}" data-filter="${esc(c.id)}" aria-pressed="${f === c.id}">${esc(c.name)}</button>`).join('')}</div>
    <div class="analytics-grid"><section class="card hours-card"><div class="rowb"><div><p class="eyebrow">${f === 'all' ? 'Focused time' : esc(CAT(f).name) + ' time'}</p><strong class="analytics-total" id="progressTotal">${hm(total)}</strong></div><div class="comparison"><b>${hm(prev)}</b><small>previous ${r.noun}</small></div></div>
      <p class="chart-caption">${current ? esc(r.label) + ' so far' : 'Full ' + r.noun}</p>
      <div class="hours-chart period-${kind}">${bars.map((b, i) => `<button class="day-column ${b.now ? 'is-today' : ''}" ${b.attr} ${b.future ? 'disabled' : ''} aria-label="${esc(b.name)}: ${b.future ? 'not yet' : hm(b.ms)}" title="${esc(b.name)} · ${hm(b.ms)}"><span class="day-value">${b.future ? '' : b.value}</span><span class="day-track"><i class="${barCat}" style="height:${b.ms / peak * 100}%;--delay:${Math.min(i, 12) * 40}ms"></i></span><span>${b.label}</span></button>`).join('')}</div>
      <p class="chart-caption">${kind === 'year' ? 'Tap a month to open it.' : 'Tap a day for its sessions.'}</p></section>
    <section class="card mix-card"><div class="rowb"><h2>Where it went</h2><span class="small">${list.length} session${list.length === 1 ? '' : 's'}</span></div>${mix.html}
      ${mix.total ? `<div class="allocation-list">${mix.rows.map(x => `<button class="${cc(x.c.id)}" data-filter-go="${esc(x.c.id)}"><span><i></i>${esc(x.c.name)}</span><strong>${Math.round(x.ms / mix.total * 100)}%</strong></button>`).join('')}</div>` : ''}</section></div>
    <div class="analysis-grid">${heatCard(totals)}${rhythmCard()}</div>
    <details class="card session-details" ${S.openSessions ? 'open' : ''}><summary>Session details <span>${list.length} saved</span></summary>
      <div class="quick"><button class="btn" id="addSession" data-act="addSession">${I.plus} Past session</button></div>
      ${list.length ? shown.map(sessionRow).join('') + (list.length > shown.length ? `<p class="empty">Showing the latest ${shown.length} of ${list.length}. Switch to a shorter period to see the rest.</p>` : '') : `<p class="empty">No sessions in this ${r.noun} yet.</p>`}</details></main>`;
}
function paperCard(p) {
  const lines = PROMPTS.filter(q => (p.answers[q[0]] || '').trim()).map(q => '## ' + q[1] + '\n' + p.answers[q[0]].trim());
  const notes = p.notes.map(n => '- ' + (n.kind === 'quote' ? '“' + n.text + '”' : n.text) + (n.page ? ' (p. ' + n.page + ')' : ''));
  return '# ' + p.title + '\n' + Core.citation(p) + (lines.length ? '\n\n' + lines.join('\n\n') : '') + (notes.length ? '\n\n## Notes\n' + notes.join('\n') : '');
}
function researchScreen() {
  const p = currentPaper();
  if (!p) return `<main class="research-layout view-stage view-enter"><div class="paper-workspace"><section class="card next-paper category-research"><div class="rowb"><span class="eyebrow">Your reading list is empty</span></div><h2 class="paper-title">Add a paper you want to read</h2><p class="paper-author">Randomise then picks one for you each time.</p><div class="paper-links"><button class="btn dark" data-act="addPaper">Add a paper</button></div></section></div></main>`;
  const i = Math.min(S.prompt || 0, PROMPTS.length - 1), [key, question] = PROMPTS[i], done = PROMPTS.filter(q => (p.answers[q[0]] || '').trim()).length;
  return `<main class="research-layout view-stage view-enter"><div class="paper-workspace">
    <section class="card next-paper category-research"><div class="rowb"><span class="eyebrow">Current paper · ${esc(p.status)}</span><button class="textbtn" data-act="randomise" data-paper-random>Randomise ↻</button></div>
      <p class="paper-topic">${esc([p.topic, p.year].filter(Boolean).join(' · '))}</p><h2 class="paper-title">${esc(p.title)}</h2><p class="paper-author">${esc(p.authors || '')}</p>
      <div class="paper-links">${/^https?:\/\//.test(p.link || '') ? `<a class="btn" href="${esc(p.link)}" target="_blank" rel="noopener noreferrer">Open paper ↗</a>` : ''}<button class="btn dark" data-act="focusPaper">Start focus</button></div>
      <details class="paper-library" ${S.openLibrary ? 'open' : ''}><summary>Library & details <span>${S.papers.length} paper${S.papers.length === 1 ? '' : 's'}</span></summary>
        <label class="sr-only" for="paperSelect">Choose a paper</label><select id="paperSelect">${S.papers.map(x => `<option value="${esc(x.id)}" ${x.id === p.id ? 'selected' : ''}>${esc(x.title)}</option>`).join('')}</select>
        <div class="f paper-pass"><label for="paperStatus">Reading progress</label><select id="paperStatus">${STATUSES.map(s => `<option ${p.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
        <small>${hm(paperMs(p.id))} focused on this paper</small>
        <div class="paper-actions"><button class="btn" data-act="addPaper">Add a paper</button><button class="btn" data-act="editPaper">Edit this paper</button></div>
        <details class="reading-method"><summary>The three-pass method</summary><p><b>Pass 1 · 5 minutes.</b> Title, abstract, headings, figures, conclusion.</p><p><b>Pass 2 · 30–60 minutes.</b> Read it through, explain the figures, keep one number.</p><p><b>Pass 3.</b> Re-derive the result and test the assumptions.</p><p>From “How to Read a Paper” by S. Keshav, in your starter library.</p></details></details></section>
    <section class="card guided-card"><div class="rowb"><h2>One question at a time</h2><span class="paper-step">${i + 1}/${PROMPTS.length}</span></div><div class="prompt-progress" aria-hidden="true"><i style="width:${(i + 1) / PROMPTS.length * 100}%"></i></div>
      <label class="prompt-question" for="paperAnswer">${esc(question)}</label><textarea id="paperAnswer" data-answer="${key}" rows="4" maxlength="12000" placeholder="Type your answer…">${esc(p.answers[key] || '')}</textarea>
      <div class="rowb prompt-footer"><small id="answerSaveState">Saves as you type.</small><div><button class="btn" data-prompt="-1" ${i === 0 ? 'disabled' : ''}>Back</button><button class="btn dark" data-prompt="1" ${i === PROMPTS.length - 1 ? 'disabled' : ''}>Next →</button></div></div>
      <details class="reading-card-tools"><summary>Full card & sharing</summary><div class="paper-actions"><button class="btn" data-act="copyCard">Copy card</button><button class="btn" data-act="copyCitation">Copy citation</button></div>
        <details class="card-preview"><summary>Full card · ${done} answer${done === 1 ? '' : 's'}</summary><pre>${esc(paperCard(p))}</pre></details></details></section></div>
    <details class="card research-next" ${S.openNotes || p.notes.length ? 'open' : ''}><summary>Notes & citations <span>${p.notes.length} saved</span></summary>
      <form id="noteForm"><label class="sr-only" for="noteText">Note or quote</label><textarea id="noteText" rows="3" maxlength="2000" placeholder="A note, or a quote you want to cite…">${esc(S.drafts.note || '')}</textarea>
      <div class="paper-actions"><select id="noteKind" aria-label="Type"><option value="note">Note</option><option value="quote">Quote</option></select><input id="notePage" inputmode="numeric" maxlength="12" placeholder="Page" aria-label="Page"><button class="btn dark" type="submit">Save</button></div></form>
      ${p.notes.slice().reverse().map(n => `<div class="saved-note ${n.kind === 'quote' ? 'quote' : ''}"><p>${n.kind === 'quote' ? '“' + esc(n.text) + '”' : esc(n.text)}</p><small>${n.kind === 'quote' ? 'Quote' : 'Note'}${n.page ? ' · p. ' + esc(n.page) : ''} <button class="textbtn" data-del-note="${esc(n.id)}">Delete</button></small></div>`).join('')}</details>
    <details class="card session-details library" ${S.openLib ? 'open' : ''}><summary>Library <span>${S.papers.length} paper${S.papers.length === 1 ? '' : 's'}</span></summary>
      <div class="quick"><input id="libSearch" type="search" placeholder="Search title, author, topic or status" aria-label="Search your library"><button class="btn" data-act="addPaper">${I.plus} Paper</button></div>
      ${S.papers.map(x => `<div class="item lib-item ${x.id === p.id ? 'current' : ''}" data-find="${esc([x.title, x.authors, x.topic, x.year, x.status].join(' ').toLowerCase())}"><div class="body"><div class="hd"><span class="lib-title">${esc(x.title)}</span></div><div class="meta">${esc([x.authors, x.year].filter(Boolean).join(' · '))}</div><div class="meta">${esc(x.status)}${paperMs(x.id) ? ' · ' + hm(paperMs(x.id)) + ' focused' : ''}${x.notes.length ? ' · ' + x.notes.length + ' note' + (x.notes.length === 1 ? '' : 's') : ''}</div></div>${x.id === p.id ? '<span class="chip">Open now</span>' : `<button class="btn" data-paper="${esc(x.id)}">Open</button>`}</div>`).join('')}
      <p class="empty" id="libEmpty" hidden>No papers match that search.</p></details></main>`;
}
function welcome() {
  return `<main class="today-shell view-stage view-enter welcome"><section class="card next-paper"><div class="rowb"><span class="eyebrow">Welcome</span></div><h2 class="paper-title">second b brain</h2><p class="paper-author">A calm place to track the work that matters to you.</p>
    <ul class="features"><li><b>Deep focus</b><span>Start a timer when you sit down to work. It counts every minute.</span></li><li><b>Heat maps</b><span>See your history as a year of coloured days, and spot the slow weeks.</span></li><li><b>Research</b><span>Pick a random paper from your list, answer one question at a time, keep notes and citations.</span></li></ul></section>
    <section class="card capture"><div class="rowb"><h2>What do you want to track?</h2></div><p class="muted small">Keep the ones you like, tap to remove the rest, or add your own. You can change them later in Settings.</p>
    <div class="category-filters" id="welcomeCats">${S.categories.map(c => `<button class="${cc(c.id)} selected" data-toggle-cat="${esc(c.id)}" aria-pressed="true">${esc(c.name)}</button>`).join('')}</div>
    <form id="welcomeAdd" class="rowb"><input id="welcomeNew" maxlength="24" placeholder="Add your own, e.g. writing" aria-label="New category"><button class="btn" type="submit">Add</button></form>
    <div class="timerbtns"><button class="btn dark" data-act="begin">Start tracking</button><button class="btn" data-act="sample">Try it with sample data</button></div><p class="muted small center">Free. No account. Your data stays on this device.</p></section></main>`;
}
/* Gives each colour card a blue, pink or yellow glass fill. Neighbours never share a colour. */
const TONES = ['blue', 'pink', 'yellow'], TONE_FILL = { blue: 'var(--ref-wind)', pink: 'var(--ref-pink-deep)', yellow: 'var(--ref-lime)' };
const TONE_SEQ = Math.random() < 0.5 ? [0, 2, 1] : [0, 1, 2], TONE_OFFSET = Math.floor(Math.random() * 3);
function paintTones() {
  document.querySelectorAll('.timer-idle, .time-totals > button, .capture-grid > .capture-tile, .utility-shortcuts > button, .hours-card, .mix-card, .next-paper, .guided-card, .research-next').forEach((el, i) => {
    const tone = TONES[TONE_SEQ[(TONE_OFFSET + i) % 3]];
    el.dataset.tone = tone; el.style.setProperty('--ref-fill', TONE_FILL[tone]);
  });
}
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || !!navigator.standalone;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
/* One short notice at a time, most important first. */
function banner() {
  const real = S.sessions.filter(x => !x.sample).length, now = Date.now(), x = act => `<button class="notice-x" data-act="${act}" aria-label="Dismiss">×</button>`;
  const box = (id, title, text, actions) => `<aside class="notice" id="${id}"><p><b>${title}</b> ${text}</p><span class="notice-actions">${actions}</span></aside>`;
  if (S.sample) return box('sampleBanner', 'Sample data.', 'This is what a few weeks of tracking looks like.', '<button class="btn" data-act="clearSample">Clear it</button>');
  if (!S.sync.code && real >= 10 && now - Math.max(S.lastBackup || 0, S.backupSnooze || 0, S.firstUse || now) > 14 * 864e5) return box('backupNotice', 'Back up your data.', 'It lives only in this browser.', '<button class="btn" data-act="exportNow">Export</button>' + x('snoozeBackup'));
  if (real >= 5 && !S.asked) return box('rateNotice', 'Is this useful?', 'One tap helps a lot.', '<button class="btn" data-rate="up" aria-label="Yes, it is useful">👍</button><button class="btn" data-rate="down" aria-label="Not really">👎</button>' + x('dismissRate'));
  if (S.seenVersion !== VERSION) return box('newNotice', 'New.', esc(WHATS_NEW), x('dismissNew'));
  if (S.visits >= 2 && !S.installDismissed && !isStandalone()) return box('installBanner', 'Keep this handy.', isIOS() ? 'In Safari, tap Share, then “Add to Home Screen”.' : 'Install it to open like an app, even offline.', (isIOS() ? '' : '<button class="btn" data-act="install">Install</button>') + x('dismissInstall'));
  return '';
}
function applyLite() {
  let lite = S.lite === 'on';
  try { if (S.lite !== 'on' && S.lite !== 'off') lite = matchMedia('(prefers-reduced-motion: reduce)').matches || (navigator.deviceMemory > 0 && navigator.deviceMemory <= 2); } catch (_) {}
  if (lite) document.documentElement.dataset.lite = ''; else delete document.documentElement.dataset.lite;
}
function render() {
  const app = $('#app');
  if (!S.onboarded) { app.innerHTML = welcome(); paintTones(); return; }
  app.innerHTML = nav() + banner() + (S.tab === 'research' ? researchScreen() : S.tab === 'progress' ? progressScreen() : focusScreen());
  paintTones();
  const hs = $('#hmScroll'); if (hs) hs.scrollLeft = hs.scrollWidth;
  tick();
}

/* ── dialogs ───────────────────────────────────────────────── */
function dayDialog(date) {
  const rows = S.sessions.filter(x => x.date === date).sort((a, b) => (a.start || '').localeCompare(b.start || ''));
  dialog(`<h2>${esc(longDate(date))}</h2><p class="lead">${hm(rows.reduce((n, x) => n + x.ms, 0))} focused</p>${rows.length ? rows.map(sessionRow).join('') : '<p class="muted">Nothing tracked on this day.</p>'}
    <div class="foot"><button class="btn" data-add-on="${date}">+ Add time</button><button class="btn dark" data-close>Close</button></div>`);
}
function sessionDialog(existing, date, cat) {
  const x = existing || { date: date || today(), start: '', ms: 0, cat: cat || S.timer.cat, note: '' }, m = Math.round(x.ms / 60000);
  dialog(`<h2>${existing ? 'Edit session' : 'Add time'}</h2><form id="sessionForm">
    <div class="grid2"><label class="f"><span>Date</span><input type="date" id="sDate" value="${esc(x.date)}" max="${today()}" required></label><label class="f"><span>Started at (optional)</span><input type="time" id="sStart" value="${esc(x.start || '')}"></label></div>
    <div class="grid2"><label class="f"><span>Hours</span><input type="number" id="sH" min="0" max="23" step="1" value="${Math.floor(m / 60)}" inputmode="numeric"></label><label class="f"><span>Minutes</span><input type="number" id="sM" min="0" max="59" step="1" value="${m % 60}" inputmode="numeric"></label></div>
    <label class="f"><span>Category</span><select id="sCat">${catOptions(x.cat)}</select></label>
    <label class="f"><span>Note (optional)</span><input id="sNote" maxlength="300" value="${esc(x.note || '')}" autocomplete="off"></label>
    <div class="foot">${existing ? '<button class="btn danger" type="button" id="sDelete">Delete</button>' : ''}<button class="btn" type="button" data-close>Cancel</button><button class="btn dark" type="submit">Save</button></div></form>`, d => {
    $('form', d).onsubmit = e => {
      e.preventDefault();
      const ms = (Number($('#sH', d).value) * 60 + Number($('#sM', d).value)) * 60000;
      if (!(ms > 0)) return toast('Enter how long you worked.');
      const next = { date: $('#sDate', d).value, start: $('#sStart', d).value, ms, cat: $('#sCat', d).value, note: $('#sNote', d).value.trim() };
      if (existing) Object.assign(existing, next); else S.sessions.push(Object.assign({ id: uid(), paperId: '' }, next));
      save(); d.close(); document.querySelectorAll('dialog').forEach(o => o.close()); render(); toast('Saved.');
    };
    const del = $('#sDelete', d);
    if (del) del.onclick = () => { const at = S.sessions.indexOf(existing); S.sessions = S.sessions.filter(o => o.id !== existing.id); save(); d.close(); document.querySelectorAll('dialog').forEach(o => o.close()); render(); toast('Session deleted.', () => { S.sessions.splice(Math.max(0, at), 0, existing); save(); render(); }); };
  });
}
function paperDialog(existing) {
  const p = existing || {};
  dialog(`<h2>${existing ? 'Edit paper' : 'Add a paper'}</h2><form id="paperForm">
    ${existing ? '' : `<label class="f"><span>Paste a DOI or arXiv link to fill this in</span><div class="lookup"><input id="pRef" maxlength="300" placeholder="DOI or arXiv link" autocomplete="off"><button class="btn" type="button" id="pLookup">Fill in</button></div></label><p class="muted small" id="pLookupState">Looks the paper up on Crossref or DataCite. Or just type the details below.</p>`}
    <label class="f"><span>Title</span><input id="pTitle" maxlength="300" value="${esc(p.title || '')}" required></label>
    <label class="f"><span>Authors</span><input id="pAuthors" maxlength="300" value="${esc(p.authors || '')}" placeholder="e.g. Keshav, S."></label>
    <div class="grid2"><label class="f"><span>Year</span><input id="pYear" type="number" min="1600" max="2100" value="${esc(p.year || '')}" inputmode="numeric"></label><label class="f"><span>Topic</span><input id="pTopic" maxlength="60" value="${esc(p.topic || '')}"></label></div>
    <label class="f"><span>Link</span><input id="pLink" type="url" maxlength="600" value="${esc(p.link || '')}" placeholder="https://…"></label>
    <div class="foot">${existing ? '<button class="btn danger" type="button" id="pDelete">Remove</button>' : ''}<button class="btn" type="button" data-close>Cancel</button><button class="btn dark" type="submit">Save</button></div></form>`, d => {
    $('form', d).onsubmit = e => {
      e.preventDefault();
      const next = { title: $('#pTitle', d).value.trim(), authors: $('#pAuthors', d).value.trim(), year: Number($('#pYear', d).value) || '', topic: $('#pTopic', d).value.trim(), link: $('#pLink', d).value.trim() };
      if (!next.title) return;
      if (existing) Object.assign(existing, next);
      else { const n = Object.assign({ id: uid(), status: 'Not started', answers: {}, notes: [], addedAt: Date.now(), venue: d.dataset.venue || '' }, next); S.papers.push(n); S.paperId = n.id; S.prompt = 0; }
      save(); d.close(); render(); toast(existing ? 'Paper updated.' : 'Added to your library.');
    };
    const look = $('#pLookup', d);
    if (look) {
      const run = async () => {
        const state = $('#pLookupState', d), ref = Core.parsePaperRef($('#pRef', d).value);
        if (!ref) { state.textContent = 'That does not look like a DOI or an arXiv link.'; return; }
        state.textContent = 'Looking it up…'; look.disabled = true;
        try {
          const p = await lookupPaper(ref);
          $('#pTitle', d).value = p.title; $('#pAuthors', d).value = p.authors; $('#pYear', d).value = p.year || ''; $('#pLink', d).value = p.link; d.dataset.venue = p.venue || '';
          state.textContent = 'Found it. Check the details, then save.';
        } catch (_) { state.textContent = 'Could not find that paper. You can still type the details below.'; }
        look.disabled = false;
      };
      look.onclick = run;
      $('#pRef', d).addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); run(); } });
    }
    const del = $('#pDelete', d);
    if (del) del.onclick = () => { const at = S.papers.indexOf(existing), was = S.paperId; S.papers = S.papers.filter(o => o.id !== existing.id); if (S.paperId === existing.id) S.paperId = (S.papers[0] || {}).id || ''; save(); d.close(); render(); toast('Paper and its notes removed.', () => { S.papers.splice(Math.max(0, at), 0, existing); S.paperId = was; save(); render(); }); };
  });
}
function categoriesHtml() {
  return S.categories.map(c => `<div class="catrow"><i class="catdot ${cc(c.id)}"></i><input value="${esc(c.name)}" maxlength="24" data-cat-name="${esc(c.id)}" aria-label="Category name"><input class="goal-in" type="number" min="0" max="120" step="1" inputmode="numeric" value="${c.goal > 0 ? c.goal : ''}" placeholder="h/wk" data-cat-goal="${esc(c.id)}" aria-label="Weekly goal in hours for ${esc(c.name)}"><button class="textbtn" data-cat-del="${esc(c.id)}" ${S.categories.length < 2 ? 'disabled' : ''}>Remove</button></div>`).join('');
}
let installEvent = null;
function setTheme(dark) { document.documentElement.dataset.theme = dark ? 'dark' : 'light'; try { localStorage.setItem('sbb.theme', dark ? 'dark' : 'light'); } catch (_) {} }
function settingsDialog() {
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent), standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  dialog(`<h2>Settings</h2>
    <h3>Install the app</h3>${standalone ? '<p class="muted small">Installed. You are using the app version.</p>' : ios ? '<p class="muted small">On iPhone or iPad: open this page in Safari, tap <b>Share</b>, then <b>Add to Home Screen</b>.</p>' : `<p class="muted small">Install it like an app. It also works offline.</p><button class="btn" id="installBtn">Install Second B Brain</button>`}
    <h3>Appearance</h3><div class="rowb"><span>Dark mode</span><button class="btn" id="themeBtn">${document.documentElement.dataset.theme === 'dark' ? 'Switch to light' : 'Switch to dark'}</button></div>
    <div class="rowb"><span>Week starts on</span><select id="weekSel"><option value="1" ${S.weekStartsOn === 1 ? 'selected' : ''}>Monday</option><option value="0" ${S.weekStartsOn === 0 ? 'selected' : ''}>Sunday</option></select></div>
    <div class="rowb"><span>Visual effects</span><select id="liteSel"><option value="auto" ${S.lite !== 'on' && S.lite !== 'off' ? 'selected' : ''}>Automatic</option><option value="off" ${S.lite === 'off' ? 'selected' : ''}>Full glass</option><option value="on" ${S.lite === 'on' ? 'selected' : ''}>Lighter, for slower phones</option></select></div>
    <h3>Categories and weekly goals</h3><p class="muted small">Add hours per week next to a category to track a goal on the today tab.</p><div id="catList">${categoriesHtml()}</div><form id="catAdd" class="rowb"><input id="catNew" maxlength="24" placeholder="New category" aria-label="New category"><button class="btn" type="submit">Add</button></form>
    <h3>Your data</h3><p class="muted small">Everything is saved in this browser only: ${S.sessions.length} sessions, ${S.papers.length} papers. Export a backup before clearing browser data or changing phone.</p>
    <div class="btns"><button class="btn" id="exportBtn">Export backup</button><button class="btn" id="importBtn">Restore backup</button><button class="btn danger" id="eraseBtn">Erase everything</button></div><input type="file" id="importFile" accept="application/json,.json" hidden>
    <h3>Sync devices</h3><div id="syncBox">${syncHtml()}</div>
    <h3>Feedback</h3><p class="muted small">Something broken, confusing or missing? Tell us. No account needed, and nothing from your tracker is attached.</p>
    <div class="btns"><button class="btn" id="feedbackBtn" data-act="feedback">Send feedback</button><a class="textbtn" target="_blank" rel="noopener noreferrer" href="${FEEDBACK_URL}">or open an issue on GitHub ↗</a></div>
    <p class="muted small">Second B Brain ${VERSION} · free and open source${COUNTER_CODE ? ' · this site counts page opens anonymously, nothing else' : ''}</p><div class="foot"><button class="btn dark" data-close>Done</button></div>`, d => {
    const refreshCats = () => { $('#catList', d).innerHTML = categoriesHtml(); };
    const ib = $('#installBtn', d);
    if (ib) ib.onclick = async () => { if (installEvent) { installEvent.prompt(); installEvent = null; } else toast('Use your browser menu: “Install app” or “Add to Home Screen”.'); };
    $('#themeBtn', d).onclick = () => { const dark = document.documentElement.dataset.theme !== 'dark'; setTheme(dark); $('#themeBtn', d).textContent = dark ? 'Switch to light' : 'Switch to dark'; };
    $('#weekSel', d).onchange = e => { S.weekStartsOn = Number(e.target.value); save(); };
    $('#liteSel', d).onchange = e => { S.lite = e.target.value; save(); applyLite(); };
    wireSync(d);
    d.addEventListener('change', e => {
      const t = e.target;
      if (t.dataset.catColor) { CAT(t.dataset.catColor).color = t.value; save(); }
      if (t.dataset.catGoal) { const n = Math.max(0, Math.min(120, Math.round(Number(t.value) || 0))); CAT(t.dataset.catGoal).goal = n; t.value = n || ''; save(); }
      if (t.dataset.catName) { const v = t.value.trim(); if (v) { CAT(t.dataset.catName).name = v; save(); } else t.value = CAT(t.dataset.catName).name; }
    });
    d.addEventListener('click', e => {
      const b = e.target.closest('[data-cat-del]'); if (!b) return;
      const id = b.dataset.catDel, used = S.sessions.filter(x => x.cat === id).length;
      if (used && !confirm(`${used} session${used === 1 ? ' uses' : 's use'} this category. They stay in your history as “other”. Remove it?`)) return;
      S.categories = S.categories.filter(c => c.id !== id); if (S.filter === id) S.filter = 'all'; if (S.timer.cat === id && !timerActive()) S.timer.cat = S.categories[0].id; save(); refreshCats();
    });
    $('#catAdd', d).onsubmit = e => { e.preventDefault(); if (addCategory($('#catNew', d).value)) { $('#catNew', d).value = ''; refreshCats(); } };
    $('#exportBtn', d).onclick = () => { S.lastBackup = Date.now(); persist(); download('second-b-brain-backup-' + today() + '.json', JSON.stringify(S, null, 2)); toast('Backup downloaded.'); };
    $('#importBtn', d).onclick = () => $('#importFile', d).click();
    $('#importFile', d).onchange = e => {
      const file = e.target.files[0]; if (!file) return;
      const r = new FileReader();
      r.onload = () => {
        let v; try { v = JSON.parse(r.result); } catch (_) { return toast('That file is not a Second B Brain backup.'); }
        if (!Core.validState(v)) return toast('That file is not a Second B Brain backup.');
        if (!confirm(`Replace what is on this device with this backup (${v.sessions.length} sessions, ${v.papers.length} papers)?`)) return;
        S = normalise(v); S.onboarded = true; save(); d.close(); render(); toast('Backup restored.');
      };
      r.readAsText(file);
    };
    $('#eraseBtn', d).onclick = () => { if (!confirm('Erase every session, paper and note on this device? This cannot be undone.')) return; if (!confirm('Last check: erase everything?')) return; S = freshState(); save(); d.close(); render(); };
    d.addEventListener('close', () => render());
  });
}
function addCategory(name) {
  const v = String(name || '').trim();
  if (!v) return false;
  if (S.categories.some(c => c.name.toLowerCase() === v.toLowerCase())) { toast('You already have that category.'); return false; }
  S.categories.push({ id: 'c' + uid(), name: v, color: PALETTE[S.categories.length % PALETTE.length] }); save(); return true;
}

/* ── feedback ──────────────────────────────────────────────── */
function feedbackDialog(mood) {
  const moods = [['up', '👍 Like it'], ['down', '👎 Something is off'], ['idea', '💡 Idea']];
  dialog(`<h2>Send feedback</h2><p class="lead">${mood === 'up' ? 'Glad to hear it. What do you like, or what would make it better?' : mood === 'down' ? 'Sorry about that. What got in your way?' : 'What is broken, confusing or missing?'}</p>
    <form id="feedbackForm"><div class="category-filters" role="group" aria-label="Kind of feedback">${moods.map(([k, l]) => `<button type="button" class="category-all ${mood === k ? 'selected' : ''}" data-mood="${k}" aria-pressed="${mood === k}">${l}</button>`).join('')}</div>
    <label class="f"><span>Your message</span><textarea id="fbText" rows="4" maxlength="2000" required placeholder="Type here…"></textarea></label>
    <label class="f"><span>Email or handle, if you want a reply (optional)</span><input id="fbContact" maxlength="200" autocomplete="off"></label>
    <input id="fbSite" name="website" tabindex="-1" autocomplete="off" hidden>
    <p class="muted small">Only what you type here is sent, plus the app version. Nothing from your tracker.</p>
    <div class="foot"><button class="btn" type="button" data-close>Cancel</button><button class="btn dark" type="submit">Send</button></div></form>`, d => {
    let chosen = mood || '';
    d.addEventListener('click', e => { const b = e.target.closest('[data-mood]'); if (!b) return; chosen = chosen === b.dataset.mood ? '' : b.dataset.mood; d.querySelectorAll('[data-mood]').forEach(o => { const on = o.dataset.mood === chosen; o.classList.toggle('selected', on); o.setAttribute('aria-pressed', on); }); });
    $('form', d).onsubmit = async e => {
      e.preventDefault();
      const text = $('#fbText', d).value.trim(); if (text.length < 3) return toast('Write a little more.');
      const issue = FEEDBACK_URL + '?title=' + encodeURIComponent('Feedback') + '&body=' + encodeURIComponent(text + '\n\n---\nVersion ' + VERSION);
      if (!FEEDBACK_API) { window.open(issue, '_blank', 'noopener'); d.close(); return; }
      const btn = $('button[type=submit]', d); btn.disabled = true; btn.textContent = 'Sending…';
      try {
        const r = await fetch(FEEDBACK_API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, mood: chosen, contact: $('#fbContact', d).value.trim(), website: $('#fbSite', d).value, version: VERSION, where: isStandalone() ? 'installed' : 'browser' }) });
        if (!r.ok) throw new Error('send');
        d.close(); toast('Thank you. Your feedback was sent.');
      } catch (_) { btn.disabled = false; btn.textContent = 'Send'; toast('Could not send that. Check your connection and try again.'); }
    };
  });
}

/* ── shareable recap image ─────────────────────────────────── */
const SLOT_HEX = { learn: '#dfe80c', build: '#63dcd8', create: '#e0528c', research: '#3a7be0', read: '#8f8fd0', other: '#a39e99' };
function drawRecap(r) {
  const W = 1080, H = 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), font = (w, px) => `${w} ${px}px Inter, -apple-system, "Helvetica Neue", Arial, sans-serif`, ink = '#2b2523';
  const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#d9f3ef'); bg.addColorStop(0.5, '#f1e6fb'); bg.addColorStop(1, '#fdeadb'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
  const round = (x, y, w, h, rad, fill) => { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, rad); else g.rect(x, y, w, h); g.fillStyle = fill; g.fill(); };
  const totals = Core.dayTotals(S.sessions), total = rangeTotal(totals, r), list = S.sessions.filter(x => x.date >= r.from && x.date <= r.to);
  const days = Object.keys(totals).filter(d => d >= r.from && d <= r.to && totals[d] > 0).length, st = Core.streaks(totals, today());
  g.fillStyle = ink; g.font = font(600, 34); g.fillText('my ' + r.noun + ' in focus', 80, 120);
  g.globalAlpha = 0.6; g.font = font(400, 30); g.fillText(r.sub, 80, 166); g.globalAlpha = 1;
  g.font = font(300, 190); g.fillText(hm(total), 72, 360);
  g.font = font(400, 32); g.globalAlpha = 0.7; g.fillText(`${list.length} session${list.length === 1 ? '' : 's'} · ${days} active day${days === 1 ? '' : 's'} · ${st.current} day streak`, 80, 420); g.globalAlpha = 1;
  round(60, 470, W - 120, 380, 44, 'rgba(255,255,255,0.62)');
  const rows = S.categories.map(c => ({ c, ms: list.reduce((n, x) => n + (x.cat === c.id ? x.ms : 0), 0) })).filter(x => x.ms > 0).sort((a, b) => b.ms - a.ms).slice(0, 5), top = Math.max(1, ...rows.map(x => x.ms));
  if (!rows.length) { g.fillStyle = ink; g.globalAlpha = 0.6; g.font = font(400, 34); g.fillText('Nothing tracked in this ' + r.noun + ' yet.', 100, 670); g.globalAlpha = 1; }
  rows.forEach((x, i) => {
    const y = 520 + i * 64, hex = SLOT_HEX[cc(x.c.id).slice(9)] || SLOT_HEX.other;
    g.fillStyle = ink; g.font = font(500, 30); g.fillText(x.c.name.slice(0, 14), 100, y + 30);
    round(330, y + 4, 480, 34, 17, 'rgba(0,0,0,0.06)'); round(330, y + 4, Math.max(34, 480 * x.ms / top), 34, 17, hex);
    g.fillStyle = ink; g.font = font(400, 30); g.fillText(hm(x.ms), 835, y + 30);
  });
  g.fillStyle = ink; g.font = font(600, 30); g.fillText('last 16 weeks', 80, 930);
  const cols = Core.heatmap(totals, today(), S.weekStartsOn, 16), cell = 44, gap = 12, rowH = 30, levels = ['rgba(255,255,255,0.7)', '#b9cdf0', '#3a7be0', '#e0528c', '#dfe80c'];
  cols.forEach((col, i) => col.forEach((c, j) => { if (!c.future) round(80 + i * (cell + gap), 956 + j * (rowH + 9), cell, rowH, 9, levels[c.level]); }));
  g.fillStyle = ink; g.font = font(600, 32); g.fillText('second b brain', 80, H - 56);
  g.globalAlpha = 0.6; g.font = font(400, 28); g.textAlign = 'right'; g.fillText('bhavya-gx.github.io/second-b-brain', W - 80, H - 56); g.textAlign = 'left'; g.globalAlpha = 1;
  return cv;
}
function recapDialog() {
  const kind = ['month', 'year'].includes(S.period) ? S.period : 'week', r = periodRange(kind, Math.min(0, S.weekOffset || 0)), cv = drawRecap(r), name = 'second-b-brain-' + r.noun + '-' + r.from + '.png';
  dialog(`<h2>Your ${r.noun}, as a picture</h2><p class="lead">${esc(r.sub)}. Share it or save it.</p><img class="recap-img" alt="Recap image: ${esc(hm(rangeTotal(Core.dayTotals(S.sessions), r)))} of focused time, ${esc(r.sub)}" src="${cv.toDataURL('image/png')}">
    <div class="foot"><button class="btn" data-close>Close</button><button class="btn" id="recapSave">Save image</button><button class="btn dark" id="recapShare">Share</button></div>`, d => {
    const blob = () => new Promise(res => cv.toBlob(res, 'image/png'));
    const saveIt = async () => { const a = document.createElement('a'); a.href = URL.createObjectURL(await blob()); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); toast('Image saved.'); };
    $('#recapSave', d).onclick = saveIt;
    $('#recapShare', d).onclick = async () => {
      try { const file = new File([await blob()], name, { type: 'image/png' }); if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'My ' + r.noun + ' in focus' }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
      saveIt();
    };
  });
}

/* ── sample data ───────────────────────────────────────────── */
function addSampleData() {
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const cats = S.categories.map(c => c.id), notes = ['deep work', 'reading', 'project work', 'planning', 'writing', 'practice'];
  for (let i = 0; i < 84; i++) {
    const date = addDays(today(), -i), dow = new Date(date + 'T12:00:00').getDay();
    const n = rnd() < (dow === 0 || dow === 6 ? 0.45 : 0.14) ? 0 : 1 + Math.floor(rnd() * 3);
    for (let j = 0; j < n; j++) {
      const h = 8 + Math.floor(rnd() * 13), ms = (25 + Math.floor(rnd() * 20) * 5) * 60000;
      S.sessions.push({ id: 'sample' + i + '_' + j, date, start: pad(h) + ':' + (rnd() < 0.5 ? '00' : '30'), end: '', ms, cat: cats[Math.floor(rnd() * cats.length)], note: notes[Math.floor(rnd() * notes.length)], paperId: '', sample: true });
    }
  }
  S.sample = true;
}

/* ── look a paper up by DOI or arXiv id ────────────────────── */
async function lookupPaper(ref) {
  /* arXiv papers, and any DOI Crossref does not know, are looked up on DataCite. */
  const datacite = async doi => {
    const r = await fetch('https://api.datacite.org/dois/' + encodeURI(doi), { signal: AbortSignal.timeout(12000) }); if (!r.ok) throw new Error('lookup');
    const a = ((await r.json()).data || {}).attributes || {}, title = ((a.titles || [])[0] || {}).title;
    if (!title) throw new Error('missing');
    return { title: title.replace(/\s+/g, ' ').trim(), authors: Core.formatAuthors((a.creators || []).map(c => c.familyName ? c.familyName + ', ' + (c.givenName || '') : c.name || '').filter(Boolean)), year: Number(a.publicationYear) || '', venue: a.publisher && typeof a.publisher === 'string' ? a.publisher + '.' : '', link: 'https://doi.org/' + doi };
  };
  if (ref.type === 'arxiv') {
    const p = await datacite('10.48550/arXiv.' + ref.id);
    return Object.assign(p, { venue: 'arXiv:' + ref.id + '.', link: 'https://arxiv.org/abs/' + ref.id });
  }
  const r = await fetch('https://api.crossref.org/works/' + encodeURIComponent(ref.id), { signal: AbortSignal.timeout(12000) });
  if (!r.ok) return datacite(ref.id);
  const m = (await r.json()).message || {}, title = (m.title || [])[0];
  if (!title) throw new Error('missing');
  const date = (m.published || m.issued || {})['date-parts'];
  return { title: title.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim(), authors: Core.formatAuthors((m.author || []).map(a => a.family ? a.family + ', ' + (a.given || '') : a.name || '').filter(Boolean)), year: date && date[0] && date[0][0] || '', venue: ((m['container-title'] || [])[0] || '') + (m.volume ? ', ' + m.volume + (m.issue ? '(' + m.issue + ')' : '') : '') + '.', link: 'https://doi.org/' + ref.id };
}

/* ── sync between devices ──────────────────────────────────── */
/* Off until you enter a sync server address and turn it on. Your data is encrypted in this browser with a key made from
   your sync code, so the server only ever stores scrambled text it cannot read. */
const bytesToB64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const b64ToBytes = b => Uint8Array.from(atob(b), c => c.charCodeAt(0));
const cleanCode = v => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const showCode = c => (c.match(/.{1,4}/g) || []).join('-');
function newSyncCode() { const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', r = crypto.getRandomValues(new Uint8Array(24)); return [...r].map(b => A[b % A.length]).join(''); }
let syncKeyCache = null;
async function syncKeys(code) {
  if (syncKeyCache && syncKeyCache.code === code) return syncKeyCache;
  const te = new TextEncoder(), base = await crypto.subtle.importKey('raw', te.encode(code), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: te.encode('second-b-brain-sync-v1'), iterations: 200000, hash: 'SHA-256' }, base, 384));
  const key = await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']);
  return syncKeyCache = { code, key, id: [...bits.slice(32, 48)].map(b => b.toString(16).padStart(2, '0')).join('') };
}
async function seal(key, text) { const iv = crypto.getRandomValues(new Uint8Array(12)), ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(text))); const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12); return bytesToB64(out); }
async function unseal(key, b64) { const raw = b64ToBytes(b64); return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.slice(0, 12) }, key, raw.slice(12))); }
const byId = (a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
const syncPayload = () => JSON.stringify({ v: 1, sessions: S.sessions.filter(x => !x.sample).sort(byId), papers: S.papers.slice().sort(byId), categories: S.categories, catsAt: S.catsAt || 0, deleted: S.deleted, weekStartsOn: S.weekStartsOn });
function mergeRemote(r) {
  if (!Core.validState(r)) throw new Error('bad data');
  const m = Core.mergeRecords({ sessions: S.sessions, papers: S.papers, deleted: S.deleted }, r, Date.now());
  S.sessions = m.sessions; S.papers = m.papers; S.deleted = m.deleted;
  if ((r.catsAt || 0) > (S.catsAt || 0) && r.categories.length) { S.categories = r.categories; S.catsAt = r.catsAt; }
  if (!paper(S.paperId)) S.paperId = (S.papers[0] || {}).id || '';
  if (!S.categories.some(c => c.id === S.timer.cat) && !timerActive()) S.timer.cat = S.categories[0].id;
  if (S.filter !== 'all' && !S.categories.some(c => c.id === S.filter)) S.filter = 'all';
  snap = null; stamp(); persist();
}
let syncing = false, syncTimer = 0, syncAgain = false;
const syncUrl = () => (S && S.sync.url) || DEFAULT_SYNC_URL;
let lastSynced = '';
function queueSync() { if (!syncUrl() || !S.sync.code || syncPayload() === lastSynced) return; clearTimeout(syncTimer); syncTimer = setTimeout(() => syncNow(true), 4000); }
async function syncNow(quiet) {
  const SYNC_URL = S && syncUrl();
  if (!SYNC_URL || !S.sync.code || !window.crypto || !crypto.subtle) return false;
  if (syncing) { syncAgain = true; return false; }
  syncing = true; let ok = false;
  try {
    const { key, id } = await syncKeys(S.sync.code);
    for (let attempt = 0; attempt < 4 && !ok; attempt++) {
      const g = await fetch(SYNC_URL + '?id=' + id, { cache: 'no-store' }); if (!g.ok) throw new Error('get ' + g.status);
      const cur = await g.json(); let remote = '';
      if (cur.data) {
        remote = await unseal(key, cur.data); const before = syncPayload();
        mergeRemote(JSON.parse(remote));
        if (syncPayload() !== before && !document.querySelector('dialog[open]')) render();
      }
      if (syncPayload() === remote) { ok = true; break; }
      const p = await fetch(SYNC_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, version: cur.version || null, data: await seal(key, syncPayload()) }) });
      if (p.status === 409) continue;
      if (!p.ok) throw new Error('put ' + p.status);
      ok = true;
    }
    if (ok) { S.sync.last = Date.now(); lastSynced = syncPayload(); persist(); }
    else throw new Error('busy');
  } catch (_) { if (!quiet) toast('Could not sync right now. Your changes are safe on this device.'); }
  syncing = false;
  if (syncAgain) { syncAgain = false; queueSync(); }
  return ok;
}
/* Accepts "sync.example.com", a full address, or a pasted "address code" pair from another device. */
function readServer(text) {
  const parts = String(text || '').trim().split(/\s+/), raw = parts[0] || '', code = cleanCode(parts.slice(1).join(''));
  let u; try { u = new URL(/^https?:\/\//i.test(raw) ? raw : (/^(localhost|127\.0\.0\.1)(:|\/|$)/i.test(raw) ? 'http://' : 'https://') + raw); } catch (_) { return null; }
  const local = u.hostname === 'localhost' || u.hostname === '127.0.0.1';
  if (!u.hostname.includes('.') && !local) return null;
  if (u.protocol !== 'https:' && !local) return null;
  return { url: u.origin + (u.pathname === '/' ? '/api/sync' : u.pathname.replace(/\/+$/, '')), code: code.length >= 16 ? code : '' };
}
async function serverAnswers(url) {
  try { const r = await fetch(url + '?id=' + '0'.repeat(32), { cache: 'no-store' }); return r.ok && 'data' in (await r.json()); } catch (_) { return false; }
}
function syncHtml() {
  const url = syncUrl(), host = url ? esc(url.replace(/^https?:\/\//, '')) : '';
  const guide = `<a href="${SYNC_GUIDE}" target="_blank" rel="noopener noreferrer">How to set up your own sync server ↗</a>`;
  if (!url) return `<p class="muted small">Keep your phone and laptop in step with your own small sync server. Your data is encrypted on this device before it is sent, so the server only ever stores scrambled text.</p>
    <form id="syncServerForm" class="rowb"><input id="syncServer" maxlength="300" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Your sync server address" aria-label="Sync server address"><button class="btn" type="submit">Use it</button></form>
    <p class="muted small">${guide} It is free and takes about five minutes. Already set up on another device? Paste what “Copy setup” gave you.</p>`;
  if (!S.sync.code) return `<p class="muted small">Server: <b>${host}</b>${S.sync.url ? ' · <button class="textbtn" id="syncForget">Change</button>' : ''}</p>
    <div class="btns"><button class="btn" id="syncStart">Turn on sync</button></div>
    <form id="syncJoin" class="rowb"><input id="syncCode" maxlength="40" autocomplete="off" autocapitalize="characters" placeholder="Have a code from another device?" aria-label="Sync code"><button class="btn" type="submit">Connect</button></form>`;
  return `<p class="muted small">Sync is on${S.sync.last ? ' · last synced ' + new Date(S.sync.last).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : ''} · ${host}. Use this code on your other device. Keep it private: anyone with it can read your data.</p>
    <p class="sync-code selectable" id="syncShown">${esc(showCode(S.sync.code))}</p>
    <div class="btns"><button class="btn" id="syncCopy">Copy setup</button><button class="btn" id="syncGo">Sync now</button><button class="btn danger" id="syncOff">Turn off on this device</button></div>`;
}
function wireSync(d) {
  const box = $('#syncBox', d), redraw = () => { box.innerHTML = syncHtml(); };
  const begin = async code => {
    if (S.sample) { S.sessions = S.sessions.filter(x => !x.sample); S.sample = false; }
    S.sync.code = code; S.sync.last = 0; syncKeyCache = null; save(); redraw();
    const ok = await syncNow(false); redraw(); if (ok) toast('Sync is on.');
  };
  box.addEventListener('click', e => {
    const id = (e.target.closest('button') || {}).id;
    if (id === 'syncStart') begin(newSyncCode());
    if (id === 'syncGo') syncNow(false).then(ok => { redraw(); if (ok) toast('Synced.'); });
    if (id === 'syncCopy') { const text = syncUrl() + ' ' + showCode(S.sync.code); (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => toast('Copied. Paste it into Settings on your other device.'), () => toast('Select the code and copy it.')); }
    if (id === 'syncOff') { if (!confirm('Stop syncing on this device? Your data stays here, and your other devices keep theirs.')) return; S.sync.code = ''; S.sync.last = 0; syncKeyCache = null; persist(); redraw(); }
    if (id === 'syncForget') { S.sync = { url: '', code: '', last: 0 }; syncKeyCache = null; persist(); redraw(); }
  });
  box.addEventListener('submit', async e => {
    e.preventDefault();
    if (e.target.id === 'syncServerForm') {
      const got = readServer($('#syncServer', d).value);
      if (!got) return toast('Enter the address of your sync server, starting with https://');
      const btn = $('button', e.target); btn.disabled = true; btn.textContent = 'Checking…';
      const ok = await serverAnswers(got.url);
      if (!ok) { btn.disabled = false; btn.textContent = 'Use it'; return toast('No sync server answered at that address.'); }
      S.sync = { url: got.url, code: '', last: 0 }; persist(); redraw();
      if (got.code) begin(got.code);
      return;
    }
    const code = cleanCode($('#syncCode', d).value);
    if (code.length < 16) return toast('That code looks too short.');
    begin(code);
  });
}

/* ── events ────────────────────────────────────────────────── */
document.addEventListener('click', e => {
  const at = s => e.target.closest(s); let b;
  if (b = at('[data-tab]')) { S.tab = b.dataset.tab; save(); render(); window.scrollTo(0, 0); return; }
  if (b = at('[data-theme-toggle]')) { setTheme(document.documentElement.dataset.theme !== 'dark'); render(); return; }
  if (b = at('[data-period]')) { S.period = b.dataset.period; S.weekOffset = 0; save(); render(); return; }
  if (b = at('[data-month]')) { const now = today(); S.period = 'month'; S.weekOffset = (Number(b.dataset.month.slice(0, 4)) - Number(now.slice(0, 4))) * 12 + Number(b.dataset.month.slice(5)) - Number(now.slice(5, 7)); save(); render(); return; }
  if (b = at('[data-rate]')) { S.asked = true; save(); render(); return feedbackDialog(b.dataset.rate); }
  if (b = at('[data-paper]')) { S.paperId = b.dataset.paper; S.prompt = 0; save(); render(); window.scrollTo(0, 0); return; }
  if (b = at('[data-filter-go]')) { S.filter = b.dataset.filterGo; S.tab = 'progress'; save(); render(); return; }
  if (b = at('[data-quick-cat]')) return sessionDialog(null, today(), b.dataset.quickCat);
  if (b = at('[data-week]')) { S.weekOffset = Math.min(0, (S.weekOffset || 0) + Number(b.dataset.week)); save(); render(); return; }
  if (b = at('[data-filter]')) { S.filter = b.dataset.filter; save(); render(); return; }
  if (b = at('[data-session]')) { const x = S.sessions.find(o => o.id === b.dataset.session); if (x) sessionDialog(x); return; }
  if (b = at('[data-add-on]')) return sessionDialog(null, b.dataset.addOn);
  if (b = at('[data-day]')) return dayDialog(b.dataset.day);
    if (b = at('[data-prompt]')) { S.prompt = Math.max(0, Math.min(PROMPTS.length - 1, (S.prompt || 0) + Number(b.dataset.prompt))); save(); render(); return; }
  if (b = at('[data-del-note]')) { const p = currentPaper(), before = p.notes; p.notes = p.notes.filter(n => n.id !== b.dataset.delNote); save(); render(); toast('Note deleted.', () => { p.notes = before; save(); render(); }); return; }
  if (b = at('[data-toggle-cat]')) { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on); b.classList.toggle('selected', on); return; }
  if (!(b = at('[data-act]'))) return;
  const act = b.dataset.act;
  if (act === 'start') return startFocus(($('#focusCategory') || {}).value);
  if (act === 'discard') { const was = S.timer; if (was.running) { was.accumulated = timerMs(); was.running = false; } resetTimer(); save(); render(); toast('Session discarded.', () => { S.timer = was; save(); render(); }); return; }
  if (act === 'history') { S.tab = 'progress'; S.openSessions = true; save(); render(); const el = $('.session-details'); if (el) el.scrollIntoView(); return; }
  if (act === 'editPaper') return paperDialog(currentPaper());
  if (act === 'copyCard') { const text = paperCard(currentPaper()); (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => toast('Card copied.'), () => toast('Copy is not available in this browser.')); return; }
  if (act === 'pause') return pauseFocus();
  if (act === 'finish') return finishFocus();
  if (act === 'settings') return settingsDialog();
  if (act === 'addSession') return sessionDialog(null);
  if (act === 'addPaper') return paperDialog(null);
  if (act === 'focusPaper') {
    const p = currentPaper(), cat = (S.categories.find(c => c.id === 'research') || S.categories.find(c => /research|read/i.test(c.name)) || S.categories[0]).id;
    if (timerActive() && S.timer.paperId !== p.id) return toast('Finish your current session first.');
    return startFocus(cat, p.id);
  }
  if (act === 'randomise') { const p = Core.pickPaper(S.papers, S.paperId); if (!p) return toast('Every paper is finished. Add a new one to your library.'); S.paperId = p.id; S.prompt = 0; save(); render(); return; }
  if (act === 'copyCitation') { const text = Core.citation(currentPaper()); (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => toast('Citation copied.'), () => dialog(`<h2>Citation</h2><p class="lead selectable">${esc(text)}</p><div class="foot"><button class="btn dark" data-close>Close</button></div>`)); return; }
  if (act === 'begin' || act === 'sample') {
    const keep = [...document.querySelectorAll('[data-toggle-cat][aria-pressed="true"]')].map(x => x.dataset.toggleCat);
    if (!keep.length) return toast('Keep at least one thing to track.');
    S.categories = S.categories.filter(c => keep.includes(c.id)); S.timer.cat = S.categories[0].id; S.onboarded = true; S.seenVersion = VERSION; S.firstUse = Date.now();
    if (act === 'sample') addSampleData();
    save(); render(); window.scrollTo(0, 0); return;
  }
  if (act === 'exportNow') { S.lastBackup = Date.now(); save(); download('second-b-brain-backup-' + today() + '.json', JSON.stringify(S, null, 2)); render(); toast('Backup downloaded. Keep it somewhere safe.'); return; }
  if (act === 'snoozeBackup') { S.backupSnooze = Date.now(); save(); render(); return; }
  if (act === 'dismissRate') { S.asked = true; save(); render(); return; }
  if (act === 'dismissNew') { S.seenVersion = VERSION; save(); render(); return; }
  if (act === 'feedback') return feedbackDialog('');
  if (act === 'recap') return recapDialog();
  if (act === 'clearSample') { S.sessions = S.sessions.filter(x => !x.sample); S.sample = false; save(); render(); toast('Sample data cleared. This space is yours now.'); return; }
  if (act === 'dismissInstall') { S.installDismissed = true; save(); render(); return; }
  if (act === 'install') { if (installEvent) { installEvent.prompt(); installEvent = null; S.installDismissed = true; save(); render(); } else toast('Use your browser menu: “Install app” or “Add to Home Screen”.'); return; }
  if (act === 'allowNotify') { Notification.requestPermission().then(p => { toast(p === 'granted' ? 'Notifications are on for finished targets.' : 'Notifications stay off.'); render(); }); return; }
  if (act === 'undo') { const u = toastUndo; toastUndo = null; $('#toast').classList.remove('on'); if (u) u(); return; }
});
document.addEventListener('submit', e => {
  const f = e.target;
  if (f.id === 'smartLogForm') {
    e.preventDefault();
    const text = $('#smartLogText').value.trim(), mins = Core.parseMinutes(text), cat = $('#logCat').value;
    if (!mins) return toast('Add how long, like “45 mins” or “2-4pm”.');
    const start = new Date(Date.now() - mins * 60000);
    S.sessions.push({ id: uid(), date: today(), start: iso(start) === today() ? pad(start.getHours()) + ':' + pad(start.getMinutes()) : '', end: '', ms: mins * 60000, cat, note: text, paperId: '' });
    S.drafts.log = ''; save(); render(); toast('Logged ' + hm(mins * 60000) + ' of ' + CAT(cat).name + '.');
  }
  if (f.id === 'noteForm') {
    e.preventDefault();
    const text = $('#noteText').value.trim(); if (!text) return;
    currentPaper().notes.push({ id: uid(), text, kind: $('#noteKind').value, page: $('#notePage').value.trim(), at: Date.now() });
    S.drafts.note = ''; save(); render(); toast('Saved to this paper.');
  }
  if (f.id === 'welcomeAdd') {
    e.preventDefault();
    const pressed = [...document.querySelectorAll('[data-toggle-cat]')].filter(x => x.getAttribute('aria-pressed') !== 'true').map(x => x.dataset.toggleCat);
    if (addCategory($('#welcomeNew').value)) { render(); pressed.forEach(id => { const el = document.querySelector(`[data-toggle-cat="${id}"]`); if (el) { el.setAttribute('aria-pressed', 'false'); el.classList.remove('selected'); } }); }
  }
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'smartLogText') {
    S.drafts.log = t.value; save();
    const mins = Core.parseMinutes(t.value); $('#logHint').textContent = mins ? '= ' + hm(mins * 60000) : '';
    const guess = Core.guessCategory(t.value, S.categories); if (guess) $('#logCat').value = guess;
  }
  if (t.id === 'libSearch') { const q = t.value.trim().toLowerCase(); let n = 0; document.querySelectorAll('.lib-item').forEach(el => { const hit = !q || el.dataset.find.includes(q); el.hidden = !hit; if (hit) n++; }); $('#libEmpty').hidden = n > 0; }
  if (t.id === 'noteText') { S.drafts.note = t.value; save(); }
  if (t.dataset.answer) { currentPaper().answers[t.dataset.answer] = t.value; save(); }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'focusCategory') { S.timer.cat = t.value; save(); render(); }
  if (t.id === 'focusTarget') { S.timer.target = Number(t.value); save(); render(); const m = $('.timer-more'); if (m) m.open = true; }
  if (t.id === 'paperSelect') { S.paperId = t.value; S.prompt = 0; S.openLibrary = true; save(); render(); }
  if (t.id === 'paperStatus') { currentPaper().status = t.value; S.openLibrary = true; save(); render(); }
});
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e; });
window.addEventListener('storage', e => { if (e.key === KEY && e.newValue && !document.querySelector('dialog[open]')) { S = load(); snap = null; stamp(); render(); } });
document.addEventListener('toggle', e => { const t = e.target, k = t.classList && (t.classList.contains('library') ? 'openLib' : t.classList.contains('session-details') ? 'openSessions' : t.classList.contains('paper-library') ? 'openLibrary' : t.classList.contains('library') ? 'openLib' : t.classList.contains('research-next') ? 'openNotes' : ''); if (k) { S[k] = t.open; save(); } }, true);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { tick(); syncNow(true); } });

if (COUNTER_CODE && location.protocol === 'https:') { const g = document.createElement('script'); g.async = true; g.src = 'https://gc.zgo.at/count.js'; g.dataset.goatcounter = 'https://' + COUNTER_CODE + '.goatcounter.com/count'; document.head.appendChild(g); }
S = load();
stamp();
S.visits = (S.visits || 0) + 1;
if (!S.firstUse) S.firstUse = Date.now();
if (S.onboarded && !S.seenVersion) S.seenVersion = 'earlier';
persist();
applyLite();
render();
syncNow(true);
/* Home-screen shortcuts open the app with ?do=focus or ?do=log. */
try {
  const todo = new URLSearchParams(location.search).get('do');
  if (todo && S.onboarded) {
    history.replaceState(null, '', location.pathname);
    if (todo === 'focus' && !timerActive()) startFocus();
    if (todo === 'log') { S.tab = 'focus'; render(); const el = $('#smartLogText'); if (el) el.focus(); }
  }
} catch (_) {}
setInterval(tick, 1000);
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === '127.0.0.1' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => {});

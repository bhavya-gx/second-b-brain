/* Second B Brain: a deep focus timer, heat maps of your work, and a research reading space.
   Everything is saved in this browser only. There is no account and no server. */
'use strict';
const { pad, iso, today, addDays, weekStart, hm, clock } = Core;
const KEY = 'sbb.v1';
const VERSION = '1.0.0';
const $ = (s, el) => (el || document).querySelector(s);
const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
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
    paperId: 'starter0', prompt: 0, drafts: {}
  };
}
function normalise(s) {
  const base = freshState();
  for (const k of Object.keys(base)) if (!(k in s)) s[k] = base[k];
  s.timer = Object.assign(base.timer, s.timer || {});
  s.papers.forEach(p => { p.answers = p.answers || {}; p.notes = p.notes || []; p.status = STATUSES.includes(p.status) ? p.status : 'Not started'; });
  if (!s.categories.length) s.categories = base.categories;
  s.drafts = s.drafts || {};
  return s;
}
let S;
let storageOK = true;
function load() {
  try { const raw = localStorage.getItem(KEY); if (raw) { const v = JSON.parse(raw); if (Core.validState(v)) return normalise(v); } } catch (_) {}
  return freshState();
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); storageOK = true; }
  catch (_) { if (storageOK) toast('Could not save in this browser. Export a backup from Settings.'); storageOK = false; }
}
const CAT = id => S.categories.find(c => c.id === id) || { id: '', name: 'other', color: '#8a8f9c' };
const catOptions = sel => S.categories.map(c => `<option value="${esc(c.id)}" ${c.id === sel ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
const paper = id => S.papers.find(p => p.id === id);
const currentPaper = () => paper(S.paperId) || S.papers[0] || null;
const paperMs = id => S.sessions.reduce((n, x) => n + (x.paperId === id ? x.ms : 0), 0);

/* ── small UI helpers ──────────────────────────────────────── */
let toastTimer;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 2600); }
function dialog(html, onOpen) {
  const d = document.createElement('dialog');
  d.className = 'sheet'; d.innerHTML = html; document.body.appendChild(d);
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
function startFocus(cat, paperId) {
  const t = S.timer;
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
    const ring = $('#ring');
    if (ring) ring.style.setProperty('--p', (t.target ? Math.min(1, ms / (t.target * 60000)) : (ms % 3600000) / 3600000) * 360 + 'deg');
    const st = $('#ringStatus');
    if (st) st.textContent = t.target ? (ms >= t.target * 60000 ? 'Target reached' : t.target + ' min target') : 'Elapsed time';
  }
  document.title = S.timer.running ? clock(timerMs()) + ' · Second B Brain' : 'Second B Brain';
}

/* ── screens ───────────────────────────────────────────────── */
function nav() {
  return `<header class="navigation"><nav class="tabs" aria-label="Views">${[['focus', 'focus'], ['progress', 'progress'], ['research', 'research']].map(([k, l]) =>
    `<button data-tab="${k}" class="${S.tab === k ? 'on' : ''}" aria-current="${S.tab === k ? 'page' : 'false'}">${l}</button>`).join('')}</nav>
    <button class="iconbtn" data-act="settings" aria-label="Settings and backup" title="Settings and backup">⚙︎</button></header>`;
}
function focusCard() {
  const t = S.timer, active = timerActive(), c = CAT(t.cat), p = paper(t.paperId);
  if (!active) {
    return `<section class="card focus" style="--c:${esc(c.color)}"><div class="rowb"><h2>deep focus</h2><small>Ready when you are</small></div>
      <div class="focus-row"><label class="sr-only" for="focusCat">Category</label><select id="focusCat">${catOptions(t.cat)}</select>
      <button class="btn dark" data-act="start">▶ Start focus</button></div>
      <div class="targets" role="group" aria-label="Session target">${[[0, 'No target'], [25, '25 min'], [50, '50 min'], [90, '90 min']].map(([m, l]) =>
        `<button data-target="${m}" aria-pressed="${t.target === m}">${l}</button>`).join('')}</div></section>`;
  }
  return `<section class="card focus running" style="--c:${esc(c.color)}"><div class="rowb"><h2>deep focus</h2><small>${t.running ? '● in progress' : 'Paused'}</small></div>
    <div class="focus-live"><div class="focus-meta"><span class="pill">${esc(c.name)}</span>${p ? `<p class="reading">Reading: ${esc(p.title)}</p>` : ''}</div>
    <div class="ring" id="ring"><div class="ring-face"><div class="clock" id="clock">${clock(timerMs())}</div><small id="ringStatus">Elapsed time</small></div></div></div>
    <div class="focus-actions"><button class="btn glass" data-act="${t.running ? 'pause' : 'start'}">${t.running ? '❚❚ Pause' : '▶ Resume'}</button>
    <button class="btn dark" data-act="finish">✓ Finish</button></div></section>`;
}
function mixBar(from, to) {
  const rows = S.categories.map(c => ({ c, ms: S.sessions.reduce((n, x) => n + (x.cat === c.id && x.date >= from && x.date <= to ? x.ms : 0), 0) })).filter(r => r.ms > 0);
  const total = rows.reduce((n, r) => n + r.ms, 0);
  if (!total) return '<p class="muted small">Finish a session to see where your time goes.</p>';
  return `<div class="mix" role="img" aria-label="${esc(rows.map(r => r.c.name + ' ' + hm(r.ms)).join(', '))}">${rows.map(r => `<i style="width:${r.ms / total * 100}%;background:${esc(r.c.color)}"></i>`).join('')}</div>
    <div class="mix-key">${rows.map(r => `<span><i style="background:${esc(r.c.color)}"></i>${esc(r.c.name)} <b>${hm(r.ms)}</b></span>`).join('')}</div>`;
}
function focusScreen() {
  const d = today(), ws = weekStart(d, S.weekStartsOn), totals = Core.dayTotals(S.sessions);
  const week = Array.from({ length: 7 }, (_, i) => totals[addDays(ws, i)] || 0).reduce((a, b) => a + b, 0);
  const draft = S.drafts.log || '', mins = Core.parseMinutes(draft);
  return `<main class="stage">${focusCard()}
    <section class="card"><div class="rowb"><h2>Your time</h2><button class="textbtn" data-tab="progress">Explore ↗</button></div>
      <div class="totals"><div><span>Today</span><strong>${hm(totals[d])}</strong></div><div><span>Yesterday</span><strong>${hm(totals[addDays(d, -1)])}</strong></div><div><span>This week</span><strong>${hm(week)}</strong></div></div>
      <p class="eyebrow dark">This week’s mix</p>${mixBar(ws, addDays(ws, 6))}</section>
    <section class="card"><div class="rowb"><h2>Already did the work?</h2><small id="logHint">${mins ? '= ' + hm(mins * 60000) : ''}</small></div>
      <form id="logForm"><label class="sr-only" for="logText">What did you do, and for how long?</label>
      <textarea id="logText" rows="2" maxlength="300" placeholder="e.g. 45 mins reading, or 2-4pm build">${esc(draft)}</textarea>
      <div class="rowb"><select id="logCat" aria-label="Category"><option value="">Pick category</option>${catOptions(Core.guessCategory(draft, S.categories))}</select><button class="btn dark" type="submit">Log it</button></div>
      <p class="muted small">Write the time the way you would in your notes. It counts in your charts and heat map.</p></form></section></main>`;
}
function heatCard(totals) {
  const end = today(), cols = Core.heatmap(totals, end, S.weekStartsOn), st = Core.streaks(totals, end);
  const labels = Array.from({ length: 7 }, (_, i) => i % 2 ? DAYS[(S.weekStartsOn + i) % 7] : '');
  let last = -1;
  const months = cols.map((col, i) => { const m = new Date(col[0].date + 'T12:00:00').getMonth(); if (m !== last && new Date(col[0].date + 'T12:00:00').getDate() <= 7) { last = m; return `<span style="grid-column:${i + 1}">${MONTHS[m]}</span>`; } return ''; }).join('');
  return `<section class="card heat"><div class="rowb"><h2>Your year</h2><small>${S.filter === 'all' ? 'All focused time' : esc(CAT(S.filter).name) + ' only'}</small></div>
    <div class="stats"><div><strong>${hm(st.total)}</strong><small>tracked</small></div><div><strong>${st.active}</strong><small>active days</small></div><div><strong>${st.current}d</strong><small>current streak</small></div><div><strong>${st.longest}d</strong><small>longest streak</small></div></div>
    <div class="hm-scroll" id="hmScroll"><div class="hm-wrap"><div class="hm-days">${labels.map(l => `<span>${l}</span>`).join('')}</div><div>
      <div class="hm-months" style="grid-template-columns:repeat(${cols.length},var(--cell))">${months}</div>
      <div class="hm-grid">${cols.map(col => `<div class="hm-col">${col.map(c => c.future ? '<i class="hm-cell future"></i>' : `<button class="hm-cell l${c.level}" data-day="${c.date}" aria-label="${esc(longDate(c.date))}: ${hm(c.ms)}"></button>`).join('')}</div>`).join('')}</div></div></div></div>
    <div class="rowb hm-foot"><span class="legend">Less ${[0, 1, 2, 3, 4].map(l => `<i class="hm-cell l${l}"></i>`).join('')} More</span><small>${st.best ? 'Best day ' + shortDate(st.best) + ' · ' + hm(totals[st.best]) : 'Tap a day for its sessions'}</small></div></section>`;
}
function rhythmCard() {
  const from = addDays(today(), -55), list = S.sessions.filter(x => S.filter === 'all' || x.cat === S.filter);
  const hours = Core.hourProfile(list, from), peak = Math.max(...hours);
  if (!peak) return '';
  const top = hours.map((m, h) => [m, h]).filter(x => x[0] > 0).sort((a, b) => b[0] - a[0]).slice(0, 3).map(x => (x[1] % 12 || 12) + (x[1] < 12 ? 'am' : 'pm'));
  const byDay = new Array(7).fill(0);
  list.forEach(x => { if (x.date >= from) byDay[new Date(x.date + 'T12:00:00').getDay()] += x.ms; });
  const total = hours.reduce((a, b) => a + b, 0), before = hours.slice(0, 12).reduce((a, b) => a + b, 0), late = hours.slice(21).reduce((a, b) => a + b, 0);
  return `<section class="card"><div class="rowb"><h2>When you work</h2><small>Last 8 weeks</small></div>
    <div class="stats"><div><strong>${top.join(' · ')}</strong><small>peak hours</small></div><div><strong>${DAYS[byDay.indexOf(Math.max(...byDay))]}</strong><small>busiest day</small></div><div><strong>${Math.round(before / total * 100)}%</strong><small>before noon</small></div><div><strong>${Math.round(late / total * 100)}%</strong><small>after 9pm</small></div></div>
    <div class="hours" role="img" aria-label="Minutes worked by hour of day">${hours.map((m, h) => `<i style="height:${Math.max(2, m / peak * 100)}%" title="${h}:00 · ${hm(m * 60000)}"></i>`).join('')}</div>
    <div class="hours-axis"><span>12am</span><span>6am</span><span>12pm</span><span>6pm</span><span>11pm</span></div></section>`;
}
function sessionRow(x) {
  const c = CAT(x.cat), p = paper(x.paperId);
  return `<button class="session" data-session="${esc(x.id)}"><i style="background:${esc(c.color)}"></i><span><b>${hm(x.ms)}</b> ${esc(c.name)}${x.note ? ' · ' + esc(x.note) : p ? ' · ' + esc(p.title) : ''}</span><small>${esc(longDate(x.date))}${x.start ? ' · ' + esc(x.start) : ''}</small></button>`;
}
function progressScreen() {
  const ws = addDays(weekStart(today(), S.weekStartsOn), 7 * Math.min(0, S.weekOffset || 0)), we = addDays(ws, 6), f = S.filter;
  const totals = Core.dayTotals(S.sessions, f), days = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
  const sum = from => Array.from({ length: 7 }, (_, i) => totals[addDays(from, i)] || 0).reduce((a, b) => a + b, 0);
  const total = sum(ws), prev = sum(addDays(ws, -7)), peak = Math.max(3600000, ...days.map(d => totals[d] || 0));
  const list = S.sessions.filter(x => x.date >= ws && x.date <= we && (f === 'all' || x.cat === f)).sort((a, b) => (b.date + (b.start || '')).localeCompare(a.date + (a.start || '')));
  return `<main class="stage"><div class="weeknav"><button class="iconbtn" data-week="-1" aria-label="Previous week">‹</button><div><b>${S.weekOffset ? (S.weekOffset === -1 ? 'Last week' : 'Week of ' + shortDate(ws)) : 'This week'}</b><small>${shortDate(ws)} to ${shortDate(we)}</small></div><button class="iconbtn" data-week="1" aria-label="Next week" ${S.weekOffset >= 0 ? 'disabled' : ''}>›</button></div>
    <div class="filters" role="group" aria-label="Filter by category"><button data-filter="all" aria-pressed="${f === 'all'}">All</button>${S.categories.map(c => `<button data-filter="${esc(c.id)}" aria-pressed="${f === c.id}"><i style="background:${esc(c.color)}"></i>${esc(c.name)}</button>`).join('')}</div>
    <section class="card hours-card"><div class="rowb"><div><p class="eyebrow">${f === 'all' ? 'Focused time' : esc(CAT(f).name) + ' time'}</p><strong class="big">${hm(total)}</strong></div><div class="compare"><b>${hm(prev)}</b><small>week before</small></div></div>
      <div class="bars">${days.map(d => { const ms = totals[d] || 0, fut = d > today(); return `<button class="bar ${d === today() ? 'today' : ''}" data-day="${d}" ${fut ? 'disabled' : ''} aria-label="${esc(longDate(d))}: ${fut ? 'not yet' : hm(ms)}"><span>${fut ? '·' : hm(ms)}</span><div><i style="height:${ms / peak * 100}%"></i></div><span>${DAYS[new Date(d + 'T12:00:00').getDay()]}</span></button>`; }).join('')}</div>
      <p class="caption">Tap a day for its sessions.</p></section>
    <section class="card"><div class="rowb"><h2>Where it went</h2><small>${list.length} session${list.length === 1 ? '' : 's'}</small></div>${mixBar(ws, we)}</section>
    ${heatCard(totals)}${rhythmCard()}
    <section class="card"><div class="rowb"><h2>Sessions</h2><button class="btn" data-act="addSession">+ Add time</button></div>${list.length ? list.map(sessionRow).join('') : '<p class="muted small">No sessions in this week yet.</p>'}</section></main>`;
}
function researchScreen() {
  const p = currentPaper();
  if (!p) return `<main class="stage"><section class="card"><h2>Your reading list is empty</h2><p class="muted">Add a paper you want to read. Randomise then picks one for you each time.</p><button class="btn dark" data-act="addPaper">+ Add a paper</button></section></main>`;
  const i = Math.min(S.prompt || 0, PROMPTS.length - 1), [key, question] = PROMPTS[i], done = PROMPTS.filter(q => (p.answers[q[0]] || '').trim()).length;
  const read = S.papers.filter(x => x.status === 'Finished').length, going = S.papers.filter(x => /^Pass/.test(x.status)).length;
  return `<main class="stage">
    <section class="card paper"><div class="rowb"><span class="eyebrow">Current paper · ${esc(p.status)}</span><button class="textbtn light" data-act="randomise">Randomise ↻</button></div>
      <p class="topic">${esc([p.topic, p.year].filter(Boolean).join(' · '))}</p><h2 class="paper-title">${esc(p.title)}</h2><p class="authors">${esc(p.authors || '')}</p>
      <div class="paper-actions">${/^https?:\/\//.test(p.link || '') ? `<a class="btn link" href="${esc(p.link)}" target="_blank" rel="noopener noreferrer">Open paper ↗</a>` : ''}<button class="btn dark" data-act="focusPaper">Start focus</button></div>
      <div class="paper-meta"><label>Reading progress <select id="paperStatus">${STATUSES.map(s => `<option ${p.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></label><small>${hm(paperMs(p.id))} focused on this paper</small></div></section>
    <section class="card question"><div class="rowb"><h2>One question at a time</h2><small>${i + 1}/${PROMPTS.length} · ${done} answered</small></div><div class="progressline"><i style="width:${(i + 1) / PROMPTS.length * 100}%"></i></div>
      <label for="answer" class="q">${esc(question)}</label><textarea id="answer" data-answer="${key}" rows="4" maxlength="4000" placeholder="Type your answer. It saves as you write.">${esc(p.answers[key] || '')}</textarea>
      <div class="rowb"><small id="answerState">Saved on this device</small><span><button class="btn glass" data-prompt="-1" ${i === 0 ? 'disabled' : ''}>Back</button> <button class="btn dark" data-prompt="1" ${i === PROMPTS.length - 1 ? 'disabled' : ''}>Next →</button></span></div></section>
    <section class="card"><div class="rowb"><h2>Notes & citations</h2><button class="btn" data-act="copyCitation">Copy citation</button></div>
      <form id="noteForm"><label class="sr-only" for="noteText">Note or quote</label><textarea id="noteText" rows="2" maxlength="2000" placeholder="A note, or a quote you want to cite…">${esc(S.drafts.note || '')}</textarea>
      <div class="rowb"><span class="inline"><select id="noteKind" aria-label="Type"><option value="note">Note</option><option value="quote">Quote</option></select><input id="notePage" inputmode="numeric" maxlength="12" placeholder="Page" aria-label="Page"></span><button class="btn dark" type="submit">Save</button></div></form>
      ${p.notes.length ? p.notes.slice().reverse().map(n => `<div class="note ${n.kind === 'quote' ? 'quote' : ''}"><p>${n.kind === 'quote' ? '“' + esc(n.text) + '”' : esc(n.text)}</p><small>${n.kind === 'quote' ? 'Quote' : 'Note'}${n.page ? ' · p. ' + esc(n.page) : ''}<button class="textbtn" data-del-note="${esc(n.id)}">Delete</button></small></div>`).join('') : '<p class="muted small">Notes and quotes for this paper will collect here, with page numbers.</p>'}</section>
    <section class="card"><div class="rowb"><h2>Your library</h2><button class="btn" data-act="addPaper">+ Add paper</button></div>
      <p class="muted small">${S.papers.length} papers · ${read} finished · ${going} in progress</p>
      ${S.papers.map(x => `<button class="session ${x.id === p.id ? 'current' : ''}" data-paper="${esc(x.id)}"><i class="st s-${x.status.replace(/\s/g, '').toLowerCase()}"></i><span><b>${esc(x.title)}</b></span><small>${esc(x.status)}${x.year ? ' · ' + x.year : ''}</small></button>`).join('')}
      <details class="method"><summary>The three-pass method</summary><p><b>Pass 1 · 5 minutes.</b> Title, abstract, headings, figures, conclusion.</p><p><b>Pass 2 · up to an hour.</b> Read it through, explain the figures, keep one number.</p><p><b>Pass 3.</b> Re-derive the result and test the assumptions.</p><p class="muted small">From “How to Read a Paper” by S. Keshav, in your starter library.</p></details></section></main>`;
}
function welcome() {
  return `<main class="stage welcome"><section class="card"><p class="eyebrow dark">Welcome</p><h1>Second B Brain</h1><p class="lead">A calm place to track the work that matters to you.</p>
    <ul class="features"><li><b>Deep focus</b><span>Start a timer when you sit down to work. It counts every minute.</span></li><li><b>Heat maps</b><span>See your history as a year of coloured days, and spot the slow weeks.</span></li><li><b>Research</b><span>Pick a random paper from your list, answer one question at a time, keep notes and citations.</span></li></ul></section>
    <section class="card"><h2>What do you want to track?</h2><p class="muted small">Keep the ones you like, remove the rest, or add your own. You can change them later in Settings.</p>
    <div class="chips" id="welcomeCats">${S.categories.map(c => `<button data-toggle-cat="${esc(c.id)}" aria-pressed="true"><i style="background:${esc(c.color)}"></i>${esc(c.name)}</button>`).join('')}</div>
    <form id="welcomeAdd" class="rowb"><input id="welcomeNew" maxlength="24" placeholder="Add your own, e.g. writing" aria-label="New category"><button class="btn" type="submit">Add</button></form>
    <button class="btn dark wide" data-act="begin">Start tracking</button><p class="muted small center">Free. No account. Your data stays on this device.</p></section></main>`;
}
function render() {
  const app = $('#app');
  if (!S.onboarded) { app.innerHTML = welcome(); return; }
  app.innerHTML = nav() + (S.tab === 'research' ? researchScreen() : S.tab === 'progress' ? progressScreen() : focusScreen());
  const hs = $('#hmScroll'); if (hs) hs.scrollLeft = hs.scrollWidth;
  tick();
}

/* ── dialogs ───────────────────────────────────────────────── */
function dayDialog(date) {
  const rows = S.sessions.filter(x => x.date === date).sort((a, b) => (a.start || '').localeCompare(b.start || ''));
  dialog(`<h2>${esc(longDate(date))}</h2><p class="lead">${hm(rows.reduce((n, x) => n + x.ms, 0))} focused</p>${rows.length ? rows.map(sessionRow).join('') : '<p class="muted">Nothing tracked on this day.</p>'}
    <div class="foot"><button class="btn" data-add-on="${date}">+ Add time</button><button class="btn dark" data-close>Close</button></div>`);
}
function sessionDialog(existing, date) {
  const x = existing || { date: date || today(), start: '', ms: 0, cat: S.timer.cat, note: '' }, m = Math.round(x.ms / 60000);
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
    if (del) del.onclick = () => { if (!confirm('Delete this session? This cannot be undone.')) return; S.sessions = S.sessions.filter(o => o.id !== existing.id); save(); d.close(); document.querySelectorAll('dialog').forEach(o => o.close()); render(); toast('Session deleted.'); };
  });
}
function paperDialog(existing) {
  const p = existing || {};
  dialog(`<h2>${existing ? 'Edit paper' : 'Add a paper'}</h2><form id="paperForm">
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
      else { const n = Object.assign({ id: uid(), status: 'Not started', answers: {}, notes: [], addedAt: Date.now() }, next); S.papers.push(n); S.paperId = n.id; S.prompt = 0; }
      save(); d.close(); render(); toast(existing ? 'Paper updated.' : 'Added to your library.');
    };
    const del = $('#pDelete', d);
    if (del) del.onclick = () => { if (!confirm('Remove this paper and its notes? Time you tracked on it stays in your history.')) return; S.papers = S.papers.filter(o => o.id !== existing.id); if (S.paperId === existing.id) S.paperId = (S.papers[0] || {}).id || ''; save(); d.close(); render(); toast('Paper removed.'); };
  });
}
function categoriesHtml() {
  return S.categories.map(c => `<div class="catrow"><input type="color" value="${esc(c.color)}" data-cat-color="${esc(c.id)}" aria-label="Colour for ${esc(c.name)}"><input value="${esc(c.name)}" maxlength="24" data-cat-name="${esc(c.id)}" aria-label="Category name"><button class="textbtn" data-cat-del="${esc(c.id)}" ${S.categories.length < 2 ? 'disabled' : ''}>Remove</button></div>`).join('');
}
let installEvent = null;
function settingsDialog() {
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent), standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  dialog(`<h2>Settings</h2>
    <h3>Install the app</h3>${standalone ? '<p class="muted small">Installed. You are using the app version.</p>' : ios ? '<p class="muted small">On iPhone or iPad: open this page in Safari, tap <b>Share</b>, then <b>Add to Home Screen</b>.</p>' : `<p class="muted small">Install it like an app. It also works offline.</p><button class="btn" id="installBtn">Install Second B Brain</button>`}
    <h3>Appearance</h3><div class="rowb"><span>Dark mode</span><button class="btn" id="themeBtn">${document.documentElement.dataset.theme === 'dark' ? 'Switch to light' : 'Switch to dark'}</button></div>
    <div class="rowb"><span>Week starts on</span><select id="weekSel"><option value="1" ${S.weekStartsOn === 1 ? 'selected' : ''}>Monday</option><option value="0" ${S.weekStartsOn === 0 ? 'selected' : ''}>Sunday</option></select></div>
    <h3>Categories</h3><div id="catList">${categoriesHtml()}</div><form id="catAdd" class="rowb"><input id="catNew" maxlength="24" placeholder="New category" aria-label="New category"><button class="btn" type="submit">Add</button></form>
    <h3>Your data</h3><p class="muted small">Everything is saved in this browser only: ${S.sessions.length} sessions, ${S.papers.length} papers. Export a backup before clearing browser data or changing phone.</p>
    <div class="btns"><button class="btn" id="exportBtn">Export backup</button><button class="btn" id="importBtn">Restore backup</button><button class="btn danger" id="eraseBtn">Erase everything</button></div><input type="file" id="importFile" accept="application/json,.json" hidden>
    <p class="muted small">Second B Brain ${VERSION} · free and open source</p><div class="foot"><button class="btn dark" data-close>Done</button></div>`, d => {
    const refreshCats = () => { $('#catList', d).innerHTML = categoriesHtml(); };
    const ib = $('#installBtn', d);
    if (ib) ib.onclick = async () => { if (installEvent) { installEvent.prompt(); installEvent = null; } else toast('Use your browser menu: “Install app” or “Add to Home Screen”.'); };
    $('#themeBtn', d).onclick = () => { const dark = document.documentElement.dataset.theme !== 'dark'; document.documentElement.dataset.theme = dark ? 'dark' : 'light'; try { localStorage.setItem('sbb.theme', dark ? 'dark' : 'light'); } catch (_) {} $('#themeBtn', d).textContent = dark ? 'Switch to light' : 'Switch to dark'; };
    $('#weekSel', d).onchange = e => { S.weekStartsOn = Number(e.target.value); save(); };
    d.addEventListener('change', e => {
      const t = e.target;
      if (t.dataset.catColor) { CAT(t.dataset.catColor).color = t.value; save(); }
      if (t.dataset.catName) { const v = t.value.trim(); if (v) { CAT(t.dataset.catName).name = v; save(); } else t.value = CAT(t.dataset.catName).name; }
    });
    d.addEventListener('click', e => {
      const b = e.target.closest('[data-cat-del]'); if (!b) return;
      const id = b.dataset.catDel, used = S.sessions.filter(x => x.cat === id).length;
      if (used && !confirm(`${used} session${used === 1 ? ' uses' : 's use'} this category. They stay in your history as “other”. Remove it?`)) return;
      S.categories = S.categories.filter(c => c.id !== id); if (S.filter === id) S.filter = 'all'; if (S.timer.cat === id && !timerActive()) S.timer.cat = S.categories[0].id; save(); refreshCats();
    });
    $('#catAdd', d).onsubmit = e => { e.preventDefault(); if (addCategory($('#catNew', d).value)) { $('#catNew', d).value = ''; refreshCats(); } };
    $('#exportBtn', d).onclick = () => { download('second-b-brain-backup-' + today() + '.json', JSON.stringify(S, null, 2)); toast('Backup downloaded.'); };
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

/* ── events ────────────────────────────────────────────────── */
document.addEventListener('click', e => {
  const at = s => e.target.closest(s); let b;
  if (b = at('[data-tab]')) { S.tab = b.dataset.tab; save(); render(); window.scrollTo(0, 0); return; }
  if (b = at('[data-target]')) { S.timer.target = Number(b.dataset.target); save(); render(); return; }
  if (b = at('[data-week]')) { S.weekOffset = Math.min(0, (S.weekOffset || 0) + Number(b.dataset.week)); save(); render(); return; }
  if (b = at('[data-filter]')) { S.filter = b.dataset.filter; save(); render(); return; }
  if (b = at('[data-session]')) { const x = S.sessions.find(o => o.id === b.dataset.session); if (x) sessionDialog(x); return; }
  if (b = at('[data-add-on]')) return sessionDialog(null, b.dataset.addOn);
  if (b = at('[data-day]')) return dayDialog(b.dataset.day);
  if (b = at('[data-paper]')) { if (b.dataset.paper === S.paperId) return paperDialog(paper(S.paperId)); S.paperId = b.dataset.paper; S.prompt = 0; save(); render(); window.scrollTo(0, 0); return; }
  if (b = at('[data-prompt]')) { S.prompt = Math.max(0, Math.min(PROMPTS.length - 1, (S.prompt || 0) + Number(b.dataset.prompt))); save(); render(); return; }
  if (b = at('[data-del-note]')) { const p = currentPaper(); p.notes = p.notes.filter(n => n.id !== b.dataset.delNote); save(); render(); return; }
  if (b = at('[data-toggle-cat]')) { b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'); return; }
  if (!(b = at('[data-act]'))) return;
  const act = b.dataset.act;
  if (act === 'start') return startFocus(($('#focusCat') || {}).value);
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
  if (act === 'begin') {
    const keep = [...document.querySelectorAll('[data-toggle-cat][aria-pressed="true"]')].map(x => x.dataset.toggleCat);
    if (!keep.length) return toast('Keep at least one thing to track.');
    S.categories = S.categories.filter(c => keep.includes(c.id)); S.timer.cat = S.categories[0].id; S.onboarded = true; save(); render(); window.scrollTo(0, 0);
  }
});
document.addEventListener('submit', e => {
  const f = e.target;
  if (f.id === 'logForm') {
    e.preventDefault();
    const text = $('#logText').value.trim(), mins = Core.parseMinutes(text), cat = $('#logCat').value;
    if (!mins) return toast('Add how long, like “45 mins” or “2-4pm”.');
    if (!cat) return toast('Pick a category for this time.');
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
    if (addCategory($('#welcomeNew').value)) { render(); pressed.forEach(id => { const el = document.querySelector(`[data-toggle-cat="${id}"]`); if (el) el.setAttribute('aria-pressed', 'false'); }); }
  }
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'logText') {
    S.drafts.log = t.value; save();
    const mins = Core.parseMinutes(t.value); $('#logHint').textContent = mins ? '= ' + hm(mins * 60000) : '';
    const guess = Core.guessCategory(t.value, S.categories); if (guess) $('#logCat').value = guess;
  }
  if (t.id === 'noteText') { S.drafts.note = t.value; save(); }
  if (t.dataset.answer) { currentPaper().answers[t.dataset.answer] = t.value; save(); }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'focusCat') { S.timer.cat = t.value; save(); render(); }
  if (t.id === 'paperStatus') { currentPaper().status = t.value; save(); render(); }
});
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e; });
window.addEventListener('storage', e => { if (e.key === KEY && e.newValue && !document.querySelector('dialog[open]')) { S = load(); render(); } });
document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });

S = load();
render();
setInterval(tick, 1000);
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === '127.0.0.1' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => {});

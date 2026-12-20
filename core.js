/* Second B Brain: pure logic. No DOM here, so every function can be tested on its own. */
(function (root) {
  'use strict';
  const pad = n => String(n).padStart(2, '0');
  const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const today = () => iso(new Date());
  const addDays = (d, n) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return iso(x); };
  const weekStart = (d, startsOn) => { const x = new Date(d + 'T12:00:00'); return addDays(d, -((x.getDay() - startsOn + 7) % 7)); };

  /* "1h 5m", "45m", "0m" */
  function hm(ms) {
    const m = Math.round((ms || 0) / 60000), h = Math.floor(m / 60);
    return h ? h + 'h ' + (m % 60) + 'm' : m + 'm';
  }
  function clock(ms) {
    const s = Math.max(0, Math.floor(ms / 1000));
    return pad(Math.floor(s / 3600)) + ':' + pad(Math.floor(s / 60) % 60) + ':' + pad(s % 60);
  }

  /* Minutes written in a note: "45 mins reading", "1.5 hours", "1h 30m", "1:30 hrs",
     "half an hour", "an hour", or a clock range such as "2-4pm" or "9:30am to 11am". */
  function parseMinutes(text) {
    const s = String(text || '').toLowerCase();
    const r = /(?<![\d:])(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*(?:-|–|to|till|until)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?(?![\d:])/.exec(s);
    if (r && (r[6] || (r[2] && r[5]))) {
      const to24 = (h, ap) => ap ? (h % 12) + (ap === 'pm' ? 12 : 0) : h;
      const eh = to24(Number(r[4]), r[6]);
      let sh = Number(r[1]);
      if (r[3]) sh = to24(sh, r[3]);
      else if (r[6]) { sh = to24(sh, r[6]); if (sh * 60 + Number(r[2] || 0) >= eh * 60 + Number(r[5] || 0)) sh -= 12; }
      const mins = eh * 60 + Number(r[5] || 0) - (sh * 60 + Number(r[2] || 0));
      if (sh >= 0 && eh <= 23 && mins > 0) return mins;
    }
    let total = 0;
    const re = /(half\s+an?\s+hour|half\s+hour)|(\ban\s+hour)|(\d+(?:[.:]\d{1,2})?)\s*(?:h|hr|hrs|hour|hours)\b(?:\s*(?:and\s*)?(\d{1,2})\s*(?:m|min|mins|minute|minutes)\b)?|(\d+)\s*(?:m|min|mins|minute|minutes)\b/g;
    for (const m of s.matchAll(re)) {
      if (m[1]) total += 30;
      else if (m[2]) total += 60;
      else if (m[3]) {
        const p = /^(\d+)(?:([.:])(\d{1,2}))?$/.exec(m[3]);
        let h = Number(p[1]);
        if (p[3]) h += p[2] === ':' ? Number(p[3]) / 60 : Number('0.' + p[3]);
        total += h * 60 + Number(m[4] || 0);
      } else if (m[5]) total += Number(m[5]);
    }
    return Math.round(total);
  }

  /* The category a note most likely belongs to: the first category whose name appears in it. */
  function guessCategory(text, categories) {
    const s = ' ' + String(text || '').toLowerCase() + ' ';
    const hit = categories.find(c => c.name && s.includes(c.name.toLowerCase()));
    return hit ? hit.id : '';
  }

  /* date -> milliseconds, for the sessions that pass the filter. */
  function dayTotals(sessions, cat) {
    const out = {};
    for (const x of sessions) if (!cat || cat === 'all' || x.cat === cat) out[x.date] = (out[x.date] || 0) + x.ms;
    return out;
  }
  function heatLevel(ms) { return !ms ? 0 : ms < 3600000 ? 1 : ms < 10800000 ? 2 : ms < 18000000 ? 3 : 4; }

  /* A year of weeks ending with the current one: columns of 7 days, oldest first. */
  function heatmap(totals, end, startsOn, weeks) {
    weeks = weeks || 53;
    const first = addDays(weekStart(end, startsOn), -7 * (weeks - 1)), cols = [];
    for (let w = 0; w < weeks; w++) {
      const col = [];
      for (let d = 0; d < 7; d++) {
        const date = addDays(first, w * 7 + d);
        col.push({ date, ms: totals[date] || 0, level: heatLevel(totals[date] || 0), future: date > end });
      }
      cols.push(col);
    }
    return cols;
  }

  function streaks(totals, end) {
    const days = Object.keys(totals).filter(d => totals[d] > 0).sort();
    let longest = 0, run = 0, prev = null;
    for (const d of days) { run = prev && addDays(prev, 1) === d ? run + 1 : 1; longest = Math.max(longest, run); prev = d; }
    let current = 0, d = totals[end] > 0 ? end : addDays(end, -1);
    while (totals[d] > 0) { current++; d = addDays(d, -1); }
    let best = null;
    for (const k of days) if (!best || totals[k] > totals[best]) best = k;
    return { current, longest, active: days.length, total: days.reduce((n, k) => n + totals[k], 0), best };
  }

  /* Minutes worked in each hour of the day, spreading every session across the hours it covers. */
  function hourProfile(sessions, from) {
    const hours = new Array(24).fill(0);
    for (const x of sessions) {
      if (x.date < from || !x.start) continue;
      const p = x.start.split(':');
      let t = Number(p[0]) * 60 + Number(p[1]), left = Math.round(x.ms / 60000);
      while (left > 0) { const take = Math.min(left, 60 - (t % 60)); hours[Math.floor(t / 60) % 24] += take; t += take; left -= take; }
    }
    return hours;
  }

  /* The next paper to read: any unfinished paper other than the current one. */
  function pickPaper(papers, currentId, random) {
    const open = papers.filter(p => p.status !== 'Finished' && p.status !== 'Dropped');
    const pool = open.length > 1 ? open.filter(p => p.id !== currentId) : open;
    return pool.length ? pool[Math.floor((random || Math.random)() * pool.length)] || pool[0] : null;
  }

  function citation(p) {
    return [p.authors, p.year ? '(' + p.year + ')' : '', p.title ? p.title.replace(/[.\s]+$/, '') + '.' : '', p.venue || '', p.link || '']
      .filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  }

  function validState(s) {
    return !!s && typeof s === 'object' && !Array.isArray(s) && Array.isArray(s.sessions) && Array.isArray(s.categories) && Array.isArray(s.papers) &&
      s.sessions.every(x => x && typeof x.id === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x.date) && Number.isFinite(x.ms) && x.ms >= 0);
  }


  /* Reads a DOI or an arXiv id out of whatever was pasted: a bare id, a doi.org link, or an arxiv.org link. */
  function parsePaperRef(text) {
    const t = String(text || '').trim();
    let m = t.match(/arxiv\.org\/(?:abs|pdf)\/([a-z-]+(?:\.[A-Z]{2})?\/\d{7}|\d{4}\.\d{4,5})(?:v\d+)?/i) || t.match(/^(?:arxiv:\s*)?(\d{4}\.\d{4,5})(?:v\d+)?$/i) || t.match(/10\.48550\/arxiv\.(\d{4}\.\d{4,5})/i);
    if (m) return { type: 'arxiv', id: m[1] };
    m = t.match(/\b(10\.\d{4,9}\/[^\s"<>]+)/);
    if (m) return { type: 'doi', id: m[1].replace(/[.,;)\]]+$/, '') };
    return null;
  }
  /* "Vaswani, Ashish" or "Ashish Vaswani" becomes "Vaswani, A."; more than three authors becomes the first plus et al. */
  function formatAuthors(names) {
    const one = n => {
      let family, given;
      if (n.includes(',')) { const p = n.split(','); family = p[0].trim(); given = p.slice(1).join(' ').trim(); }
      else { const p = n.trim().split(/\s+/); family = p.pop(); given = p.join(' '); }
      const init = given.split(/[\s.-]+/).filter(Boolean).map(w => w[0].toUpperCase() + '.').join(' ');
      return init ? family + ', ' + init : family;
    };
    const list = (names || []).filter(Boolean).map(one);
    if (list.length > 3) return list[0] + ', et al.';
    if (list.length > 1) return list.slice(0, -1).join(', ') + ', & ' + list[list.length - 1];
    return list[0] || '';
  }
  /* Merges two copies of the history. For each session or paper the most recently changed copy wins, and anything
     deleted on either side stays deleted unless it was changed again afterwards. */
  function mergeRecords(a, b, now) {
    const deleted = Object.assign({}, a.deleted || {});
    for (const k in b.deleted || {}) deleted[k] = Math.max(deleted[k] || 0, Number(b.deleted[k]) || 0);
    const out = { deleted };
    for (const [kind, p] of [['sessions', 's'], ['papers', 'p']]) {
      const m = new Map();
      for (const x of (b[kind] || []).concat(a[kind] || [])) { const o = m.get(x.id); if (!o || (x.u || 0) >= (o.u || 0)) m.set(x.id, x); }
      out[kind] = [...m.values()].filter(x => !(deleted[p + x.id] >= (x.u || 0)));
      for (const x of out[kind]) delete deleted[p + x.id];
    }
    if (now) for (const k in deleted) if (now - deleted[k] > 180 * 864e5) delete deleted[k];
    return out;
  }

  const api = { pad, iso, today, addDays, weekStart, hm, clock, parseMinutes, guessCategory, dayTotals, heatLevel, heatmap, streaks, hourProfile, pickPaper, citation, validState, parsePaperRef, formatAuthors, mergeRecords };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Core = api;
})(typeof window !== 'undefined' ? window : globalThis);

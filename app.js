/* KISAAN SHIFT ROSTER v2.1 - mobile-first UI. Plain state + templates; events delegated via data-act / data-on / data-field. */
(function () {
  'use strict';
  const VER = self.KR_VERSION || '0';
  const S = {
    pin: '', user: '', role: null, setup: false, people: [], settings: {}, lines: [], extraLines: [], staff: [], tasks: [],
    date: '', slots: [], off: [], note: '', meta: { plannedBy: '' }, dirty: false, draftActive: false, loading: false,
    q: '', collapsed: {}, pick: null, tp: null, edit: null, req: 0, busy: false, pdf: null, update: null, confirmFn: null, force: false,
    page: 'roster', saved: {}, savedMonths: {}, cal: null, team: null, taskAdmin: null, tq: ''
  };

  // ---------------------------------------------------------------- helpers
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = n => String(n).padStart(2, '0');
  const uid = () => 's' + Math.random().toString(36).slice(2, 10);
  const mk = st => ({ get(k) { try { return st.getItem(k); } catch (_) { return null; } }, set(k, v) { try { st.setItem(k, v); } catch (_) { } }, del(k) { try { st.removeItem(k); } catch (_) { } } });
  const ls = mk(window.localStorage), ses = mk(window.sessionStorage);
  const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const parseYmd = s => { const p = s.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); };
  const addDays = (s, n) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
  const longDate = s => parseYmd(s).toLocaleDateString('en-GB', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });
  const heroDate = s => parseYmd(s).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' });
  const dow3 = s => parseYmd(s).toLocaleDateString('en-GB', { weekday: 'short' });
  function relDay(s) { const t = ymd(new Date()); return s === t ? 'Today' : s === addDays(t, 1) ? 'Tomorrow' : s === addDays(t, -1) ? 'Yesterday' : parseYmd(s).getFullYear(); }
  function monday(s) { const d = parseYmd(s); const k = (d.getDay() + 6) % 7; return addDays(s, -k); }
  const toMin = t => { const m = /^(\d{1,2}):(\d{2})$/.exec(t || ''); return m ? (+m[1]) * 60 + (+m[2]) : null; };
  function fmt12(t) { const m = toMin(t); if (m == null) return t || ''; let h = Math.floor(m / 60); const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12; return h + ':' + pad(m % 60) + ' ' + ap; }
  const rangeTxt = s => fmt12(s.start) + (s.end ? ' – ' + fmt12(s.end) : '');
  const byTime = (a, b) => (toMin(a.start) == null ? 9999 : toMin(a.start)) - (toMin(b.start) == null ? 9999 : toMin(b.start));
  const mkSlot = s => ({ id: uid(), line: s.line, start: s.start || '', end: s.end || '', def: s.def || '', staff: (s.staff || []).map(x => ({ n: x.name, t: x.duty || '' })) });
  const slotById = id => S.slots.find(s => s.id === id);
  const mine = () => S.role === 'manager';

  // icons (stroke style) + brand mark
  const P = {
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>', calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    clip: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2M9 14l2 2 4-4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>', x: '<path d="M18 6 6 18M6 6l12 12"/>',
    left: '<path d="m15 18-6-6 6-6"/>', right: '<path d="m9 18 6-6-6-6"/>', down: '<path d="m6 9 6 6 6-6"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>', share: '<path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8M16 6l-4-4-4 4M12 2v13"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>', edit: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    note: '<path d="M15 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M15 3v5h5M8 13h8M8 17h5"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>', search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    spark: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9Z"/>', refresh: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5"/>',
    copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>', check: '<path d="M20 6 9 17l-5-5"/>',
    alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0ZM12 9v4M12 17h.01"/>',
    tag: '<path d="M12 2H2v10l9.3 9.3a1 1 0 0 0 1.4 0l8.6-8.6a1 1 0 0 0 0-1.4Z"/><path d="M7 7h.01"/>', more: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 13h8M8 17h8"/>'
  };
  const ic = (n, c) => '<svg class="ic ' + (c || '') + '" viewBox="0 0 24 24" aria-hidden="true">' + P[n] + '</svg>';
  const MARK = '<svg viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" fill="#14532d"/><circle cx="40" cy="6" r="22" fill="#1d6b3a"/><path d="M24 8c5.2 7 9.5 11.6 9.5 17.4a9.5 9.5 0 0 1-19 0C14.5 19.600 18.800 15 24 8Z" fill="#fff"/><path d="M24 20v17M24 28c3.2-.6 5.200-2.200 6.200-4.800" stroke="#14532d" stroke-width="2.600" fill="none" stroke-linecap="round"/><circle cx="35.500" cy="35.500" r="3" fill="#c8923a"/></svg>';
  const brand = () => '<span class="brand">' + MARK + '<img src="assets/kisaan-logo.jpg" alt="" onerror="this.remove()"></span>';
  const PAL = [['#dbeee2', '#14532d'], ['#fde7c7', '#8a4b00'], ['#dbe7fb', '#1e40af'], ['#f6dcec', '#9d174d'], ['#e6e0fb', '#5b21b6'], ['#d9f1f1', '#0f5f66'], ['#fbe0dc', '#a12a1f'], ['#ecefc9', '#55600f']];
  const ACC = ['#16a34a', '#c8923a', '#2563eb', '#db2777', '#7c3aed', '#0891b2'];
  function av(name, cls) {
    let h = 0; for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
    const c = PAL[h % PAL.length], w = name.trim().split(/\s+/);
    return '<span class="av ' + (cls || '') + '" style="--bgc:' + c[0] + ';--fgc:' + c[1] + '">' + esc((w[0][0] + (w[1] ? w[1][0] : '')).toUpperCase()) + '</span>';
  }

  function toast(msg, o) {
    o = o || {}; const el = document.createElement('div');
    el.className = 'toast' + (o.type ? ' ' + o.type : '');
    el.innerHTML = '<span>' + esc(msg) + '</span>' + (o.action ? '<button type="button">' + esc(o.action) + '</button>' : '');
    $('#toasts').appendChild(el);
    const kill = () => el.remove();
    if (o.action) el.querySelector('button').onclick = () => { if (o.fn) o.fn(); kill(); };
    setTimeout(kill, o.ms || (o.action ? 6500 : 3200));
  }

  // ---------------------------------------------------------------- API
  async function api(action, data) {
    const url = ((window.APP_CONFIG || {}).GAS_WEB_APP_URL || '').trim();
    if (!url || /YOUR_DEPLOYMENT_ID/.test(url)) { const e = new Error('The app is not connected yet. Paste the Web App URL into config.js.'); e.code = 'NOCONFIG'; throw e; }
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 70000);
    try {
      const r = await fetch(url, { method: 'POST', body: JSON.stringify(Object.assign({ action: action, pin: S.pin, user: S.user }, data || {})), signal: ctl.signal });
      const j = await r.json();
      if (!j.ok) { const e = new Error(j.error || 'Request failed'); e.code = j.code; throw e; }
      return j;
    } catch (e) {
      if (e.code) throw e;
      const err = new Error(e.name === 'AbortError' ? 'The server took too long. Try again.' : 'No connection. Check your internet and try again.'); err.code = 'NET'; throw err;
    } finally { clearTimeout(timer); }
  }
  function authFail(e) {
    if (e.code === 'AUTH' || e.code === 'LOCKED' || e.code === 'SETUP') { ls.del('kr_pin'); ses.del('kr_pin'); S.pin = ''; renderPin(e.code === 'AUTH' ? 'Your PIN is no longer valid. Please sign in again.' : e.message); return true; }
    if (e.code === 'USER') { showWho(e.message); return true; }
    return false;
  }

  // ---------------------------------------------------------------- conflicts
  const names = s => s.staff.map(x => x.n);
  function interval(s) { const a = toMin(s.start); if (a == null) return null; let b = toMin(s.end); if (b == null || b <= a) b = a + 1; return [a, b]; }
  function overlap(a, b) { const x = interval(a), y = interval(b); return !!(x && y && x[0] < y[1] && y[0] < x[1]); }
  function analyse() {
    const list = [], per = {}, add = (id, m) => { (per[id] = per[id] || []).push(m); }, by = {};
    S.slots.forEach(sl => names(sl).forEach(n => { (by[n] = by[n] || []).push(sl); }));
    Object.keys(by).forEach(n => {
      const a = by[n];
      for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) if (overlap(a[i], a[j])) {
        list.push(n + ': ' + a[i].line + ' ' + rangeTxt(a[i]) + ' and ' + a[j].line + ' ' + rangeTxt(a[j]));
        add(a[i].id, n + ' also in ' + a[j].line + ' ' + rangeTxt(a[j])); add(a[j].id, n + ' also in ' + a[i].line + ' ' + rangeTxt(a[i]));
      }
    });
    const off = S.off.map(o => o.name);
    S.slots.forEach(sl => names(sl).forEach(n => { if (off.indexOf(n) >= 0) { list.push(n + ' is marked not available but is on ' + sl.line + ' ' + rangeTxt(sl)); add(sl.id, n + ' is marked not available'); } }));
    S.slots.forEach(sl => { const a = toMin(sl.start), b = toMin(sl.end); if (sl.end && a != null && b != null && b <= a) { list.push(sl.line + ': end time must be after start (' + fmt12(sl.start) + ')'); add(sl.id, 'End time must be after the start time'); } });
    return { list: list, per: per };
  }
  const busyFor = (slot, n) => S.slots.filter(o => o.id !== slot.id && names(o).indexOf(n) >= 0 && overlap(o, slot));
  function lineOrder() { const o = S.lines.slice(); S.extraLines.forEach(l => { if (o.indexOf(l) < 0) o.push(l); }); S.slots.forEach(s => { if (o.indexOf(s.line) < 0) o.push(s.line); }); return o; }

  // ---------------------------------------------------------------- drafts
  let draftTimer; const draftKey = d => 'kr_draft_' + d;
  function canon(slots, off, note) {
    return JSON.stringify({ s: slots.map(s => [s.line, s.start, s.end, s.def, s.staff.map(x => x.n + '|' + x.t).sort()]).sort((a, b) => JSON.stringify(a) < JSON.stringify(b) ? -1 : 1), o: off.map(o => o.name).sort(), n: (note || '').trim() });
  }
  function saveDraft() { if (mine() && S.date && S.dirty) ls.set(draftKey(S.date), JSON.stringify({ ts: Date.now(), slots: S.slots, off: S.off, note: S.note, extra: S.extraLines })); }
  function touch() { S.dirty = true; S.pdf = null; clearTimeout(draftTimer); draftTimer = setTimeout(saveDraft, 400); renderChips(); }
  function clearDrafts() { try { Object.keys(localStorage).filter(k => k.indexOf('kr_draft_') === 0).forEach(k => localStorage.removeItem(k)); } catch (_) { } }

  // ---------------------------------------------------------------- login screens
  function renderPin(msg) {
    S.role = null;
    $('#app').innerHTML = '<div class="login"><form class="login-card" id="loginForm" autocomplete="off">' + brand() +
      '<h1>Kisaan Shift Roster</h1><p class="muted">Enter the team PIN to continue</p>' +
      '<input class="pin" id="pinInput" type="password" inputmode="numeric" autocomplete="current-password" maxlength="12" placeholder="••••" aria-label="PIN">' +
      '<label class="remember"><input type="checkbox" id="rememberBox"' + (ls.get('kr_remember') === '1' ? ' checked' : '') + '> Keep me signed in on this device</label>' +
      '<button class="btn primary block" type="submit">Continue</button>' + (msg ? '<div class="err" role="alert">' + esc(msg) + '</div>' : '') +
      '<p class="ver">Version ' + esc(VER) + '</p></form></div>';
    $('#loginForm').addEventListener('submit', async e => {
      e.preventDefault(); const pin = $('#pinInput').value.trim(); if (!pin) return;
      const remember = $('#rememberBox').checked, btn = e.target.querySelector('button');
      S.pin = pin; btn.disabled = true; btn.textContent = 'Checking…';
      try {
        const r = await api('login'); S.people = r.people; S.setup = r.setup;
        ls.set('kr_remember', remember ? '1' : '0');
        if (remember) { ls.set('kr_pin', pin); ses.del('kr_pin'); } else { ses.set('kr_pin', pin); ls.del('kr_pin'); }
        showWho();
      } catch (err) { S.pin = ''; renderPin(err.message); }
    });
    setTimeout(() => { const i = $('#pinInput'); if (i) i.focus(); }, 50);
  }
  async function showWho(msg) {
    if (!S.people.length) { try { const r = await api('login'); S.people = r.people; S.setup = r.setup; } catch (e) { if (!authFail(e)) renderPin(e.message); return; } }
    $('#app').innerHTML = '<div class="login"><div class="login-card">' + brand() + '<h1>Who is using the app?</h1><p class="muted">Pick your name. Your role decides what you can do.</p>' +
      '<input class="search" type="search" id="whoQ" placeholder="Search your name" autocomplete="off"><div class="who-list" id="whoList"></div>' +
      (msg ? '<div class="err">' + esc(msg) + '</div>' : '') + '<button class="btn line block" data-act="signOut" style="margin-top:14px">Use a different PIN</button></div></div>';
    const draw = () => { const q = ($('#whoQ').value || '').toLowerCase(); $('#whoList').innerHTML = S.people.filter(p => p.name.toLowerCase().indexOf(q) >= 0).map(p => '<button class="who-row" data-act="chooseUser" data-name="' + esc(p.name) + '">' + av(p.name) + '<b>' + esc(p.name) + '</b>' + (p.role === 'manager' ? '<span class="badge mgr">Manager</span>' : '') + '</button>').join('') || '<p class="muted" style="padding:12px">No match</p>'; };
    $('#whoQ').addEventListener('input', draw); draw();
  }

  // ---------------------------------------------------------------- app frame
  const PAGES = [['roster', 'calendar', 'Roster', false], ['team', 'users', 'Team', true], ['tasks', 'clip', 'Tasks', true]];
  function renderApp() {
    const open = $('.app') && $('.app').classList.contains('open');
    const nav = PAGES.filter(p => !p[3] || mine()).map(p => '<button class="navi' + (S.page === p[0] ? ' on' : '') + '" data-act="nav" data-p="' + p[0] + '">' + ic(p[1]) + p[2] + '</button>').join('');
    $('#app').innerHTML = '<div class="app' + (open ? ' open' : '') + '"><div class="drawer-bd" data-act="closeDrawer"></div><aside class="drawer">' +
      '<div class="who">' + brand() + '<div><b>' + esc(S.settings.COMPANY_NAME || 'Kisaan') + '</b><small>Shift Roster</small></div></div>' + nav +
      '<div class="grow"></div><button class="navi" data-act="notes">' + ic('spark') + 'What’s new</button><button class="navi" data-act="checkUpdate">' + ic('refresh') + 'Check for updates</button>' +
      '<div class="ver">Version ' + esc(VER) + '</div></aside><div class="main"><div id="updateBar"></div>' +
      '<header class="topbar"><button class="icon-btn ham" data-act="openDrawer" aria-label="Menu">' + ic('menu', 'lg') + '</button><div class="ttl" id="ttl"></div>' +
      '<button class="avatar-btn" data-act="userMenu" aria-label="Account">' + av(S.user) + '</button></header><div id="view"></div></div></div>';
    $('#ttl').textContent = (PAGES.find(p => p[0] === S.page) || PAGES[0])[2];
    renderUpdateBar(); renderView();
  }
  function renderView() { if (S.page === 'team') renderTeam(); else if (S.page === 'tasks') renderTasks(); else renderRoster(); }

  // ---------------------------------------------------------------- roster page
  function renderRoster() {
    $('#view').innerHTML = '<div class="wrap" id="rw"><section class="hero" id="hero"></section><div class="week" id="week"></div><div class="tiles" id="tiles"></div><div class="status" id="chips"></div>' +
      (mine() ? '' : '<input class="search" type="search" placeholder="Find your name…" data-field="search" value="' + esc(S.q) + '" aria-label="Find your name">') +
      '<div id="noteBox"></div><div id="conflicts"></div><main class="board cols" id="board"></main></div><footer class="dock"><div class="inner" id="dock"></div></footer>';
    renderHero(); renderWeek(); renderBoard(); renderDock(); renderNote(); renderChips();
    ensureSaved(S.date);
  }
  function renderHero() {
    const el = $('#hero'); if (!el) return;
    const h = new Date().getHours(), g = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
    const sub = S.loading ? 'Loading…' : (S.meta.plannedBy ? 'Planned by ' + S.meta.plannedBy : (S.slots.length ? 'Draft, not saved yet' : 'Not planned yet'));
    el.innerHTML = '<div class="hi">' + g + ', ' + esc(S.user.split(' ')[0]) + '</div><div class="big">' + esc(heroDate(S.date)) + '</div><div class="sub">' + esc(relDay(S.date)) + ' · ' + esc(sub) + '</div>' +
      '<div class="row"><button class="btn sm" data-act="openCal">' + ic('calendar', 'sm') + 'Calendar</button>' + (S.date !== ymd(new Date()) ? '<button class="btn sm" data-act="today">Today</button>' : '') +
      '<span style="flex:1"></span>' + (mine() ? '<button class="btn sm" data-act="rosterMenu" aria-label="More">' + ic('more', 'sm') + '</button>' : '') + '</div>';
  }
  function renderWeek() {
    const el = $('#week'); if (!el) return; const m = monday(S.date), t = ymd(new Date()); let h = '<button class="wn" data-act="weekPrev" aria-label="Previous week">' + ic('left') + '</button>';
    for (let i = 0; i < 7; i++) { const d = addDays(m, i); h += '<button class="day' + (d === S.date ? ' on' : '') + (d === t ? ' today' : '') + (S.saved[d] ? ' has' : '') + '" data-act="pickDate" data-d="' + d + '"><small>' + esc(dow3(d)) + '</small><b>' + parseYmd(d).getDate() + '</b></button>'; }
    el.innerHTML = h + '<button class="wn" data-act="weekNext" aria-label="Next week">' + ic('right') + '</button>';
  }
  function renderChips() {
    const ops = new Set(); S.slots.forEach(s => names(s).forEach(n => ops.add(n)));
    const lines = new Set(S.slots.filter(s => s.staff.length).map(s => s.line));
    const t = $('#tiles'); if (t) t.innerHTML = '<div class="tile"><b>' + ops.size + '</b><span>Operators</span></div><div class="tile"><b>' + lines.size + '</b><span>Lines</span></div><div class="tile red"><b>' + S.off.length + '</b><span>Not available</span></div>';
    const c = $('#chips'); if (!c) return; let h = '';
    if (S.loading) h = '<span class="chip">Loading…</span>';
    else if (mine()) {
      if (S.draftActive) h = '<span class="chip warn">Unsaved draft restored <button data-act="discardDraft">Discard</button></span>';
      else if (S.dirty) h = '<span class="chip warn">Unsaved changes</span>'; else if (S.slots.length) h = '<span class="chip ok">' + ic('check', 'sm') + ' Saved</span>';
    }
    c.innerHTML = h; renderDock();
  }
  function renderNote() {
    const el = $('#noteBox'); if (!el) return;
    if (mine()) el.innerHTML = '<section class="noteCard"><div class="h">' + ic('note', 'sm') + 'Note for all staff</div><textarea data-field="note" maxlength="600" rows="2" placeholder="Add a special note that appears on the roster and PDF…">' + esc(S.note) + '</textarea></section>';
    else el.innerHTML = S.note ? '<section class="noteCard"><div class="h">' + ic('note', 'sm') + 'Note for all staff</div><p>' + esc(S.note) + '</p></section>' : '';
  }
  function renderDock() {
    const el = $('#dock'); if (!el) return;
    if (mine()) el.innerHTML = '<div class="by">Planning as<b>' + esc(S.user) + '</b></div><button class="btn primary" data-act="publish"' + (S.busy || S.loading ? ' disabled' : '') + '>' + ic('file', 'sm') + 'Save &amp; create PDF</button>';
    else el.innerHTML = '<button class="btn line" data-act="download"' + (S.loading ? ' disabled' : '') + '>' + ic('download', 'sm') + 'PDF</button><button class="btn primary" data-act="share" style="flex:1"' + (S.loading ? ' disabled' : '') + '>' + ic('share', 'sm') + 'Share on WhatsApp</button>';
  }

  function renderBoard() {
    const b = $('#board'); if (!b) return;
    if (S.loading) { b.innerHTML = '<div class="skel"></div><div class="skel"></div>'; return; }
    const q = S.q.trim().toLowerCase(); let h = '', shown = 0;
    if (mine() && !S.slots.length) h += '<div class="empty-hint span2"><h3>No roster for ' + esc(heroDate(S.date)) + ' yet</h3><p>Copy the last saved day and adjust it, or add time slots under each line.</p><button class="btn primary sm" data-act="copyPrev">' + ic('copy', 'sm') + 'Copy previous day</button></div>';
    if (mine()) h += '<section class="card off-card span2"><div class="h">Not available (' + S.off.length + ')</div><div class="staff-row">' + S.off.map(o => '<span class="pill">' + esc(o.name) + '<button class="x" data-act="rmOff" data-name="' + esc(o.name) + '" aria-label="Remove">' + ic('x', 'sm') + '</button></span>').join('') + '<button class="add-staff" style="width:auto;padding:0 14px" data-act="openOff">' + ic('plus', 'sm') + 'Mark staff off</button></div></section>';
    lineOrder().forEach((line, li) => {
      let slots = S.slots.filter(s => s.line === line).sort(byTime);
      if (!mine()) { if (q) slots = slots.filter(s => names(s).some(n => n.toLowerCase().indexOf(q) >= 0)); if (!slots.length) return; }
      shown++; h += lineCard(line, slots, li, q);
    });
    if (!mine() && !shown) h += '<div class="empty-hint span2"><h3>' + (q ? 'No match for “' + esc(S.q) + '”' : 'No roster published for this day') + '</h3><p>' + (q ? 'Check the spelling or clear the search.' : 'Pick another day from the week strip or calendar.') + '</p></div>';
    b.innerHTML = h; updateMeta();
  }
  function lineCard(line, slots, li, q) {
    const ops = slots.reduce((n, s) => n + s.staff.length, 0);
    const body = mine() ? slots.map(slotEdit).join('') + '<button class="add-slot" data-act="addSlot" data-line="' + esc(line) + '">' + ic('plus', 'sm') + 'Add time slot</button> '
      : slots.map(s => '<div class="vslot"><div class="vtime">' + ic('clock', 'sm') + esc(rangeTxt(s)) + '</div>' + s.staff.map(x => '<div class="vp' + (q && x.n.toLowerCase().indexOf(q) >= 0 ? ' hit' : '') + '">' + av(x.n, 'sm') + '<div><b>' + esc(x.n) + '</b><span>' + esc(x.t || s.def || '') + '</span></div></div>').join('') + '</div>').join('');
    return '<section class="card' + (S.collapsed[line] ? ' collapsed' : '') + '" style="--ac:' + ACC[li % ACC.length] + '"><button class="line-h" data-act="toggleLine" data-line="' + esc(line) + '"><h2>' + esc(line) + '</h2><span class="meta">' + slots.length + ' slot' + (slots.length === 1 ? '' : 's') + ' · ' + ops + ' staff</span><span class="caret">' + ic('down', 'sm') + '</span></button><div class="line-body">' + body + '</div></section>';
  }
  function slotEdit(s) {
    const people = s.staff.map(x => '<li class="person">' + av(x.n) + '<div class="pm"><b>' + esc(x.n) + '</b><button class="taskchip' + (x.t ? '' : ' empty') + '" data-act="personTask" data-slot="' + s.id + '" data-name="' + esc(x.n) + '">' + ic('tag', 'sm') + '<span>' + esc(x.t || 'Add task') + '</span></button></div><button class="icon-btn" style="width:36px;height:36px" data-act="rmStaff" data-slot="' + s.id + '" data-name="' + esc(x.n) + '" aria-label="Remove ' + esc(x.n) + '">' + ic('x', 'sm') + '</button></li>').join('');
    return '<article class="slot" data-slot="' + s.id + '"><div class="slot-head"><div class="tpair"><label>Start<input type="time" step="300" data-field="start" value="' + esc(s.start) + '"></label><span class="dash">–</span><label>End<input type="time" step="300" data-field="end" value="' + esc(s.end) + '"></label></div>' +
      '<button class="icon-btn" data-act="delSlot" data-slot="' + s.id + '" aria-label="Delete slot">' + ic('trash') + '</button></div>' +
      '<button class="deftask" data-act="slotTask" data-slot="' + s.id + '">' + ic('tag') + '<span><small>Default task for this slot</small>' + esc(s.def || 'Choose a task') + '</span>' + ic('down', 'sm') + '</button>' +
      '<ul class="people">' + people + '</ul><button class="add-staff" data-act="openPicker" data-slot="' + s.id + '">' + ic('plus', 'sm') + 'Add staff</button><div class="slot-warn"></div></article>';
  }
  function updateMeta() {
    const a = analyse();
    document.querySelectorAll('.slot').forEach(el => { const m = a.per[el.dataset.slot]; el.classList.toggle('conflict', !!m); const w = el.querySelector('.slot-warn'); if (w) w.textContent = m ? '⚠ ' + m.join(' · ') : ''; });
    const c = $('#conflicts'); if (c) c.innerHTML = (mine() && a.list.length) ? '<div class="conflicts"><strong>' + a.list.length + ' scheduling notice' + (a.list.length > 1 ? 's' : '') + '</strong><ul>' + a.list.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul></div>' : '';
    renderChips();
  }

  // ---------------------------------------------------------------- sheets
  function openSheet(html) { $('#modalRoot').innerHTML = '<div class="backdrop" data-act="closeSheet"></div><div class="sheet" role="dialog" aria-modal="true">' + html + '</div>'; document.body.classList.add('noscroll'); }
  function closeSheet() { $('#modalRoot').innerHTML = ''; document.body.classList.remove('noscroll'); if (S.pick || S.tp) { S.pick = null; S.tp = null; renderBoard(); } S.edit = null; }
  function confirmSheet(title, body, ok, fn, danger) { S.confirmFn = fn; openSheet('<h3>' + esc(title) + '</h3><p class="muted" style="margin-top:6px">' + esc(body) + '</p><div class="stack"><button class="btn ' + (danger ? 'danger' : 'primary') + ' block" data-act="confirmOk">' + esc(ok) + '</button><button class="btn line block" data-act="closeSheet">Cancel</button></div>'); }
  const mi = (act, icon, label, cls) => '<button class="menu-item ' + (cls || '') + '" data-act="' + act + '">' + ic(icon) + label + '</button>';

  function notesSheet() {
    const n = (self.KR_NOTES || []).map(x => '<h4>v' + esc(x.v) + ' — ' + esc(x.title) + ' <span class="date">' + esc(x.date) + '</span></h4><ul>' + x.items.map(i => '<li>' + esc(i) + '</li>').join('') + '</ul>').join('');
    openSheet('<div class="sheet-h"><h3>What’s new</h3><button class="btn primary sm" data-act="closeSheet">Got it</button></div><div class="notes">' + n + '</div>');
  }
  function calSheet() {
    if (!S.cal) { const d = parseYmd(S.date); S.cal = { y: d.getFullYear(), m: d.getMonth() }; }
    const { y, m } = S.cal, first = new Date(y, m, 1), start = (first.getDay() + 6) % 7, t = ymd(new Date());
    let cells = ''; for (let i = 0; i < 42; i++) { const d = new Date(y, m, 1 - start + i), s = ymd(d); cells += '<button class="' + (d.getMonth() !== m ? 'out ' : '') + (s === t ? 'today ' : '') + (s === S.date ? 'on ' : '') + (S.saved[s] ? 'has' : '') + '" data-act="calPick" data-d="' + s + '">' + d.getDate() + '</button>'; }
    openSheet('<div class="cal-h"><button class="icon-btn" data-act="calPrev" aria-label="Previous month">' + ic('left') + '</button><b>' + first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) + '</b><button class="icon-btn" data-act="calNext" aria-label="Next month">' + ic('right') + '</button></div>' +
      '<div class="cal">' + ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map(x => '<div class="dw">' + x + '</div>').join('') + cells + '</div><p class="muted" style="margin-top:10px;font-size:13px">A dot means a roster is saved for that day.</p><div class="stack"><button class="btn ghost block" data-act="calToday">Go to today</button></div>');
    ensureMonth(y, m, () => { if ($('.cal') && S.cal && S.cal.y === y && S.cal.m === m) calSheet(); });
  }
  function rosterMenu() { openSheet('<div class="sheet-h"><h3>Roster options</h3></div>' + mi('copyPrev', 'copy', 'Copy previous saved day') + mi('addLine', 'plus', 'Add production line') + mi('reload', 'refresh', 'Reload this day from the Sheet')); }
  function userMenu() { openSheet('<div style="display:flex;gap:12px;align-items:center;margin-bottom:10px">' + av(S.user) + '<div><b>' + esc(S.user) + '</b><div class="muted" style="font-size:13px">' + (mine() ? 'Manager' : 'Staff (view only)') + '</div></div></div>' + (S.setup ? '<p class="err">No manager is set in Staff_List yet, so everyone can edit. Set Role = Manager for at least one person.</p>' : '') + mi('switchUser', 'user', 'Switch user') + mi('signOut', 'logout', 'Sign out', 'red')); }

  // staff picker
  function pickerSheet() {
    const off = S.pick.mode === 'off';
    openSheet('<div class="sheet-h"><div><h3>' + (off ? 'Mark staff not available' : 'Assign staff') + '</h3><p class="muted" id="pSub"></p></div><button class="btn primary sm" data-act="closeSheet">Done</button></div><input class="search" type="search" placeholder="Search staff" data-field="pq" autocomplete="off" style="margin-bottom:4px"><ul class="plist" id="pList"></ul>');
    renderPicker();
  }
  function renderPicker() {
    const ul = $('#pList'); if (!ul || !S.pick) return;
    const keep = ul.scrollTop, off = S.pick.mode === 'off', slot = off ? null : slotById(S.pick.slotId), q = (S.pick.q || '').toLowerCase();
    const sel = n => off ? S.off.some(o => o.name === n) : names(slot).indexOf(n) >= 0;
    ul.innerHTML = S.staff.filter(n => !q || n.toLowerCase().indexOf(q) >= 0).sort((a, b) => (sel(b) - sel(a)) || a.localeCompare(b)).map(n => {
      let tag = '', dis = false;
      if (!off) { const isOff = S.off.some(o => o.name === n), busy = busyFor(slot, n); if (isOff) { tag = '<span class="ps off">Not available</span>'; dis = !sel(n); } else if (busy.length) tag = '<span class="ps busy">Busy · ' + esc(busy[0].line) + ' ' + esc(fmt12(busy[0].start)) + '</span>'; }
      return '<li><label class="prow' + (dis ? ' dis' : '') + '"><input type="checkbox" data-on="toggleStaff" data-name="' + esc(n) + '"' + (sel(n) ? ' checked' : '') + (dis ? ' disabled' : '') + '>' + av(n, 'sm') + '<span class="pn">' + esc(n) + '</span>' + tag + '</label></li>';
    }).join('') || '<li class="muted" style="padding:16px 4px">No staff found</li>';
    ul.scrollTop = keep; $('#pSub').textContent = (off ? S.off.length : slot.staff.length) + ' selected' + (off ? '' : ' · ' + rangeTxt(slot));
  }

  // task picker (per person or slot default)
  function taskSheet() {
    const slot = slotById(S.tp.slotId), who = S.tp.mode === 'person' ? S.tp.name : 'Default task for ' + slot.line + ' ' + rangeTxt(slot);
    openSheet('<div class="sheet-h"><div><h3>Choose task</h3><p class="muted">' + esc(who) + '</p></div><button class="btn ghost sm" data-act="closeSheet">Cancel</button></div><input class="search" type="search" placeholder="Search, or type a new task" data-field="tq" autocomplete="off" style="margin-bottom:4px"><ul class="plist" id="tList"></ul>');
    renderTasksPick();
  }
  function currentTask() { const s = slotById(S.tp.slotId); if (!s) return ''; if (S.tp.mode === 'slot') return s.def; const x = s.staff.find(y => y.n === S.tp.name); return x ? x.t : ''; }
  function renderTasksPick() {
    const ul = $('#tList'); if (!ul || !S.tp) return; const slot = slotById(S.tp.slotId), q = (S.tp.q || '').trim(), ql = q.toLowerCase(), cur = currentTask();
    const list = S.tasks.filter(t => !ql || t.name.toLowerCase().indexOf(ql) >= 0).sort((a, b) => ((b.line === slot.line) - (a.line === slot.line)) || a.name.localeCompare(b.name));
    let h = '<li><button class="prow" data-act="setTask" data-t=""><span class="pn muted">No task</span></button></li>';
    h += list.map(t => '<li><button class="prow' + (t.name === cur ? ' sel' : '') + '" data-act="setTask" data-t="' + esc(t.name) + '"><span class="pn">' + esc(t.name) + '</span>' + (t.line ? '<span class="ps busy">' + esc(t.line) + '</span>' : '') + (t.name === cur ? ic('check', 'sm') : '') + '</button></li>').join('');
    if (q && !S.tasks.some(t => t.name.toLowerCase() === ql)) h += '<li><button class="prow sel" data-act="createTask"><span class="pn">' + ic('plus', 'sm') + ' Create new task “' + esc(q) + '”</span></button></li>';
    ul.innerHTML = h;
  }
  function applyTask(t) {
    const slot = slotById(S.tp.slotId); if (!slot) return;
    if (S.tp.mode === 'slot') { const old = slot.def; slot.def = t; slot.staff.forEach(x => { if (!x.t || x.t === old) x.t = t; }); }
    else { const x = slot.staff.find(y => y.n === S.tp.name); if (x) x.t = t; }
    touch(); closeSheet(); renderBoard();
  }

  // ---------------------------------------------------------------- team & tasks pages (managers)
  async function renderTeam() {
    $('#view').innerHTML = '<div class="wrap nodock"><div class="pagehead"><h1>Team</h1><button class="btn primary sm" data-act="editStaff" data-name="">' + ic('plus', 'sm') + 'Add member</button></div><input class="search" type="search" placeholder="Search team" data-field="tmq" value="' + esc(S.tq) + '"><section class="card" id="teamList"><div class="skel"></div></section></div>';
    if (!S.team) { try { S.team = (await api('staffList')).people; } catch (e) { if (!authFail(e)) toast(e.message, { type: 'err' }); return; } }
    drawTeam();
  }
  function drawTeam() {
    const el = $('#teamList'); if (!el || !S.team) return; const q = S.tq.toLowerCase();
    el.innerHTML = S.team.filter(p => !q || p.name.toLowerCase().indexOf(q) >= 0).sort((a, b) => (a.status === 'Inactive') - (b.status === 'Inactive') || a.name.localeCompare(b.name)).map(p =>
      '<button class="lrow" data-act="editStaff" data-name="' + esc(p.name) + '">' + av(p.name) + '<div class="m"><b>' + esc(p.name) + '</b><span>' + (p.role === 'manager' ? 'Manager' : 'Staff') + '</span></div>' + (p.status === 'Inactive' ? '<span class="badge off">Inactive</span>' : p.role === 'manager' ? '<span class="badge mgr">Manager</span>' : '') + ic('right', 'sm') + '</button>').join('') || '<p class="muted" style="padding:16px">No team members</p>';
  }
  async function renderTasks() {
    $('#view').innerHTML = '<div class="wrap nodock"><div class="pagehead"><h1>Tasks</h1><button class="btn primary sm" data-act="editTask" data-name="">' + ic('plus', 'sm') + 'Add task</button></div><input class="search" type="search" placeholder="Search tasks" data-field="tkq" value="' + esc(S.tq) + '"><section class="card" id="taskList"><div class="skel"></div></section></div>';
    if (!S.taskAdmin) { try { S.taskAdmin = (await api('taskList')).tasks; } catch (e) { if (!authFail(e)) toast(e.message, { type: 'err' }); return; } }
    drawTasks();
  }
  function drawTasks() {
    const el = $('#taskList'); if (!el || !S.taskAdmin) return; const q = S.tq.toLowerCase();
    el.innerHTML = S.taskAdmin.filter(t => !q || t.name.toLowerCase().indexOf(q) >= 0).sort((a, b) => (a.status === 'Inactive') - (b.status === 'Inactive') || a.name.localeCompare(b.name)).map(t =>
      '<button class="lrow" data-act="editTask" data-name="' + esc(t.name) + '"><span class="av" style="--bgc:#eaf5ee;--fgc:#14532d">' + ic('tag', 'sm') + '</span><div class="m"><b>' + esc(t.name) + '</b><span>' + (t.line ? esc(t.line) : 'All lines') + '</span></div>' + (t.status === 'Inactive' ? '<span class="badge off">Inactive</span>' : '') + ic('right', 'sm') + '</button>').join('') || '<p class="muted" style="padding:16px">No tasks yet</p>';
  }
  const seg = (k, opts, cur) => '<div class="seg">' + opts.map(o => '<button type="button" class="' + (o[0] === cur ? 'on' : '') + '" data-act="setEdit" data-k="' + k + '" data-v="' + o[0] + '">' + o[1] + '</button>').join('') + '</div>';
  function staffEdit(name) {
    const p = S.team.find(x => x.name === name); S.edit = { kind: 'staff', old: name, role: p ? p.role : 'staff', status: p ? p.status : 'Active' };
    openSheet('<div class="sheet-h"><h3>' + (name ? 'Edit team member' : 'Add team member') + '</h3></div><div class="field"><label>Full name</label><input id="eName" type="text" maxlength="80" value="' + esc(name) + '" autocomplete="off"><label>Role</label>' + seg('role', [['staff', 'Staff (view only)'], ['manager', 'Manager']], S.edit.role) + '<label>Status</label>' + seg('status', [['Active', 'Active'], ['Inactive', 'Inactive']], S.edit.status) + '</div><div id="eErr"></div><div class="stack"><button class="btn primary block" data-act="saveStaff">Save</button><button class="btn line block" data-act="closeSheet">Cancel</button></div>');
  }
  function taskEdit(name) {
    const t = S.taskAdmin.find(x => x.name === name); S.edit = { kind: 'task', old: name, status: t ? t.status : 'Active' };
    openSheet('<div class="sheet-h"><h3>' + (name ? 'Edit task' : 'Add task') + '</h3></div><div class="field"><label>Task name</label><input id="eName" type="text" maxlength="120" value="' + esc(name) + '" autocomplete="off"><label>Used on</label><select id="eLine"><option value="">All lines</option>' + S.lines.map(l => '<option' + (t && t.line === l ? ' selected' : '') + '>' + esc(l) + '</option>').join('') + '</select><label>Status</label>' + seg('status', [['Active', 'Active'], ['Inactive', 'Inactive']], S.edit.status) + '</div><div id="eErr"></div><div class="stack"><button class="btn primary block" data-act="saveTask">Save</button><button class="btn line block" data-act="closeSheet">Cancel</button></div>');
  }
  async function refreshAfterAdmin() {
    try { const b = await api('bootstrap'); const was = S.role; S.role = b.role; S.setup = b.setup; S.staff = b.staff; S.tasks = b.tasks; S.lines = b.lines; if (was !== S.role) { S.page = 'roster'; renderApp(); loadDate(S.date, true); } } catch (e) { authFail(e); }
  }

  // ---------------------------------------------------------------- actions
  const acts = {
    closeSheet: closeSheet,
    confirmOk() { const f = S.confirmFn; S.confirmFn = null; closeSheet(); if (f) f(); },
    openDrawer() { $('.app').classList.add('open'); }, closeDrawer() { $('.app').classList.remove('open'); },
    nav(el) { S.page = el.dataset.p; S.tq = ''; $('.app').classList.remove('open'); document.querySelectorAll('.navi[data-p]').forEach(b => b.classList.toggle('on', b.dataset.p === S.page)); $('#ttl').textContent = (PAGES.find(p => p[0] === S.page) || PAGES[0])[2]; renderView(); window.scrollTo(0, 0); },
    notes() { $('.app') && $('.app').classList.remove('open'); notesSheet(); },
    userMenu: userMenu, rosterMenu: rosterMenu,
    chooseUser(el) { S.user = el.dataset.name; if (ls.get('kr_remember') === '1') ls.set('kr_user', S.user); else ses.set('kr_user', S.user); startSession().catch(e => { if (!authFail(e)) { renderPin(e.message); } }); },
    switchUser() { closeSheet(); ls.del('kr_user'); ses.del('kr_user'); S.user = ''; S.people = []; showWho(); },
    signOut() { closeSheet(); ['kr_pin', 'kr_user'].forEach(k => { ls.del(k); ses.del(k); }); clearDrafts(); S.pin = ''; S.user = ''; S.people = []; S.slots = []; S.off = []; S.team = null; S.taskAdmin = null; renderPin(); },
    prevDay() { gotoDate(addDays(S.date, -1)); }, nextDay() { gotoDate(addDays(S.date, 1)); },
    weekPrev() { gotoDate(addDays(S.date, -7)); }, weekNext() { gotoDate(addDays(S.date, 7)); },
    today() { gotoDate(ymd(new Date())); },
    pickDate(el) { gotoDate(el.dataset.d); },
    openCal() { S.cal = null; calSheet(); },
    calPrev() { S.cal.m--; if (S.cal.m < 0) { S.cal.m = 11; S.cal.y--; } calSheet(); }, calNext() { S.cal.m++; if (S.cal.m > 11) { S.cal.m = 0; S.cal.y++; } calSheet(); },
    calPick(el) { closeSheet(); gotoDate(el.dataset.d); }, calToday() { closeSheet(); gotoDate(ymd(new Date())); },
    toggleLine(el) { const l = el.dataset.line; S.collapsed[l] = !S.collapsed[l]; el.closest('.card').classList.toggle('collapsed', !!S.collapsed[l]); },
    addSlot(el) {
      const line = el.dataset.line, list = S.slots.filter(s => s.line === line).sort(byTime), last = list[list.length - 1];
      const ns = { id: uid(), line: line, start: last ? (last.end || last.start) : '05:00', end: '', def: last ? last.def : '', staff: [] };
      S.slots.push(ns); touch(); renderBoard(); const n = document.querySelector('[data-slot="' + ns.id + '"]'); if (n) n.scrollIntoView({ block: 'center', behavior: 'smooth' });
    },
    delSlot(el) { const i = S.slots.findIndex(s => s.id === el.dataset.slot); if (i < 0) return; const gone = S.slots.splice(i, 1)[0]; touch(); renderBoard(); toast('Slot deleted', { action: 'Undo', fn: () => { S.slots.push(gone); touch(); renderBoard(); } }); },
    openPicker(el) { S.pick = { mode: 'slot', slotId: el.dataset.slot, q: '' }; pickerSheet(); },
    openOff() { S.pick = { mode: 'off', q: '' }; pickerSheet(); },
    rmStaff(el) { const s = slotById(el.dataset.slot); if (!s) return; s.staff = s.staff.filter(x => x.n !== el.dataset.name); touch(); renderBoard(); },
    rmOff(el) { S.off = S.off.filter(o => o.name !== el.dataset.name); touch(); renderBoard(); },
    personTask(el) { S.tp = { mode: 'person', slotId: el.dataset.slot, name: el.dataset.name, q: '' }; taskSheet(); },
    slotTask(el) { S.tp = { mode: 'slot', slotId: el.dataset.slot, q: '' }; taskSheet(); },
    setTask(el) { applyTask(el.dataset.t); },
    async createTask() {
      const name = (S.tp.q || '').trim(); if (!name) return;
      try { const r = await api('taskSave', { name: name, line: '' }); S.tasks = r.tasks.filter(t => t.status === 'Active'); S.taskAdmin = r.tasks; applyTask(name); toast('Task “' + name + '” added'); } catch (e) { if (!authFail(e)) toast(e.message, { type: 'err' }); }
    },
    addLine() { closeSheet(); openSheet('<h3>Add production line</h3><div class="field"><label>Line name</label><input type="text" id="newLine" maxlength="60" placeholder="e.g. Butter Line" autocomplete="off"></div><div class="stack"><button class="btn primary block" data-act="confirmAddLine">Add line</button></div>'); setTimeout(() => { const i = $('#newLine'); if (i) i.focus(); }, 80); },
    confirmAddLine() { const i = $('#newLine'), name = (i && i.value || '').trim(); if (!name) return; if (lineOrder().some(l => l.toLowerCase() === name.toLowerCase())) { toast('That line already exists', { type: 'warn' }); return; } closeSheet(); S.extraLines.push(name); S.slots.push({ id: uid(), line: name, start: '05:00', end: '', def: '', staff: [] }); touch(); renderBoard(); },
    copyPrev() { closeSheet(); if (S.slots.length) confirmSheet('Replace this day?', 'The roster on screen will be replaced by the last saved day before ' + heroDate(S.date) + '.', 'Copy previous day', doCopyPrev); else doCopyPrev(); },
    reload() { closeSheet(); confirmSheet('Reload from the Sheet?', 'Unsaved changes for this day will be discarded.', 'Reload', () => { ls.del(draftKey(S.date)); loadDate(S.date, true); }, true); },
    discardDraft() { ls.del(draftKey(S.date)); loadDate(S.date, true); },
    publish: publish, download() { withPdf(saveBlob); }, share() { withPdf(sharePdf); },
    dlResult() { if (S.pdf) saveBlob(S.pdf.blob); }, shareResult() { if (S.pdf) sharePdf(S.pdf.blob); },
    applyUpdate() { if (S.update && S.update.worker) { S.update.worker.postMessage({ type: 'SKIP_WAITING' }); toast('Updating…'); } else location.reload(); },
    checkUpdate() { $('.app') && $('.app').classList.remove('open'); checkForUpdate(true); },
    editStaff(el) { staffEdit(el.dataset.name); }, editTask(el) { taskEdit(el.dataset.name); },
    setEdit(el) { S.edit[el.dataset.k] = el.dataset.v; el.parentNode.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === el)); },
    async saveStaff() {
      const name = ($('#eName').value || '').trim(); if (!name) { $('#eErr').innerHTML = '<p class="err">Name is required</p>'; return; }
      try { const r = await api('staffSave', { name: name, oldName: S.edit.old, role: S.edit.role, status: S.edit.status }); S.team = r.people; const wasMe = S.edit.old === S.user; if (wasMe && name !== S.user) { S.user = name; ls.get('kr_user') && ls.set('kr_user', name); } closeSheet(); drawTeam(); toast('Saved'); refreshAfterAdmin(); } catch (e) { if (!authFail(e)) $('#eErr').innerHTML = '<p class="err">' + esc(e.message) + '</p>'; }
    },
    async saveTask() {
      const name = ($('#eName').value || '').trim(); if (!name) { $('#eErr').innerHTML = '<p class="err">Task name is required</p>'; return; }
      try { const r = await api('taskSave', { name: name, oldName: S.edit.old, line: $('#eLine').value, status: S.edit.status }); S.taskAdmin = r.tasks; S.tasks = r.tasks.filter(t => t.status === 'Active'); closeSheet(); drawTasks(); toast('Saved'); } catch (e) { if (!authFail(e)) $('#eErr').innerHTML = '<p class="err">' + esc(e.message) + '</p>'; }
    }
  };
  const ons = {
    toggleStaff(el) {
      const n = el.dataset.name;
      if (S.pick.mode === 'off') { const i = S.off.findIndex(o => o.name === n); if (i >= 0) S.off.splice(i, 1); else S.off.push({ name: n, reason: '' }); }
      else { const s = slotById(S.pick.slotId), i = s.staff.findIndex(x => x.n === n); if (i >= 0) s.staff.splice(i, 1); else s.staff.push({ n: n, t: s.def || '' }); }
      touch(); updateMeta(); renderPicker();
    }
  };
  function onField(t) {
    const f = t.dataset.field;
    if (f === 'search') { S.q = t.value; renderBoard(); return; }
    if (f === 'pq') { S.pick.q = t.value; renderPicker(); return; }
    if (f === 'tq') { S.tp.q = t.value; renderTasksPick(); return; }
    if (f === 'tmq') { S.tq = t.value; drawTeam(); return; }
    if (f === 'tkq') { S.tq = t.value; drawTasks(); return; }
    if (f === 'note') { S.note = t.value; touch(); return; }
    const card = t.closest('[data-slot]'), s = card && slotById(card.dataset.slot); if (!s) return;
    s[f] = t.value; touch(); updateMeta();
  }
  document.addEventListener('click', e => { const t = e.target.closest('[data-act]'); if (!t) return; const fn = acts[t.dataset.act]; if (fn) { e.preventDefault(); fn(t, e); } });
  document.addEventListener('input', e => { const t = e.target.closest('[data-field]'); if (t) onField(t); });
  document.addEventListener('change', e => { const o = e.target.closest('[data-on]'); if (o) { ons[o.dataset.on](o, e); return; } const f = e.target.closest('[data-field]'); if (f && (f.dataset.field === 'start' || f.dataset.field === 'end')) onField(f); });

  // ---------------------------------------------------------------- data flow
  async function startSession() {
    const b = await api('bootstrap');
    S.role = b.role; S.user = b.user; S.setup = b.setup; S.settings = b.settings || {}; S.lines = b.lines || []; S.staff = b.staff || []; S.tasks = b.tasks || [];
    S.team = null; S.taskAdmin = null; S.page = 'roster';
    const today = ymd(new Date()); if (!S.date) S.date = mine() ? addDays(today, 1) : today;
    renderApp(); await loadDate(S.date, true);
    if (ls.get('kr_seen') !== VER) { ls.set('kr_seen', VER); notesSheet(); }
  }
  function gotoDate(d) { if (!d || d === S.date) return; saveDraft(); S.date = d; S.q = ''; loadDate(d); }
  async function loadDate(date, force) {
    const id = ++S.req; S.date = date; S.loading = true; S.pdf = null;
    if (S.page === 'roster') { renderHero(); renderWeek(); renderBoard(); renderChips(); renderNote(); }
    try {
      const r = await api('roster', { date: date });
      if (id !== S.req) return;
      S.slots = r.slots.map(mkSlot); S.off = r.off || []; S.meta = r.meta || { plannedBy: '' }; S.note = S.meta.note || ''; S.extraLines = []; S.dirty = false; S.draftActive = false;
      if (mine()) {
        const raw = ls.get(draftKey(date));
        if (raw) { try { const d = JSON.parse(raw); if (canon(d.slots, d.off, d.note) !== canon(S.slots, S.off, S.note)) { S.slots = d.slots; S.off = d.off; S.note = d.note || ''; S.extraLines = d.extra || []; S.dirty = true; S.draftActive = true; } else ls.del(draftKey(date)); } catch (_) { ls.del(draftKey(date)); } }
      }
    } catch (e) { if (id !== S.req) return; if (authFail(e)) return; toast(e.message, { type: 'err', ms: 5000 }); S.slots = []; S.off = []; S.note = ''; S.meta = { plannedBy: '' }; }
    S.loading = false;
    if (S.page === 'roster') { renderHero(); renderWeek(); renderBoard(); renderDock(); renderNote(); renderChips(); ensureSaved(date); }
  }
  // dots on the calendar / week strip
  async function ensureMonth(y, m, cb) {
    const key = y + '-' + pad(m + 1); if (S.savedMonths[key]) return; S.savedMonths[key] = 1;
    try { const r = await api('dates', { from: ymd(new Date(y, m, 1)), to: ymd(new Date(y, m + 1, 0)) }); r.dates.forEach(d => { S.saved[d] = true; }); if (cb) cb(); } catch (_) { delete S.savedMonths[key]; }
  }
  function ensureSaved(date) { const d = parseYmd(date), a = parseYmd(monday(date)), b = parseYmd(addDays(monday(date), 6)); [d, a, b].forEach(x => ensureMonth(x.getFullYear(), x.getMonth(), renderWeek)); }
  async function doCopyPrev() {
    try { toast('Copying…'); const r = await api('previous', { date: S.date }); if (!r.slots.length) { toast('No earlier roster found', { type: 'warn' }); return; } S.slots = r.slots.map(mkSlot); S.extraLines = []; touch(); renderBoard(); toast('Copied from ' + heroDate(r.foundDate) + '. Review and save.'); } catch (e) { if (!authFail(e)) toast(e.message, { type: 'err' }); }
  }

  // ---------------------------------------------------------------- PDF / publish
  function pdfOpts() {
    return { date: S.date, slots: S.slots.map(s => ({ line: s.line, start: s.start, end: s.end, def: s.def, staff: s.staff.map(x => ({ name: x.n, task: x.t || s.def || '' })) })), settings: S.settings, longDate: longDate(S.date), lineOrder: lineOrder(), plannedBy: S.meta.plannedBy || (mine() ? S.user : ''), note: S.note };
  }
  const pdfName = () => 'KISAAN_Shift_Roster_' + S.date + '.pdf';
  async function makePdfBlob() { if (S.pdf && S.pdf.date === S.date) return S.pdf.blob; const blob = await window.RosterPdf.build(pdfOpts()); S.pdf = { date: S.date, blob: blob }; return blob; }
  async function withPdf(fn) { if (!S.slots.some(s => s.staff.length)) { toast('Nothing to export for this day', { type: 'warn' }); return; } try { toast('Preparing PDF…', { ms: 1500 }); fn(await makePdfBlob()); } catch (e) { toast('Could not create the PDF: ' + e.message, { type: 'err' }); } }
  function saveBlob(blob) { const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = pdfName(); document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); }
  async function sharePdf(blob) {
    const f = new File([blob], pdfName(), { type: 'application/pdf' });
    if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f], title: pdfName(), text: 'Shift roster – ' + longDate(S.date) }); } catch (e) { if (e.name !== 'AbortError') saveBlob(blob); } }
    else { saveBlob(blob); toast('Sharing is not supported here. PDF downloaded: attach it in WhatsApp.', { ms: 5000 }); }
  }
  async function publish() {
    if (S.busy || !mine()) return;
    if (!S.slots.some(s => s.staff.length)) { toast('Assign at least one staff member first', { type: 'warn' }); return; }
    const bad = S.slots.find(s => toMin(s.start) == null); if (bad) { toast('Every slot needs a start time (' + bad.line + ')', { type: 'warn' }); return; }
    const a = analyse();
    if (a.list.length && !S.force) { confirmSheet(a.list.length + ' scheduling notice' + (a.list.length > 1 ? 's' : ''), 'Review the yellow warnings on screen. You can still save.', 'Save anyway', () => { S.force = true; publish(); }); return; }
    S.force = false; S.busy = true; renderDock();
    const steps = [{ t: 'Saving roster to Google Sheet', s: 'run' }, { t: 'Creating A4 PDF', s: 'wait' }, { t: 'Storing PDF in Google Drive', s: 'wait' }];
    const draw = () => openSheet('<h3>Publishing roster</h3><div class="prog">' + steps.map(x => '<div><span class="i">' + (x.s === 'run' ? '<span class="spin"></span>' : x.s === 'ok' ? '✅' : x.s === 'err' ? '⚠️' : '•') + '</span>' + esc(x.t) + '</div>').join('') + '</div>');
    draw(); let drive = null, err = null;
    try {
      const r = await api('save', { date: S.date, note: S.note, off: S.off, slots: S.slots.map(s => ({ line: s.line, start: s.start, end: s.end, def: s.def, staff: s.staff.map(x => ({ name: x.n, duty: x.t })) })) });
      S.meta.plannedBy = r.plannedBy || S.user; S.saved[S.date] = true; steps[0].s = 'ok'; steps[1].s = 'run'; S.dirty = false; S.draftActive = false; ls.del(draftKey(S.date)); renderChips(); renderHero(); renderWeek(); draw();
      S.pdf = null; const blob = await makePdfBlob(); steps[1].s = 'ok'; steps[2].s = 'run'; draw();
      try { drive = await api('uploadPdf', { date: S.date, pdfBase64: window.RosterPdf.toBase64(new Uint8Array(await blob.arrayBuffer())) }); steps[2].s = 'ok'; } catch (e) { steps[2].s = 'err'; err = 'Saved and PDF created, but the Drive upload failed: ' + e.message; }
    } catch (e) {
      const i = steps.findIndex(x => x.s === 'run'); if (i >= 0) steps[i].s = 'err'; err = e.message;
      if (['AUTH', 'LOCKED', 'USER', 'FORBIDDEN'].indexOf(e.code) >= 0) { S.busy = false; closeSheet(); if (!authFail(e)) toast(e.message, { type: 'err' }); return; }
    }
    S.busy = false; renderDock(); const have = S.pdf && S.pdf.date === S.date;
    openSheet('<h3>' + (steps[0].s === 'ok' ? '✓ Roster saved' : 'Could not save') + '</h3><div class="prog">' + steps.map(x => '<div><span class="i">' + (x.s === 'ok' ? '✅' : x.s === 'err' ? '⚠️' : '•') + '</span>' + esc(x.t) + '</div>').join('') + '</div>' + (err ? '<p class="err">' + esc(err) + '</p>' : '') +
      '<div class="stack">' + (have ? '<button class="btn primary block" data-act="shareResult">' + ic('share', 'sm') + 'Share on WhatsApp</button><button class="btn line block" data-act="dlResult">' + ic('download', 'sm') + 'Download PDF</button>' : '') + (drive ? '<a class="btn ghost block" target="_blank" rel="noopener" href="' + esc(drive.fileUrl) + '">Open in Drive</a>' : '') + '<button class="btn ghost block" data-act="closeSheet">Close</button></div>');
  }

  // ---------------------------------------------------------------- updates (service worker)
  let reg = null, reloading = false;
  function renderUpdateBar() { const el = $('#updateBar'); if (!el) return; el.innerHTML = S.update ? '<div class="update-bar"><span>New version' + (S.update.version ? ' ' + esc(S.update.version) : '') + ' is ready</span><button class="lnk" data-act="notes">Notes</button><button class="btn" data-act="applyUpdate">Update</button></div>' : ''; }
  function offerUpdate(w) { S.update = { worker: w, version: '' }; renderUpdateBar(); fetch('version.js', { cache: 'no-store' }).then(r => r.text()).then(t => { const m = /KR_VERSION\s*=\s*'([^']+)'/.exec(t); if (m) { S.update.version = 'v' + m[1]; renderUpdateBar(); } }).catch(() => { }); }
  async function checkForUpdate(manual) { if (!reg) { if (manual) toast('Updates are checked automatically when installed from the browser.'); return; } try { await reg.update(); } catch (_) { } if (manual) setTimeout(() => { if (!S.update) toast('You are on the latest version (v' + VER + ')'); }, 1800); }
  function setupSW() {
    if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (reloading) return; reloading = true; location.reload(); });
    navigator.serviceWorker.register('sw.js').then(r => {
      reg = r; if (r.waiting && navigator.serviceWorker.controller) offerUpdate(r.waiting);
      r.addEventListener('updatefound', () => { const w = r.installing; if (!w) return; w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offerUpdate(w); }); });
      setInterval(() => r.update().catch(() => { }), 20 * 60 * 1000); document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => { }); });
    }).catch(() => { });
  }

  // ---------------------------------------------------------------- boot
  window.addEventListener('beforeunload', saveDraft);
  function boot() {
    setupSW();
    S.pin = ls.get('kr_pin') || ses.get('kr_pin') || ''; S.user = ls.get('kr_user') || ses.get('kr_user') || '';
    if (!S.pin) { renderPin(); return; }
    if (!S.user) { showWho(); return; }
    $('#app').innerHTML = '<div class="login"><div class="login-card">' + brand() + '<h1>Kisaan Shift Roster</h1><p class="muted">Connecting…</p><div class="skel" style="height:50px"></div></div></div>';
    startSession().catch(e => { if (authFail(e)) return; renderPin(e.message); });
  }
  boot();
})();

/* Daily Staff Roster Plan v3 - client app (vanilla JS, no build step).
 * Talks to the Apps Script web app with POST (text/plain, so no CORS preflight).
 * Security: the page holds no data and no keys. The team PIN is checked by the server on every call.
 * Caches (localStorage) hold only roster/team data for fast opening, never the PIN. */
(function () {
  'use strict';

  /* ---------- small helpers ---------- */
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = n => (n < 10 ? '0' : '') + n;
  const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const TODAY = () => ymd(new Date());
  const parseYmd = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(); };
  const addDays = (s, n) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
  const shortDate = s => parseYmd(s).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  const longDate = s => parseYmd(s).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const fmt12 = t => { const m = /^(\d{2}):(\d{2})$/.exec(t || ''); if (!m) return t || ''; let h = +m[1]; const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12; return h + ':' + m[2] + ' ' + ap; };
  const range = sh => fmt12(sh.start) + ' – ' + (sh.end ? fmt12(sh.end) : 'open');
  const uid = () => Math.random().toString(36).slice(2, 9);
  const byName = (a, b) => String(a).localeCompare(String(b), undefined, { sensitivity: 'base' });
  const sortAZ = a => a.slice().sort(byName);
  const CBS = {};
  const cb = fn => { const id = uid(); CBS[id] = fn; return id; };

  const ICON = {
    home: 'M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
    people: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
    template: 'M4 4h16v4H4zM4 12h7v8H4zM14 12h6v8h-6z',
    more: 'M5 12h.01M12 12h.01M19 12h.01',
    plus: 'M12 5v14M5 12h14',
    back: 'M15 18l-6-6 6-6',
    close: 'M6 6l12 12M18 6L6 18',
    down: 'M6 9l6 6 6-6',
    up: 'M6 15l6-6 6 6',
    share: 'M12 3v12M7 10l5 5 5-5M5 21h14',
    check: 'M5 12l5 5L20 7',
    cal: 'M3 5h18v16H3zM3 9h18M8 3v4M16 3v4',
    moon: 'M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z',
    info: 'M12 16v-4M12 8h.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z',
    refresh: 'M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5',
    logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
    chev: 'M9 6l6 6-6 6', edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z'
  };
  const svg = (n, cls) => '<svg class="ic ' + (cls || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + ICON[n] + '"/></svg>';

  /* Storage: wrapped in try/catch. Per-viewer conveniences only. */
  const store = {
    get(k) { try { const v = localStorage.getItem('kr.' + k); return v ? JSON.parse(v) : null; } catch (_) { return null; } },
    set(k, v) { try { localStorage.setItem('kr.' + k, JSON.stringify(v)); } catch (_) { } },
    del(k) { try { localStorage.removeItem('kr.' + k); } catch (_) { } }
  };
  const ses = {
    get(k) { try { return sessionStorage.getItem('kr.' + k) || ''; } catch (_) { return ''; } },
    set(k, v) { try { sessionStorage.setItem('kr.' + k, v); } catch (_) { } },
    del(k) { try { sessionStorage.removeItem('kr.' + k); } catch (_) { } }
  };

  /* ---------- state ---------- */
  const S = {
    layers: [], ignorePop: 0,
    pin: ses.get('pin'), user: ses.get('user'), typedPin: '',
    boot: null, role: '', setup: false,
    tab: 'home', view: 'app',
    date: TODAY(), days: {},
    people: [], who: [], loginMsg: '',
    ed: null, loading: 0, onClose: null, waiting: null, pdfBusy: false,
    full: {}, fetching: {}, team: [], taskAll: [], personName: '', taskTarget: null, updating: false, reg: null
  };
  const CFG = (window.APP_CONFIG && window.APP_CONFIG.GAS_WEB_APP_URL) || '';

  /* ---------- network ---------- */
  function progress(d) { S.loading = Math.max(0, S.loading + d); const p = $('#prog'); if (p) p.classList.toggle('on', S.loading > 0); }

  async function api(action, body) {
    if (!CFG) throw fail('The app is not connected yet. Set GAS_WEB_APP_URL in config.js.', 'SETUP');
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 30000);
    progress(1);
    try {
      const res = await fetch(CFG, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(Object.assign({ action: action, pin: S.pin, user: S.user }, body || {})),
        signal: ctrl.signal
      });
      const j = await res.json();
      if (!j.ok) throw fail(j.error || 'Something went wrong', j.code);
      return j;
    } catch (e) {
      if (e.code) throw e;
      if (e.name === 'AbortError') throw fail('The server is taking too long. Please try again.', 'NET');
      if (e instanceof TypeError) throw fail('No connection. You are seeing saved data.', 'NET');
      throw e;
    } finally { clearTimeout(timer); progress(-1); }
  }
  function fail(msg, code) { const e = new Error(msg); e.code = code || 'ERR'; return e; }

  function handleErr(e, quiet) {
    if (e.code === 'AUTH' || e.code === 'USER' || e.code === 'SETUP') { logout(e.message); return; }
    if (!quiet) toast(e.message, true);
  }

  /* ---------- toasts & sheets ---------- */
  function toast(msg, warn) {
    const t = document.createElement('div');
    t.className = 'toast' + (warn ? ' warn' : '');
    t.textContent = msg;
    $('#toasts').appendChild(t);
    setTimeout(() => t.remove(), 3800);
  }

  function openSheet(title, body, foot) {
    const r = $('#modalRoot');
    r.innerHTML = '<div class="backdrop" data-act="closeSheet"></div>' +
      '<div class="sheet" role="dialog" aria-modal="true" aria-label="' + esc(title) + '">' +
      '<div class="grab"></div>' +
      '<div class="sh"><h3>' + esc(title) + '</h3><button class="icon-btn" data-act="closeSheet" aria-label="Close">' + svg('close') + '</button></div>' +
      '<div class="sb">' + body + '</div>' +
      (foot ? '<div class="sf">' + foot + '</div>' : '') + '</div>';
    document.body.classList.add('noscroll');
    if (S.layers[S.layers.length - 1] !== 'sheet') layerPush('sheet');
  }

  /* ---------- back button and history ----------
     Each open sheet, the editor and a tab other than Home is one history step, kept in S.layers (bottom to top).
     Hardware back pops the top step. Closing a screen on the page also pops its step, and moves history back
     without handling that event a second time. */
  function layerPush(kind) {
    try { history.pushState({ kr: S.layers.length + 1 }, ''); S.layers.push(kind); } catch (_) { }
  }
  function layersUp(n) {
    if (n <= 0) return;
    S.layers.splice(Math.max(0, S.layers.length - n), n);
    S.ignorePop++;
    try { history.go(-n); } catch (_) { S.ignorePop--; }
  }
  /* Tears down the page for one history step (used by hardware back). */
  function tearDown(kind) {
    if (kind === 'sheet') return closeSheetDom();
    if (kind === 'edit') { S.ed = null; S.view = 'app'; S.tab = 'home'; closeSheetDom(); render(); loadDays(); return; }
    if (kind === 'tab') { S.tab = 'home'; S.view = 'app'; render(); loadDays(); }
  }

  function closeSheetDom() {
    const r = $('#modalRoot'); if (r) r.innerHTML = '';
    document.body.classList.remove('noscroll');
    if (S.onClose) { const f = S.onClose; S.onClose = null; f(); }
    if (S.view === 'edit' && S.ed) renderEditor();
  }
  function closeSheet() {
    if (S.layers[S.layers.length - 1] === 'sheet') layersUp(1);
    closeSheetDom();
  }
  /* A sheet that hands over to the editor takes over the sheet's history step. */
  function enterEdit() {
    const top = S.layers[S.layers.length - 1];
    S.view = 'edit';
    if (top === 'sheet') { S.layers[S.layers.length - 1] = 'edit'; try { history.replaceState({ kr: S.layers.length }, ''); } catch (_) { } }
    else if (top !== 'edit') layerPush('edit');
  }
  /* Leave the editor (and any sheet on top of it) for Home. */
  function leaveEditor() {
    const i = S.layers.lastIndexOf('edit');
    S.ed = null; S.view = 'app'; S.tab = 'home';
    closeSheetDom();
    if (i >= 0) {
      let j = i;
      if (S.layers[j - 1] === 'tab') j--;
      layersUp(S.layers.length - j);
    }
    render(); loadDays();
  }
  /* Save & PDF: the editor's history step becomes the "Roster saved" sheet, so nothing has to move back. */
  function editorToSheet() {
    const i = S.layers.lastIndexOf('edit');
    S.ed = null; S.view = 'app'; S.tab = 'home';
    if (i >= 0 && i === S.layers.length - 1) { S.layers[i] = 'sheet'; try { history.replaceState({ kr: i + 1 }, ''); } catch (_) { } }
    closeSheetDom(); render(); loadDays();
  }
  function confirmBox(title, msg, okLabel, onOk, danger) {
    openSheet(title, '<p class="muted">' + esc(msg) + '</p>',
      '<button class="btn ghost" data-act="closeSheet">Cancel</button>' +
      '<button class="btn ' + (danger ? 'danger' : 'primary') + '" data-cb="' + cb(onOk) + '">' + esc(okLabel) + '</button>');
  }

  /* ---------- login ---------- */
  function renderLogin() {
    const pinStep = !S.who.length;
    $('#app').innerHTML = '<div class="login"><form class="login-card" data-form="' + (pinStep ? 'pin' : 'who') + '" autocomplete="off">' +
      '<img class="logo" src="assets/kisaan-logo.jpg" alt="Kisaan">' +
      '<h1>Daily Staff Roster Plan</h1>' +
      (S.loginMsg ? '<div class="err">' + esc(S.loginMsg) + '</div>' : '') +
      (pinStep
        ? '<p class="muted">Enter the team PIN to continue.</p>' +
          '<div class="field"><label for="pin">Team PIN</label><input id="pin" class="pin" type="password" inputmode="numeric" autocomplete="off" required></div>' +
          '<button class="btn primary block" type="submit">Continue</button>'
        : '<p class="muted">Who are you?</p><div class="who-list">' +
          S.who.map(n => '<button type="button" class="who-row" data-act="who" data-n="' + esc(n) + '">' + esc(n) + '</button>').join('') +
          '</div><button type="button" class="btn ghost block" data-act="pinBack">Back</button>') +
      '</form></div>';
    const pin = $('#pin'); if (pin) pin.focus();
  }

  async function submitPin(pin) {
    S.loginMsg = '';
    S.typedPin = pin;
    S.pin = pin;
    try {
      const j = await api('login');
      S.people = j.people || [];
      S.setup = !!j.setup;
      S.who = S.people.map(p => p.name);
      if (!S.who.length) throw fail('No active team members found. Ask a manager to add names in Staff_List.', 'SETUP');
      renderLogin();
    } catch (e) {
      S.pin = '';
      S.loginMsg = e.message;
      renderLogin();
    }
  }

  async function chooseWho(name) {
    S.user = name;
    const cached = store.get('boot');
    if (cached && store.get('bootUser') === name) {
      ses.set('pin', S.pin); ses.set('user', S.user);
      S.typedPin = ''; S.who = []; S.loginMsg = '';
      applyBoot(cached); S.view = 'app'; S.tab = 'home'; render(); loadDays();
    }
    try {
      const j = await api('bootstrap');
      ses.set('pin', S.pin); ses.set('user', S.user);
      S.typedPin = ''; S.who = []; S.loginMsg = '';
      applyBoot(j); S.view = 'app'; S.tab = 'home'; S.fresh = false;
      render(); whatsNew();
      loadDays().then(ok => { S.fresh = ok ? true : 'failed'; if (S.view === 'app') render(); });
    } catch (e) {
      if (S.boot && S.view === 'app') return handleErr(e);
      S.user = ''; S.loginMsg = e.message;
      renderLogin();
    }
  }

  function applyBoot(j) {
    S.boot = j; S.role = j.role; S.setup = !!j.setup;
    store.set('boot', j); store.set('bootUser', S.user);
  }

  function logout(msg) {
    S.pin = ''; S.user = ''; S.boot = null; S.who = []; S.typedPin = '';
    ses.del('pin'); ses.del('user');
    S.view = 'login'; S.ed = null; S.loginMsg = msg || '';
    closeSheet();
    render();
  }

  /* ---------- shell ---------- */
  function topbar(title, left, right) {
    return '<header class="topbar">' +
      (left ? left : '<img class="brand" src="assets/kisaan-logo.jpg" alt="Kisaan">') +
      '<div class="ttl">' + title + '</div>' +
      '<div class="tb-r">' + (right || '') + '</div></header>';
  }

  function tabbar() {
    const t = [['home', 'Home'], ['people', 'People'], ['templates', 'Templates'], ['more', 'More']];
    return '<nav class="tabbar" aria-label="Main">' + t.map(x =>
      '<button type="button" data-act="tab" data-t="' + x[0] + '" class="' + (S.tab === x[0] ? 'on' : '') + '">' + svg(x[0] === 'home' ? 'home' : x[0] === 'people' ? 'people' : x[0] === 'templates' ? 'template' : 'more') + '<span>' + x[1] + '</span></button>'
    ).join('') + '</nav>';
  }

  /* ---------- render dispatch ---------- */
  function render() {
    document.body.classList.remove('shell');
    if (S.view === 'login') return renderLogin();
    if (!S.boot) {
      $('#app').innerHTML = '<div class="boot"><img src="assets/icon-192.png" alt=""><div class="skel" style="width:160px;height:14px"></div></div>';
      return;
    }
    if (S.view === 'edit') return renderEditor();
    const body = S.tab === 'people' ? viewPeople() : S.tab === 'templates' ? viewTemplates() : S.tab === 'more' ? viewMore() : S.tab === 'team' ? viewTeam() : viewHome();
    document.body.classList.add('shell');
    $('#app').innerHTML = body + tabbar();
  }
  /* ---------- home: week strip, day rosters ---------- */
  /* Live clock, theme and small helpers. */
  function nowTime() { return new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }); }
  function nowDate() { return new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); }
  /* Default shift length: 8 hours after the start (wraps past midnight). */
  function plus8(t) {
    const m = /^(\d{2}):(\d{2})$/.exec(t || ''); if (!m) return '';
    const v = ((+m[1]) * 60 + (+m[2]) + 480) % 1440;
    return pad(Math.floor(v / 60)) + ':' + pad(v % 60);
  }
  /* Typing a start time moves the end time, unless the user has set the end themselves. */
  function autoEnd(el) {
    if (el.classList && el.classList.contains('se')) el.dataset.manual = '1';
    if (el.classList && el.classList.contains('ss')) {
      const row = el.closest('.sh-row'), en = row && row.querySelector('.se');
      if (en && !en.dataset.manual) en.value = plus8(el.value);
    }
  }
  function applyTheme(t) {
    const root = document.documentElement;
    if (t === 'light' || t === 'dark') root.setAttribute('data-theme', t); else root.removeAttribute('data-theme');
  }
  function isDark() {
    const t = document.documentElement.getAttribute('data-theme');
    return t ? t === 'dark' : !!(window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
  }
  function toggleTheme() {
    const next = isDark() ? 'light' : 'dark';
    store.set('theme', next); applyTheme(next); render();
  }

  function greeting() { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; }
  function dayLabel(d) {
    const t = TODAY();
    if (d === t) return 'Today';
    if (d === addDays(t, 1)) return 'Tomorrow';
    if (d === addDays(t, -1)) return 'Yesterday';
    return parseYmd(d).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' });
  }
  function rosterRow(r, d) {
    const p = parseYmd(d);
    return '<button class="rrow" data-act="openRoster" data-id="' + esc(r.id) + '">' +
      '<span class="dtile"><b>' + p.getDate() + '</b><small>' + p.toLocaleDateString('en-GB', { month: 'short' }) + '</small></span>' +
      '<span class="rbody"><b>' + esc(r.title || 'Roster') + '</b>' +
      '<small>' + r.shifts + (r.shifts === 1 ? ' time slot' : ' time slots') + ' · ' + r.staff + (r.staff === 1 ? ' person' : ' people') + '</small>' +
      '<small class="by">Planned by ' + esc(r.plannedBy || '—') + '</small></span>' + svg('chev') + '</button>';
  }
  function viewHome() {
    const today = TODAY(), t = S.days[today] || [];
    const upcoming = Object.keys(S.days).filter(d => d > today && d <= addDays(today, 7)).reduce((a, d) => a + (S.days[d] || []).length, 0);
    const peopleToday = t.reduce((a, r) => a + (r.staff || 0), 0);
    const slotsToday = t.reduce((a, r) => a + (r.shifts || 0), 0);
    const dates = Object.keys(S.days).filter(d => (S.days[d] || []).length).sort();
    const first = String(S.user || '').split(/\s+/)[0] || '';
    const stat = (n, label, hint) => '<div class="stat"><b>' + n + '</b><span>' + label + '</span><small>' + esc(hint) + '</small></div>';
    const todayHint = t.length
      ? slotsToday + (slotsToday === 1 ? ' time slot' : ' time slots') + ' · ' + peopleToday + (peopleToday === 1 ? ' person' : ' people')
      : 'Nothing planned yet';
    const lists = dates.map(d => '<div class="dayhead"><span>' + esc(dayLabel(d)) + '</span><small>' + S.days[d].length + (S.days[d].length === 1 ? ' roster' : ' rosters') + '</small></div>' +
      '<div class="rlist">' + S.days[d].map(r => rosterRow(r, d)).join('') + '</div>').join('');
    return '<div class="wrap"><header class="hdr"><img class="brand" src="assets/kisaan-logo.jpg" alt="Kisaan">' +
      '<div class="hdr-t"><b>Daily Staff Roster Plan</b><small>' + esc(longDate(today)) + '</small></div>' +
      '<button class="icon-btn" data-act="refreshAll" aria-label="Refresh from the Sheet">' + svg('refresh') + '</button></header>' +
      '<div class="fresh-line">' + freshTag() + '</div>' +
      (S.updateInfo ? '<button type="button" class="update-pill" data-act="updateNow">New version ready · Refresh</button>' : '') +
      '<section class="hero"><div><small>' + greeting() + (first ? ', ' + esc(first) : '') + '</small><h1>Plan your shifts</h1></div>' +
      '<button class="btn hero-btn" data-act="newRoster">' + svg('plus') + ' New roster</button></section>' +
      '<div class="stats">' + stat(t.length, 'Rosters today', todayHint) +
      stat(upcoming, 'Coming up', upcoming ? 'rosters in the next 7 days' : 'None in the next 7 days') + '</div>' +
      (lists || '<div class="empty"><h3>No rosters planned yet</h3><p class="muted">Tap New roster to plan a day.</p></div>') + '</div>';
  }

  /* Covers yesterday to 30 days ahead, plus the day on screen, so a roster saved on any of them shows on Home. */
  /* Keeps only the cached roster lists for the current range, so the store does not grow every day. */
  function pruneDays(keep) {
    try { Object.keys(localStorage).filter(k => k.indexOf('kr.days.') === 0 && k !== 'kr.' + keep).forEach(k => localStorage.removeItem(k)); } catch (_) { }
  }

  async function loadDays() {
    const today = TODAY();
    const from = [addDays(today, -1), S.date].sort()[0];
    const to = [addDays(today, 30), S.date].sort().reverse()[0];
    const key = 'days.' + from + '.' + to;
    const cached = store.get(key);
    if (cached) { S.days = cached; render(); }
    try {
      const j = await api('days', { from: from, to: to });
      S.days = j.days || {};
      store.set(key, S.days); pruneDays(key);
      if (S.view === 'app' && S.tab === 'home') render();
      return true;
    } catch (e) { handleErr(e, !!cached); return false; }
  }

  function selectDate(d) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return;
    S.date = d; loadDays(); render();
  }

  /* ---------- starting and opening rosters ---------- */
  function blankDraft(date) {
    return { id: '', date: date, title: 'Daily roster', plannedBy: S.user, note: '', off: [], asg: {}, dirty: true, savedAt: '' };
  }

  function fromRoster(r) {
    return { id: r.id, date: r.date, title: r.title || 'Roster', plannedBy: r.plannedBy || S.user, note: r.note || '', off: r.off || [], asg: fromShifts(r.shifts || []), dirty: false, savedAt: r.savedAt || '' };
  }

  /* New roster: blank or a template. The calendar then asks for the date, and the editor opens on it. */
  function startSheet() {
    const tpls = (S.boot && S.boot.templates) || [];
    const tplRows = tpls.map(t => '<button class="pick" data-act="startTpl" data-back="new" data-n="' + esc(t.name) + '"><span class="pn">' + esc(t.name) + '<small>' + t.shifts + ' shifts</small></span></button>').join('');
    openSheet('New roster',
      '<p class="muted" style="margin:0 0 10px">Pick a starting point. You will then choose the roster date.</p>' +
      '<button class="pick" data-act="startBlank"><span class="pn">Blank roster<small>Start with no staff assigned</small></span></button>' +
      (tplRows ? '<p class="muted" style="margin:14px 0 6px">Or start from a template</p>' + tplRows : '<p class="muted">Save a roster as a template to reuse it on other days.</p>'));
  }

  /* ---------- calendar sheet: replaces the device date picker (works the same on desktop and iPhone) ---------- */
  const CAL = { y: 0, m: 0, sel: '', onUse: null, onCancel: null };
  /* Opens the calendar. onUse(date) runs when "Use date" is tapped; onCancel() runs on Cancel (default: close the sheet). */
  function calendar(initial, title, onUse, onCancel) {
    const base = parseYmd(/^\d{4}-\d{2}-\d{2}$/.test(initial || '') ? initial : TODAY());
    CAL.y = base.getFullYear(); CAL.m = base.getMonth(); CAL.sel = ymd(base);
    CAL.onUse = onUse; CAL.onCancel = onCancel || null;
    $('#modalRoot').innerHTML = '<div class="backdrop" data-act="calCancel"></div>' +
      '<div class="sheet cal-sheet" role="dialog" aria-modal="true" aria-label="' + esc(title) + '">' +
      '<div class="grab"></div>' +
      '<div class="sh"><h3>' + esc(title) + '</h3><button class="icon-btn" data-act="calCancel" aria-label="Close">' + svg('close') + '</button></div>' +
      '<div class="sb"></div>' +
      '<div class="sf"><button class="btn ghost" data-act="calCancel">Cancel</button><button class="btn primary" data-act="calUse">Use date</button></div></div>';
    document.body.classList.add('noscroll');
    if (S.layers[S.layers.length - 1] !== 'sheet') layerPush('sheet');
    drawCal();
  }

  function drawCal() {
    const sb = $('#modalRoot .cal-sheet .sb'); if (!sb) return;
    const first = new Date(CAL.y, CAL.m, 1), today = TODAY();
    const lead = (first.getDay() + 6) % 7, count = new Date(CAL.y, CAL.m + 1, 0).getDate();
    let cells = '';
    for (let i = 0; i < lead; i++) cells += '<span class="cal-day blank" aria-hidden="true"></span>';
    for (let d = 1; d <= count; d++) {
      const v = CAL.y + '-' + pad(CAL.m + 1) + '-' + pad(d), on = v === CAL.sel;
      cells += '<button type="button" class="cal-day' + (on ? ' sel' : '') + (v === today ? ' today' : '') + '" data-act="calDay" data-d="' + v + '"' +
        (on ? ' aria-pressed="true"' : '') + ' aria-label="' + esc(longDate(v)) + '">' + d + '</button>';
    }
    sb.innerHTML = '<div class="cal-head"><button type="button" class="icon-btn" data-act="calPrev" aria-label="Previous month">' + svg('back') + '</button>' +
      '<span class="cal-month">' + esc(first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })) + '</span>' +
      '<button type="button" class="icon-btn" data-act="calNext" aria-label="Next month">' + svg('chev') + '</button></div>' +
      '<div class="cal-week">' + ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(w => '<span>' + w + '</span>').join('') + '</div>' +
      '<div class="cal-grid">' + cells + '</div>' +
      '<p class="cal-sel">' + esc(longDate(CAL.sel)) + '</p>';
  }

  function startBlank() {
    calendar(S.date, 'Roster date', date => { closeSheetDom(); S.date = date; S.ed = blankDraft(date); enterEdit(); render(); }, startSheet);
  }

  function startTpl(name, back) {
    calendar(S.date, 'Roster date', date => startTplAt(name, date), back === 'tpl' ? () => tplOpen(name) : startSheet);
  }

  async function startTplAt(name, date) {
    closeSheetDom(); S.date = date;
    try {
      const j = await api('templateGet', { name: name });
      const d = blankDraft(date);
      d.title = name; d.asg = fromShifts(j.shifts || []);
      S.ed = d; enterEdit(); render();
    } catch (e) { handleErr(e); }
  }

  /* Templates can be edited: the same editor, saved back under the template name. */
  async function startTplEdit(name) {
    closeSheetDom();
    try {
      const j = await api('templateGet', { name: name });
      const d = blankDraft(TODAY());
      d.title = name; d.tpl = name; d.asg = fromShifts(j.shifts || []); d.dirty = false;
      S.ed = d; enterEdit(); render();
    } catch (e) { handleErr(e); }
  }

  async function saveTplEdit() {
    const d = S.ed; if (!d || !d.tpl) return;
    const name = String(d.title || '').trim();
    if (!name) return toast('Give the template a name', true);
    const shifts = toShifts(d);
    if (!shifts.length) return toast('Assign at least one person to a line and shift', true);
    try {
      await api('templateSave', { name: name, shifts: shifts });
      if (d.tpl.toLowerCase() !== name.toLowerCase()) await api('templateDelete', { name: d.tpl });
      const list = (S.boot.templates || []).filter(t => t.name !== d.tpl && t.name.toLowerCase() !== name.toLowerCase());
      list.push({ name: name, savedBy: S.user, savedAt: '', shifts: shifts.length });
      list.sort((a, b) => byName(a.name, b.name));
      S.boot.templates = list; store.set('boot', S.boot);
      d.dirty = false; leaveEditor(); toast('Template saved');
    } catch (e) { handleErr(e); }
  }

  async function openRoster(id) {
    closeSheetDom();
    const cached = store.get('r.' + id);
    if (cached) { S.ed = fromRoster(cached); enterEdit(); render(); }
    else { S.ed = null; progressive(); }
    try {
      const j = await api('roster', { id: id });
      store.set('r.' + id, j.roster);
      if (S.ed && S.ed.dirty) return;          // do not overwrite edits in progress
      S.ed = fromRoster(j.roster); enterEdit(); render();
    } catch (e) { handleErr(e); }
  }

  function progressive() { $('#app').innerHTML = '<div class="boot"><div class="skel" style="width:200px;height:14px"></div><div class="skel" style="width:140px;height:14px"></div></div>'; }
  /* ---------- editor: staff first ----------
     The editor holds S.ed.asg: one assignment per person { line, start, end, tasks }.
     Saving converts them to roster shifts (one slot per line and time); opening converts back. */
  const mins = t => { const m = /^(\d{2}):(\d{2})$/.exec(t || ''); return m ? (+m[1]) * 60 + (+m[2]) : 0; };
  const shiftList = () => (S.boot && Array.isArray(S.boot.shifts)) ? S.boot.shifts : [];
  const lineIdx = l => { const i = ((S.boot && S.boot.lines) || []).indexOf(l); return i < 0 ? 999 : i; };
  const uniq = a => a.filter((v, i) => a.indexOf(v) === i);
  function activeTasks() { return ((S.boot && S.boot.tasks) || []).filter(t => t.status !== 'Inactive'); }
  function stdTasks(line) { return line ? activeTasks().filter(t => t.line === line).map(t => t.name) : []; }
  function allTaskNames() { return activeTasks().map(t => t.name); }

  /* Staff come from the latest bootstrap. Someone already assigned who is no longer on the list is still shown, flagged. */
  function staffNames(d) {
    const set = {};
    (Array.isArray(S.boot.staff) ? S.boot.staff : (S.team || []).filter(p => p.status !== 'Inactive').map(p => p.name)).forEach(n => { set[n] = true; });
    Object.keys(d.asg).forEach(n => { set[n] = true; });
    (d.off || []).forEach(o => { set[o.name] = true; });
    return sortAZ(Object.keys(set));
  }

  function shiftNameOf(start, end) {
    const s = shiftList().find(x => x.start === start && (x.end || '') === (end || ''));
    return s ? s.name : (start + (end ? '–' + end : ''));
  }
  function asgLabel(a) {
    const n = (a.tasks || []).length;
    return a.line + ' · ' + shiftNameOf(a.start, a.end) + ' · ' + n + (n === 1 ? ' task' : ' tasks');
  }

  function freshTag() {
    if (S.fresh === true) return '<small class="fresh ok">Up to date with the Sheet</small>';
    if (S.fresh === 'failed') return '<small class="fresh warn">Could not reach the Sheet. Showing saved data.</small>';
    return '<small class="fresh">Updating from the Sheet…</small>';
  }

  /* Assignments (one per person) to roster shifts: one slot per line and time, people sorted by name, slot tasks empty. */
  function toShifts(d) {
    const slots = {}, order = [];
    Object.keys(d.asg || {}).sort(byName).forEach(name => {
      const a = d.asg[name];
      if (!a || !a.line || !a.start) return;
      const k = a.line + '|' + a.start + '|' + (a.end || '');
      if (!slots[k]) { slots[k] = { line: a.line, start: a.start, end: a.end || '', tasks: [], staff: [] }; order.push(k); }
      slots[k].staff.push({ name: name, tasks: uniq((a.tasks || []).slice()) });
    });
    order.sort((x, y) => (lineIdx(slots[x].line) - lineIdx(slots[y].line)) || (mins(slots[x].start) - mins(slots[y].start)) || (mins(slots[x].end) - mins(slots[y].end)));
    return order.map(k => slots[k]);
  }

  /* Saved shifts to assignments. Slot-level tasks from older rosters and templates are added to each person. */
  function fromShifts(shifts) {
    const asg = {};
    (shifts || []).forEach(sh => (sh.staff || []).forEach(x => {
      asg[x.name] = { line: sh.line || '', start: sh.start || '', end: sh.end || '', tasks: uniq((sh.tasks || []).concat(x.tasks || [])) };
    }));
    return asg;
  }

  function isOff(d, n) { return (d.off || []).some(o => o.name === n); }

  function renderEditor() {
    const d = S.ed, isTpl = !!d.tpl, names = staffNames(d);
    const on = names.filter(n => d.asg[n]).length, offN = names.filter(n => isOff(d, n)).length;
    const f = $('#edFltr'), keep = f ? f.value : '';
    document.body.classList.remove('shell');
    const head = '<header class="topbar"><button class="icon-btn" data-act="backHome" aria-label="Back">' + svg('back') + '</button>' +
      '<div class="ttl"><input class="ed-title" data-in="title" value="' + esc(d.title) + '" aria-label="' + (isTpl ? 'Template name' : 'Roster name') + '"></div>' +
      '<div class="tb-r">' + (d.dirty ? 'Not saved' : 'Saved') + '</div></header>';
    const dateBlock = isTpl ? '<p class="muted sumline">Template · a starting point for any day</p>'
      : '<button type="button" class="datechip" data-act="pickEdDate" aria-label="Change roster date">' + svg('cal') + '<span>' + esc(longDate(d.date)) + '</span></button>';
    const list = names.length
      ? '<div class="staff-list">' + names.map(staffRow).join('') + '</div>'
      : '<div class="empty"><h3>No staff yet</h3><p class="muted">Add names under More → Team, or in the Google Sheet.</p></div>';
    const rest = isTpl ? '' :
      '<div class="note"><div class="h">Note for staff (bottom of the PDF)</div>' +
      '<textarea data-in="note" rows="3" maxlength="600" aria-label="Note for staff">' + esc(d.note) + '</textarea></div>' +
      '<div style="text-align:center"><button class="link" data-act="saveTpl">Save as template</button></div>';
    const dock = isTpl
      ? '<button class="btn ghost" data-act="backHome">Cancel</button><button class="btn primary" data-act="saveTplEdit">' + svg('check') + ' Save template</button>'
      : '<button class="btn ghost" data-act="saveOnly">Save</button><button class="btn primary" data-act="savePdf">' + svg('share') + ' Save &amp; PDF</button>';
    const summary = isTpl ? on + ' assigned' : on + ' on duty · ' + offN + ' off duty';
    $('#app').innerHTML = '<div class="wrap">' + head + dateBlock +
      '<div class="sec-h"><div><h2>Staff</h2>' + freshTag() + '</div></div>' +
      '<p class="muted sumline">' + summary + ' · ' + names.length + (names.length === 1 ? ' person' : ' people') + ' on the staff list</p>' +
      '<input id="edFltr" class="search" type="search" placeholder="Search names" data-in="filter" aria-label="Search names">' +
      '<div style="margin-top:10px">' + list + '</div>' + rest + '</div>' +
      '<div class="dock">' + dock + '</div>';
    if (keep) { const nf = $('#edFltr'); if (nf) { nf.value = keep; filterRows(keep, '#app'); } }
  }

  function staffRow(n) {
    const a = S.ed.asg[n], off = isOff(S.ed, n);
    const listed = (S.boot.staff || []).indexOf(n) >= 0;
    const sub = a ? asgLabel(a) + (listed ? '' : ' · not on the staff list') : off ? 'Off duty today' : 'Not assigned yet';
    return '<button type="button" class="staff-row' + (a ? ' on' : off ? ' off' : '') + '" data-act="asOpen" data-n="' + esc(n) + '" data-tn="' + esc(n.toLowerCase()) + '">' +
      '<span class="sr-body"><span class="sr-name">' + esc(n) + '</span><span class="sr-sub">' + esc(sub) + '</span></span>' + svg('chev') + '</button>';
  }

  function pickEdDate() {
    calendar(S.ed.date, 'Roster date', v => { closeSheet(); S.ed.date = v; S.ed.dirty = true; renderEditor(); }, null);
  }

  /* ---------- assign sheet: duty, line tasks, shift, general tasks ---------- */
  let AS = null;
  function generalTasks() { return activeTasks().filter(t => !t.line).map(t => t.name); }
  function lineTaskNames(line) { return line ? activeTasks().filter(t => t.line === line).map(t => t.name) : []; }

  function asOpen(name) {
    if (!S.ed) return;
    const a = S.ed.asg[name] || null, off = isOff(S.ed, name);
    const lt = a ? lineTaskNames(a.line) : [];
    AS = { name: name, mode: off ? 'off' : 'on', saved: !!a || off, line: a ? a.line : '', start: a ? a.start : '', end: a ? (a.end || '') : '',
      custom: !!a && !shiftList().some(s => s.start === a.start && (s.end || '') === (a.end || '')),
      tasks: a ? uniq((a.tasks || []).filter(t => lt.indexOf(t) < 0)) : [],
      shiftOpen: false, timeOpen: false, taskOpen: false, edit: null, err: '' };
    openSheet(name, '', '<button class="btn ghost" data-act="closeSheet">Cancel</button><button class="btn primary" data-act="asSave">Save</button>');
    asDraw();
  }

  function asDraw() {
    const sb = $('#modalRoot .sheet .sb'); if (!sb || !AS) return;
    const keep = {}; sb.querySelectorAll('input').forEach(i => { if (i.id) keep[i.id] = i.value; });
    const seg = '<div class="seg" role="group" aria-label="Duty status">' +
      '<button type="button" class="' + (AS.mode === 'on' ? 'on' : '') + '" data-act="asMode" data-v="on" aria-pressed="' + (AS.mode === 'on') + '">On duty</button>' +
      '<button type="button" class="' + (AS.mode === 'off' ? 'on' : '') + '" data-act="asMode" data-v="off" aria-pressed="' + (AS.mode === 'off') + '">Off duty</button></div>';
    const err = AS.err ? '<p class="err">' + esc(AS.err) + '</p>' : '';
    let html;
    if (AS.mode === 'off') {
      html = err + seg + '<p class="muted asSub">' + esc(AS.name) + ' is off duty for this roster. Nothing else is needed.</p>';
    } else {
      const lines = S.boot.lines || [];
      const lineChips = lines.length
        ? lines.map(l => '<button type="button" class="opt' + (l === AS.line ? ' on' : '') + '" data-act="asLine" data-v="' + esc(l) + '">' + esc(l) + '</button>').join('')
        : '<p class="muted">No production lines yet. Add them in the Google Sheet.</p>';
      html = err + seg + '<div class="as-h">Production line</div><div class="opts">' + lineChips + '</div>' +
        (AS.line ? lineTasksBlock() : '') + shiftBlock() + taskBlock() +
        (AS.saved ? '<div style="text-align:center;margin-top:14px"><button type="button" class="link danger" data-act="asRemove">Remove from roster</button></div>' : '');
    }
    sb.innerHTML = html;
    Object.keys(keep).forEach(id => { const el = document.getElementById(id); if (el) el.value = keep[id]; });
  }

  /* Inline edit row used for line tasks and general tasks. */
  function editRow() {
    return '<div class="tk-edit"><input id="teVal" class="search" value="' + esc(AS.edit.value) + '" maxlength="120" aria-label="Task name">' +
      '<div class="tk-edit-b"><button type="button" class="mini" data-act="teCancel">Cancel</button>' +
      (AS.edit.old ? '<button type="button" class="mini danger" data-act="teOff">Remove</button>' : '') +
      '<button type="button" class="mini primary" data-act="teSave">Save</button></div></div>';
  }
  function editing(kind, n) { return AS.edit && AS.edit.kind === kind && AS.edit.old === n; }

  function lineTasksBlock() {
    const names = lineTaskNames(AS.line);
    const chips = names.map(n => '<button type="button" class="lt-chip' + (editing('line', n) ? ' on' : '') + '" data-act="ltEdit" data-n="' + esc(n) + '">' + esc(n) + '</button>').join('');
    const editRowHtml = AS.edit && AS.edit.kind === 'line' ? editRow() : '';
    return '<div class="as-h">Line tasks · ' + esc(AS.line) + '</div>' +
      '<div class="lt-box">' +
      (chips ? '<div class="lt-chips">' + chips + '</div>' : '<p class="muted asSub" style="margin:0">No line tasks yet.</p>') +
      editRowHtml +
      (AS.edit && AS.edit.kind === 'line' && !AS.edit.old ? '' :
        '<div class="as-add"><input id="ltNew" class="search" type="text" placeholder="Add a line task" maxlength="120" aria-label="New line task"><button type="button" class="btn sm ghost" data-act="ltAdd">Add</button></div>') +
      '</div><p class="muted asSub">Everyone on this line does these. Tap a task to edit it.</p>';
  }

  function shiftLabel(start, end) {
    const sh = shiftList().find(x => x.start === start && (x.end || '') === (end || ''));
    const t = start + '–' + end;
    if (!sh) return t;
    return String(sh.name).indexOf(start) >= 0 ? t : sh.name + ' · ' + t;
  }

  function shiftBlock() {
    const shifts = shiftList();
    const curIdx = shifts.findIndex(s => s.start === AS.start && (s.end || '') === AS.end);
    const label = !AS.start ? 'Choose a shift' : AS.custom ? 'Custom time · ' + AS.start + '–' + AS.end : shiftLabel(AS.start, AS.end);
    let h = '<div class="as-h">Shift</div>' +
      '<button type="button" class="dd" data-act="shiftToggle" aria-expanded="' + AS.shiftOpen + '"><span>' + esc(label) + '</span>' + svg('chev') + '</button>';
    if (AS.shiftOpen) {
      h += '<div class="dd-list shift-list" role="listbox">' + (shifts.length
        ? shifts.map((s, i) => '<button type="button" class="dd-item' + (i === curIdx && !AS.custom ? ' on' : '') + '" data-act="asShift" data-i="' + i + '"><span class="di-n">' + esc(s.name) + '</span><small>' + esc(s.start) + '–' + esc(s.end) + '</small></button>').join('')
        : '<p class="muted asSub">No shifts in the Google Sheet yet.</p>') + '</div>';
    }
    h += '<button type="button" class="link" data-act="customToggle">' + (AS.timeOpen ? 'Hide time editor' : 'Edit this shift time') + '</button>';
    if (AS.timeOpen) {
      h += '<div class="time-row"><label>Start<input id="tStart" type="time" value="' + esc(AS.start) + '"></label><label>End<input id="tEnd" type="time" value="' + esc(AS.end) + '"></label></div>' +
        '<p class="muted asSub">Changes this roster only. The shift in the Google Sheet stays the same.</p>' +
        '<button type="button" class="btn sm primary" data-act="customApply">Use this time</button>';
    }
    return h;
  }

  function taskBlock() {
    const gen = generalTasks();
    const extra = AS.tasks.filter(t => gen.indexOf(t) < 0);
    const count = AS.tasks.length;
    const row = n => {
      if (editing('gen', n)) return editRow();
      const on = AS.tasks.indexOf(n) >= 0;
      return '<div class="task-row-w"><button type="button" class="task-row' + (on ? ' on' : '') + '" data-act="asTask" data-n="' + esc(n) + '" aria-pressed="' + on + '">' +
        '<span class="tk-box">' + (on ? svg('check') : '') + '</span><span class="tk-t">' + esc(n) + '</span></button>' +
        (AS.taskOpen ? '<button type="button" class="mini" data-act="gtEdit" data-n="' + esc(n) + '">Edit</button>' : '') + '</div>';
    };
    let h = '<div class="as-h">General tasks</div>' +
      '<p class="muted asSub">Choose one or more tasks for this person. These are common to all lines.</p>' +
      '<button type="button" class="dd" data-act="asTasksToggle" aria-expanded="' + AS.taskOpen + '"><span>' +
      (count ? count + (count === 1 ? ' task' : ' tasks') + ' selected' : 'Choose general tasks') + '</span>' + svg('chev') + '</button>';
    if (AS.taskOpen) {
      h += '<div class="dd-list">' + (gen.length ? '<div class="tk-g">General · all lines</div>' + gen.map(row).join('') : '<p class="muted asSub">No general tasks yet.</p>') +
        (extra.length ? '<div class="tk-g">Other</div>' + extra.map(t => '<div class="task-row-w"><button type="button" class="task-row on" data-act="asTask" data-n="' + esc(t) + '" aria-pressed="true"><span class="tk-box">' + svg('check') + '</span><span class="tk-t">' + esc(t) + '</span></button></div>').join('') : '') +
        (AS.edit && AS.edit.kind === 'gen' && !AS.edit.old ? editRow() : '') +
        '<div class="as-add"><input id="gtNew" class="search" type="text" placeholder="Add a general task" maxlength="120" aria-label="New general task"><button type="button" class="btn sm ghost" data-act="gtAdd">Add</button></div></div>';
    }
    if (count) h += '<div class="chips-s">' + AS.tasks.map(t => '<span class="chip-s">' + esc(t) + '</span>').join('') + '</div>';
    return h;
  }

  function asMode(v) {
    if (!AS) return;
    AS.mode = v; AS.err = '';
    if (v === 'off') { AS.line = ''; AS.start = ''; AS.end = ''; AS.tasks = []; AS.custom = false; }
    asDraw();
  }

  function asLine(v) {
    if (!AS || v === AS.line) return;
    AS.line = v; AS.edit = null; AS.err = '';
    asDraw();
  }

  function asShift(i) {
    const s = shiftList()[i]; if (!AS || !s) return;
    AS.start = s.start; AS.end = s.end || ''; AS.custom = false; AS.shiftOpen = false; AS.timeOpen = false; AS.err = '';
    asDraw();
  }

  function customApply() {
    if (!AS) return;
    const s = ($('#tStart') || {}).value, e = ($('#tEnd') || {}).value;
    if (!s || !e || s === e) { AS.err = 'Enter a start and an end time.'; return asDraw(); }
    AS.start = s; AS.end = e; AS.custom = true; AS.timeOpen = false; AS.shiftOpen = false; AS.err = '';
    asDraw();
  }

  function asTasksToggle() { if (AS) { AS.taskOpen = !AS.taskOpen; asDraw(); } }

  function asTask(n) {
    if (!AS) return;
    const i = AS.tasks.indexOf(n);
    if (i >= 0) AS.tasks.splice(i, 1); else AS.tasks.push(n);
    AS.err = '';
    asDraw();
  }

  function editTask(kind, old) { if (!AS) return; AS.edit = { kind: kind, old: old, value: old }; asDraw(); }
  function teCancel() { if (AS) { AS.edit = null; asDraw(); } }

  /* Writes one task to the Sheet and to the app's list at once. */
  async function saveTaskRow(oldName, name, line, status) {
    const key = oldName || name;
    S.boot.tasks = (S.boot.tasks || []).filter(t => t.name !== key).concat([{ name: name, line: line, status: status }]);
    asDraw();
    try { await api('taskSave', { name: name, oldName: oldName || '', line: line, status: status }); }
    catch (e) { handleErr(e); }
  }

  async function teSave(off) {
    if (!AS || !AS.edit) return;
    const el = $('#teVal'), v = ((el && el.value) || '').trim();
    const kind = AS.edit.kind, old = AS.edit.old || '', line = kind === 'line' ? AS.line : '';
    const name = v || old;
    if (!off && !name) return toast('Type a task name', true);
    if (!off && activeTasks().some(t => t.name === name && (t.line || '') === line && t.name !== old)) return toast('That task already exists', true);
    AS.edit = null;
    if (off) AS.tasks = AS.tasks.filter(t => t !== old);
    else if (old && AS.tasks.indexOf(old) >= 0) AS.tasks[AS.tasks.indexOf(old)] = name;
    await saveTaskRow(old, name, line, off ? 'Inactive' : 'Active');
  }

  async function addTask(kind) {
    if (!AS) return;
    const el = $(kind === 'line' ? '#ltNew' : '#gtNew'), v = ((el && el.value) || '').trim();
    const line = kind === 'line' ? AS.line : '';
    if (!v) return toast('Type a task first', true);
    if (activeTasks().some(t => t.name === v && (t.line || '') === line)) return toast('That task already exists', true);
    if (kind === 'gen' && AS.tasks.indexOf(v) < 0) AS.tasks.push(v);
    if (el) el.value = '';
    await saveTaskRow('', v, line, 'Active');
  }

  function asSave() {
    if (!AS || !S.ed) return;
    if (AS.mode === 'off') {
      delete S.ed.asg[AS.name];
      S.ed.off = (S.ed.off || []).filter(o => o.name !== AS.name).concat([{ name: AS.name, reason: 'Off duty' }]);
      S.ed.dirty = true; const n = AS.name; AS = null; closeSheet(); renderEditor(); toast(n + ' is off duty');
      return;
    }
    if (!AS.line) { AS.err = 'Choose a production line first. Nothing has been saved.'; return asDraw(); }
    if (!AS.start) { AS.err = 'Choose a shift first. Nothing has been saved.'; return asDraw(); }
    if (AS.edit) { AS.err = 'Finish or cancel the task you are editing first.'; return asDraw(); }
    S.ed.asg[AS.name] = { line: AS.line, start: AS.start, end: AS.end, tasks: uniq(lineTaskNames(AS.line).concat(AS.tasks)) };
    S.ed.off = (S.ed.off || []).filter(o => o.name !== AS.name);
    S.ed.dirty = true; AS = null;
    closeSheet(); renderEditor();
    toast('Assignment saved');
  }

  function asRemove() {
    if (!AS || !S.ed) return;
    const n = AS.name;
    delete S.ed.asg[n]; S.ed.off = (S.ed.off || []).filter(o => o.name !== n);
    S.ed.dirty = true; AS = null;
    closeSheet(); renderEditor();
    toast(n + ' removed from the roster');
  }

  /* Filter any list in a sheet: rows carry data-tn (lower-case name). */
  function filterRows(q, root) {
    q = String(q || '').trim().toLowerCase();
    document.querySelectorAll((root || '#modalRoot') + ' [data-tn]').forEach(el => { el.style.display = (!q || el.dataset.tn.indexOf(q) >= 0) ? '' : 'none'; });
  }

  /* Redraw the open sheet body but keep the search text. */
  function refreshSheet(html) {
    const sb = $('#modalRoot .sb'); if (!sb) return;
    const f = $('#fltr'), v = f ? f.value : '';
    sb.innerHTML = html;
    const nf = $('#fltr'); if (nf && v) { nf.value = v; filterRows(v); }
    if (S.view === 'edit' && S.ed) renderEditor();
  }

  /* ---------- save, PDF, templates, leaving ---------- */
  function payload(d) {
    d = d || S.ed;
    return {
      id: d.id, date: d.date, title: d.title, note: d.note, off: d.off || [],
      shifts: toShifts(d)
    };
  }

  function checkDraft(d) {
    d = d || S.ed;
    if (!String(d.title || '').trim()) return 'Give the roster a title.';
    if (!toShifts(d).length) return 'Assign at least one person to a line and shift.';
    return '';
  }

  function snapshot(d) {
    return { id: d.id, date: d.date, title: d.title, plannedBy: d.plannedBy, note: d.note, off: d.off || [], shifts: toShifts(d), savedAt: d.savedAt };
  }

  /* The draft is captured first, so leaving the editor during the request cannot break the save. */
  async function saveDraft(quiet, draft) {
    const d = draft || S.ed;
    if (!d) return null;
    const err = checkDraft(d);
    if (err) { toast(err, true); return null; }
    try {
      const j = await api('save', payload(d));
      d.id = j.id; d.savedAt = j.savedAt; d.plannedBy = j.plannedBy || d.plannedBy; d.dirty = false;
      store.set('r.' + d.id, snapshot(d));
      if (!quiet) toast('Saved');
      loadDays();
      if (S.view === 'edit' && S.ed === d) renderEditor();
      if (S.reloadPending) { location.reload(); return null; }
      return d;
    } catch (e) { handleErr(e); return null; }
  }

  async function buildFile(d) {
    const blob = await window.RosterPdf.build({
      settings: S.boot.settings || {}, title: d.title, date: d.date, plannedBy: d.plannedBy,
      note: d.note, off: d.off || [], shifts: toShifts(d)
    });
    const safe = String(d.title).replace(/[^a-z0-9]+/gi, '_').slice(0, 40);
    return new File([blob], 'Roster_' + d.date + '_' + safe + '.pdf', { type: 'application/pdf' });
  }

  async function savePdf() {
    if (S.pdfBusy) return;
    const d = S.ed; if (!d) return;
    const err = checkDraft(d); if (err) return toast(err, true);
    S.pdfBusy = true; progress(1);
    const fileP = buildFile(d).catch(() => null);
    try {
      const saved = await saveDraft(true, d);
      if (!saved) return;
      const file = await fileP;
      if (file) { editorToSheet(); donePdf(file); }
      else { leaveEditor(); toast('Roster saved, but the PDF could not be made. Use Save & PDF again.', true); }
    } finally { S.pdfBusy = false; progress(-1); }
  }

  function donePdf(file) {
    const canShare = !!(navigator.canShare && navigator.canShare({ files: [file] }));
    const url = URL.createObjectURL(file);
    const body = '<p class="muted">Your roster is saved. The PDF is not stored anywhere online.</p>' +
      '<p><b>' + esc(file.name) + '</b></p>' +
      '<div class="pdf-actions">' +
      (canShare ? '<button class="btn primary block" data-cb="' + cb(() => shareFile(file)) + '">' + svg('share') + ' Share on WhatsApp</button>' : '') +
      '<a class="btn line block" href="' + url + '" download="' + esc(file.name) + '">Download PDF</a></div>';
    openSheet('Roster saved', body, '<button class="btn primary block" data-act="closeSheet">Home</button>');
  }

  async function shareFile(file) {
    try { await navigator.share({ files: [file], title: file.name }); }
    catch (e) { if (e && e.name !== 'AbortError') toast('Sharing did not work. Use Download instead.', true); }
  }

  function backHome() {
    if (S.ed && S.ed.dirty) return confirmBox('Leave without saving?', 'Your changes to this roster are not saved yet.', 'Leave', leaveEditor, true);
    leaveEditor();
  }

  function saveTpl() {
    const err = checkDraft();
    if (err) return toast(err, true);
    openSheet('Save as template',
      '<p class="muted">Reuse this roster on any day, for example "Monday roster".</p>' +
      '<div class="field"><label for="tplName">Template name</label><input id="tplName" value="' + esc(S.ed.title) + '" maxlength="60"></div>',
      '<button class="btn ghost" data-act="closeSheet">Cancel</button><button class="btn primary" data-cb="' + cb(saveTemplate) + '">Save template</button>');
  }

  async function saveTemplate() {
    const name = ($('#tplName').value || '').trim();
    if (!name) return toast('Name the template', true);
    try {
      await api('templateSave', { name: name, shifts: payload().shifts });
      const list = (S.boot.templates || []).filter(t => t.name.toLowerCase() !== name.toLowerCase());
      list.push({ name: name, savedBy: S.user, savedAt: '', shifts: toShifts(S.ed).length });
      list.sort((a, b) => byName(a.name, b.name));
      S.boot.templates = list;
      store.set('boot', S.boot);
      closeSheet();
      toast('Template "' + name + '" saved');
    } catch (e) { handleErr(e); }
  }

  /* ---------- People tab: person-first planning for the chosen day ---------- */
  async function loadFull(ids) {
    for (const id of ids) {
      if (S.full[id] || S.fetching[id]) continue;
      const c = store.get('r.' + id);
      if (c && c.shifts) { S.full[id] = c; continue; }
      S.fetching[id] = true;
      try {
        const j = await api('roster', { id: id });
        S.full[id] = j.roster; store.set('r.' + id, j.roster);
      } catch (e) { handleErr(e, true); }
      S.fetching[id] = false;
    }
    if (S.view === 'app' && S.tab === 'people') render();
  }

  function assignmentsOf(name) {
    const parts = [], offs = [];
    dayRosters().forEach(r => {
      const f = S.full[r.id]; if (!f) return;
      (f.shifts || []).forEach(sh => sh.staff.forEach(x => {
        if (x.name === name) parts.push(sh.line + ' ' + range(sh) + (x.tasks.length ? ' · ' + x.tasks.length + ' task' + (x.tasks.length > 1 ? 's' : '') : ''));
      }));
      (f.off || []).forEach(o => { if (o.name === name) offs.push(o.reason || 'Not on duty'); });
    });
    return { parts: parts, offs: offs };
  }

  function dayRosters() { return S.days[TODAY()] || []; }

  async function loadTeam() {
    if (S.teamLoaded) return;
    const a = await api('staffList'); S.team = a.people || []; S.teamLoaded = true;
  }

  function viewPeople() {
    const rs = dayRosters(), ini = n => String(n || '?').split(/\s+/).slice(0, 2).map(w => w.charAt(0)).join('').toUpperCase();
    loadFull(rs.map(r => r.id));
    const rows = sortAZ(S.boot.staff || []).map(n => {
      const a = assignmentsOf(n);
      const status = a.parts.length ? a.parts.join('; ') : (a.offs.length ? a.offs[0] : (rs.length ? 'Not planned today' : 'No roster today'));
      return '<div class="prow3" data-tn="' + esc(n.toLowerCase()) + '">' +
        '<button class="pbtn" data-act="personSheet" data-n="' + esc(n) + '"><span class="av">' + esc(ini(n)) + '</span>' +
        '<span class="pn"><b>' + esc(n) + '</b><small>' + esc(status) + '</small></span>' +
        (a.parts.length ? '<span class="chip ok">' + a.parts.length + (a.parts.length > 1 ? ' slots' : ' slot') + '</span>' : '') + '</button>' +
        '<button class="icon-btn" data-act="personEdit" data-n="' + esc(n) + '" aria-label="Edit ' + esc(n) + '">' + svg('edit') + '</button></div>';
    }).join('');
    return '<div class="wrap">' + topbar('Staff') +
      '<div class="sec-h"><div><h2>Team</h2><small class="muted">Tap a name to plan today. Pencil to edit.</small></div>' +
      '<button class="btn sm primary" data-act="personEdit">' + svg('plus') + ' Add person</button></div>' +
      (S.boot.staff && S.boot.staff.length ? '<input class="search" type="search" placeholder="Search names" data-in="filter" aria-label="Search names"><div class="plist">' + rows + '</div>' : '<p class="muted">No team members yet. Tap Add person.</p>') +
      '</div>';
  }

  function personSheet(n) {
    S.personName = n;
    if (!dayRosters().length) return toast('No roster for this day yet', true);
    openSheet(n, personBody(n), '<button class="btn primary block" data-act="closeSheet">Done</button>');
  }

  function personBody(n) {
    const rs = dayRosters();
    const now = [];
    rs.forEach(r => {
      const f = S.full[r.id]; if (!f) return;
      (f.shifts || []).forEach((sh, i) => sh.staff.forEach(x => { if (x.name === n) now.push({ rid: r.id, i: i, sh: sh, tasks: x.tasks }); }));
    });
    const current = now.length ? now.map(c => '<div class="cur"><div class="cur-t"><b>' + esc(c.sh.line) + '</b><small>' + esc(range(c.sh)) + '</small></div>' +
      '<div class="tk">' + (c.tasks.length ? c.tasks.map(t => '<span class="chip">' + esc(t) + '</span>').join('') : '<span class="tk none">No tasks</span>') + '</div>' +
      '<button class="btn sm ghost" data-act="unassign" data-r="' + esc(c.rid) + '" data-i="' + c.i + '" data-n="' + esc(n) + '">Remove from slot</button></div>').join('')
      : '<p class="muted">Not on a time slot today yet.</p>';
    const slots = [];
    rs.forEach(r => {
      const f = S.full[r.id]; if (!f) return;
      (f.shifts || []).forEach((sh, i) => slots.push({ v: r.id + '|' + i, label: sh.line, when: range(sh) }));
    });
    if (!S.pSlot || !slots.some(s => s.v === S.pSlot)) S.pSlot = slots.length ? slots[0].v : '';
    const chips = slots.map(s => '<button type="button" class="slotchip' + (s.v === S.pSlot ? ' on' : '') + '" data-act="pickSlot" data-v="' + esc(s.v) + '"><b>' + esc(s.label) + '</b><small>' + esc(s.when) + '</small></button>').join('');
    const taskRows = sortAZ(activeTasks().map(x => x.name)).map(t =>
      '<label class="tpick" data-tn="' + esc(t.toLowerCase()) + '"><input class="ptask" type="checkbox" value="' + esc(t) + '"><span>' + esc(t) + '</span></label>').join('');
    const addBlock = slots.length
      ? '<div class="sgroup"><b>Add to a time slot</b></div><div class="slotgrid">' + chips + '</div>' +
        '<div class="sgroup"><b>Tasks on that slot</b></div>' +
        '<input id="fltr" class="search" type="search" placeholder="Search tasks" data-in="filter" aria-label="Search tasks">' +
        '<div class="tgrid">' + (taskRows || '<p class="muted">No tasks yet.</p>') + '</div>' +
        '<div class="field" style="margin-top:12px"><label for="nTask2">Create a new task</label><input id="nTask2" placeholder="e.g. Pallet wrap"></div>' +
        '<div class="field"><label for="nTask2Line">Line (optional)</label><select id="nTask2Line"><option value="">Any line</option>' + (S.boot.lines || []).map(l => '<option>' + esc(l) + '</option>').join('') + '</select></div>' +
        '<div class="add-row"><button class="btn ghost" data-act="personNewTask">Create task</button><button class="btn primary" data-act="personAdd">Add to slot</button></div>'
      : '<p class="err">Create a time slot on the roster first.</p>';
    return '<div class="sgroup"><b>Today</b></div>' + current + addBlock;
  }

  function pickSlot(v) {
    S.pSlot = v;
    document.querySelectorAll('#modalRoot .slotchip').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  }

  async function personAdd() {
    const v = S.pSlot || '';
    if (!v) return toast('Choose a time slot first', true);
    const parts = v.split('|'), rid = parts[0], idx = +parts[1];
    const f = JSON.parse(JSON.stringify(S.full[rid] || {}));
    const sh = (f.shifts || [])[idx];
    if (!sh) return toast('That time slot is no longer there. Reopen the day.', true);
    if (sh.staff.some(x => x.name === S.personName)) return toast('Already on this slot', true);
    const tasks = Array.prototype.map.call(document.querySelectorAll('#modalRoot .ptask:checked'), el => el.value);
    sh.staff.push({ name: S.personName, tasks: tasks });
    try {
      const j = await saveRosterCopy(f);
      S.full[rid] = Object.assign(f, { savedAt: j.savedAt });
      store.set('r.' + rid, S.full[rid]);
      toast('Added to ' + sh.line);
      loadDays();
      refreshSheet(personBody(S.personName));
      render();
    } catch (e) { handleErr(e); }
  }

  async function unassign(rid, idx, name) {
    const f = JSON.parse(JSON.stringify(S.full[rid] || {}));
    const sh = (f.shifts || [])[idx]; if (!sh) return;
    sh.staff = sh.staff.filter(x => x.name !== name);
    try {
      const j = await saveRosterCopy(f);
      S.full[rid] = Object.assign(f, { savedAt: j.savedAt });
      store.set('r.' + rid, S.full[rid]);
      toast(name + ' removed from ' + sh.line);
      refreshSheet(personBody(name));
      render();
    } catch (e) { handleErr(e); }
  }

  function saveRosterCopy(f) {
    return api('save', {
      id: f.id, date: f.date, title: f.title, note: f.note || '', off: f.off || [],
      shifts: (f.shifts || []).map(s => ({ line: s.line, start: s.start, end: s.end || '', tasks: s.tasks || [], staff: s.staff || [] }))
    });
  }

  async function personNewTask() {
    const name = ($('#nTask2') ? $('#nTask2').value : '').trim();
    const line = $('#nTask2Line') ? $('#nTask2Line').value : '';
    if (!name) return toast('Type the new task name', true);
    try {
      const j = await api('taskSave', { name: name, line: line });
      S.boot.tasks = j.tasks || S.boot.tasks; store.set('boot', S.boot);
      toast('Task created. Tick it to add it.');
      refreshSheet(personBody(S.personName));
    } catch (e) { handleErr(e); }
  }

  /* ---------- templates ---------- */
  function viewTemplates() {
    const list = S.boot.templates || [];
    const rows = list.map(t => '<button class="pick" data-act="tplOpen" data-n="' + esc(t.name) + '" data-tn="' + esc(t.name.toLowerCase()) + '"><span class="pn">' + esc(t.name) + '<small>' + t.shifts + ' shifts</small></span><span class="chip">Open</span></button>').join('');
    return '<div class="wrap">' + topbar('Templates') + '<div class="sec-h"><h2>Saved templates</h2></div>' +
      (rows ? '<input class="search" type="search" placeholder="Search templates" data-in="filter" aria-label="Search templates">' + '<div style="margin-top:8px">' + rows + '</div>'
        : '<div class="empty"><h3>No templates yet</h3><p class="muted">Open a roster and tap Template to save it, for example "Monday roster".</p></div>') +
      '<p class="muted" style="margin-top:12px">A template holds shifts, people and tasks. Use it on any day, then edit it.</p></div>';
  }

  function tplOpen(name) {
    openSheet(name, '<p class="muted">Use this template as a new roster for ' + esc(longDate(S.date)) + ', or delete it.</p>',
      '<button class="btn ghost" data-cb="' + cb(() => confirmBox('Delete template?', '"' + name + '" will be removed. Rosters already made are not changed.', 'Delete', () => tplDelete(name), true)) + '">Delete</button>' +
      '<button class="btn ghost" data-act="tplEdit" data-n="' + esc(name) + '">Edit</button>' +
      '<button class="btn primary" data-act="startTpl" data-back="tpl" data-n="' + esc(name) + '">Use for this day</button>');
  }

  async function tplDelete(name) {
    try {
      await api('templateDelete', { name: name });
      S.boot.templates = (S.boot.templates || []).filter(t => t.name !== name);
      store.set('boot', S.boot);
      closeSheet(); render(); toast('Template deleted');
    } catch (e) { handleErr(e); }
  }

  /* ---------- More, team and tasks ---------- */
  /* Settings page: profile card, grouped rows with icons. */
  function viewMore() {
    const s = S.boot.settings || {};
    const dark = isDark();
    const initials = String(S.user || '?').split(/\s+/).slice(0, 2).map(w => w.charAt(0)).join('').toUpperCase();
    const row = (act, icon, title, sub, extra) => '<button class="set-row" data-act="' + act + '"><span class="set-ic">' + svg(icon) + '</span>' +
      '<span class="set-t"><b>' + title + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span>' + (extra || svg('chev')) + '</button>';
    const sw = '<span class="switch' + (dark ? ' on' : '') + '" aria-hidden="true"><i></i></span>';
    return '<div class="wrap"><header class="topbar"><div class="ttl">Settings</div></header>' +
      '<div class="profile"><span class="avatar">' + esc(initials) + '</span><div><b>' + esc(S.user) + '</b>' +
      '<small>' + (S.role === 'manager' ? 'Manager' : 'Staff') + ' · ' + esc(s.COMPANY_NAME || 'Kisaan') + '</small></div></div>' +
      '<div class="set-h">Planning</div><div class="set-g">' +
      row('team', 'people', 'Team & tasks', 'Names, roles and the task list') +
      '</div><div class="set-h">Appearance</div><div class="set-g">' +
      row('toggleTheme', 'moon', 'Dark mode', dark ? 'On' : 'Off', sw) +
            '</div><div class="set-h">Account</div><div class="set-g">' +
      row('signOut', 'logout', 'Sign out', 'Signed in as ' + S.user) +
      '</div><p class="ver">Daily Staff Roster Plan · v' + esc(window.KR_VERSION) + '</p></div>';
  }

  function viewTeam() {
    const people = (S.team || []).slice().sort((a, b) => byName(a.name, b.name));
    const tasks = (S.taskAll || []).slice().sort((a, b) => byName(a.name, b.name));
    const pRows = people.map(p => '<button class="pick" data-act="personEdit" data-n="' + esc(p.name) + '"><span class="pn">' + esc(p.name) +
      '<small>' + (p.role === 'manager' ? 'Manager' : 'Staff') + (p.status === 'Inactive' ? ' · Inactive' : '') + '</small></span><span class="chip">Edit</span></button>').join('');
    const tRows = tasks.map(t => '<button class="pick" data-act="taskEdit" data-n="' + esc(t.name) + '"><span class="pn">' + esc(t.name) +
      '<small>' + esc(t.line || 'Any line') + (t.status === 'Inactive' ? ' · Inactive' : '') + '</small></span><span class="chip">Edit</span></button>').join('');
    return '<div class="wrap">' + topbar('Team &amp; tasks', '<button class="icon-btn" data-act="backMore" aria-label="Back">' + svg('back') + '</button>') +
      '<div class="sec-h"><h2>Team</h2><button class="btn sm primary" data-act="personEdit">' + svg('plus') + ' Add person</button></div>' +
      (pRows || '<p class="muted">Loading…</p>') +
      '<div class="sec-h" style="margin-top:18px"><h2>Tasks</h2><button class="btn sm primary" data-act="taskEdit">' + svg('plus') + ' Add task</button></div>' +
      (tRows || '<p class="muted">No tasks yet.</p>') +
      '<p class="muted" style="margin-top:12px">Only Managers sign in. Staff appear on rosters and PDFs by name. Rotate the team PIN when someone leaves.</p></div>';
  }

  async function openTeam() {
    S.tab = 'team'; S.view = 'app'; render();
    try {
      const a = await api('staffList'), b = await api('taskList');
      S.team = a.people || []; S.taskAll = b.tasks || [];
    } catch (e) { handleErr(e); return; }
    render();
  }

  function refreshBootStaff() {
    S.boot.staff = (S.team || []).filter(p => p.status !== 'Inactive').map(p => p.name);
    store.set('boot', S.boot);
  }

  function personEdit(name) {
    if (!S.teamLoaded) return loadTeam().then(() => personEdit(name), e => handleErr(e));
    const p = (S.team || []).find(x => x.name === name) || { name: '', role: 'staff', status: 'Active' };
    openSheet(name ? 'Edit person' : 'Add person',
      '<div class="field"><label for="eName">Name</label><input id="eName" value="' + esc(p.name) + '" maxlength="80"></div>' +
      '<div class="field"><label for="eRole">Role</label><select id="eRole">' +
      '<option value="staff"' + (p.role !== 'manager' ? ' selected' : '') + '>Staff (on rosters and PDFs)</option>' +
      '<option value="manager"' + (p.role === 'manager' ? ' selected' : '') + '>Manager (can sign in and plan)</option></select></div>' +
      '<div class="field"><label for="eStatus">Status</label><select id="eStatus"><option' + (p.status !== 'Inactive' ? ' selected' : '') + '>Active</option>' +
      '<option' + (p.status === 'Inactive' ? ' selected' : '') + '>Inactive</option></select></div>',
      '<button class="btn ghost" data-act="closeSheet">Cancel</button><button class="btn primary" data-cb="' + cb(() => savePerson(name)) + '">Save</button>');
  }

  async function savePerson(oldName) {
    const body = { name: $('#eName').value.trim(), oldName: oldName || '', role: $('#eRole').value, status: $('#eStatus').value };
    if (!body.name) return toast('Enter a name', true);
    try {
      const j = await api('staffSave', body);
      S.team = j.people || S.team;
      refreshBootStaff(); closeSheet(); render(); toast('Saved');
    } catch (e) { handleErr(e); }
  }

  function taskEdit(name) {
    const t = (S.taskAll || []).find(x => x.name === name) || { name: '', line: '', status: 'Active' };
    const lines = S.boot.lines || [];
    openSheet(name ? 'Edit task' : 'Add task',
      '<div class="field"><label for="tName">Task name</label><input id="tName" value="' + esc(t.name) + '" maxlength="120"></div>' +
      '<div class="field"><label for="tLine">Line</label><select id="tLine"><option value="">Any line</option>' +
      lines.map(l => '<option' + (l === t.line ? ' selected' : '') + '>' + esc(l) + '</option>').join('') + '</select></div>' +
      '<div class="field"><label for="tStatus">Status</label><select id="tStatus"><option' + (t.status !== 'Inactive' ? ' selected' : '') + '>Active</option>' +
      '<option' + (t.status === 'Inactive' ? ' selected' : '') + '>Inactive</option></select></div>',
      '<button class="btn ghost" data-act="closeSheet">Cancel</button><button class="btn primary" data-cb="' + cb(() => saveTask(name)) + '">Save</button>');
  }

  async function saveTask(oldName) {
    const body = { name: $('#tName').value.trim(), oldName: oldName || '', line: $('#tLine').value, status: $('#tStatus').value };
    if (!body.name) return toast('Enter a task name', true);
    try {
      const j = await api('taskSave', body);
      S.taskAll = j.tasks || []; S.boot.tasks = S.taskAll; store.set('boot', S.boot);
      closeSheet(); render(); toast('Saved');
    } catch (e) { handleErr(e); }
  }

  /* ---------- what's new (once per release, after a refresh) ---------- */
  function whatsNew() {
    const note = (window.KR_NOTES || [])[0];
    if (!note || store.get('seen') === window.KR_VERSION) return;
    S.onClose = () => store.set('seen', window.KR_VERSION);
    openSheet("What's new · v" + note.v,
      '<p><b>' + esc(note.title) + '</b></p><ul class="notes">' + note.items.map(i => '<li>' + esc(i) + '</li>').join('') + '</ul>',
      '<button class="btn primary block" data-act="closeSheet">Got it</button>');
  }

  /* ---------- new version: a popup with What's new and a Refresh button ---------- */
  /* Checks version.js on start, every minute and when the phone wakes the app. */
  async function checkNewVersion() {
    try {
      const txt = await (await fetch('version.js?t=' + Date.now(), { cache: 'no-store' })).text();
      const box = {}; new Function('self', txt)(box);
      const v = box.KR_VERSION, note = (box.KR_NOTES || [])[0] || {};
      if (!v || v === window.KR_VERSION) return;
      S.updateInfo = { v: v, items: note.items || [], title: note.title || '' };
      if (S.updateShownFor === v) return;
      if ($('#modalRoot .sheet')) return;
      S.updateShownFor = v; S.updatePending = false;
      showUpdate();
    } catch (_) { }
  }

  function showUpdate() {
    const info = S.updateInfo; if (!info) return;
    const items = (info.items || []).map(i => '<li>' + esc(i) + '</li>').join('');
    openSheet('New version available',
      '<p class="muted" style="margin:0 0 10px">The app has been updated. Refresh to use the latest version. Your data and PIN are kept.</p>' +
      '<p><b>What’s new</b></p><div class="notes-box"><ul class="notes">' + items + '</ul></div>',
      '<button class="btn primary block" data-act="updateNow">Refresh now</button>');
  }

  /* Only this button activates the new version; the page then reloads once. */
  function updateNow() {
    if (S.ed && S.ed.dirty) return toast('Save your roster first, then refresh', true);
    if (S.updateInfo) store.set('seen', S.updateInfo.v);
    S.updateInfo = null;
    closeSheet();
    const w = S.reg && S.reg.waiting;
    if (w) w.postMessage({ type: 'SKIP_WAITING' });
    setTimeout(() => location.reload(), 800);
  }

  function registerSW() {
    checkNewVersion();
    setInterval(() => { if (document.visibilityState === 'visible') checkNewVersion(); }, 60 * 1000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkNewVersion(); });
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('sw.js').then(reg => {
      S.reg = reg;
      reg.addEventListener('updatefound', () => {
        const w = reg.installing; if (!w) return;
        w.addEventListener('statechange', () => { if (w.state === 'installed') checkNewVersion(); });
      });
      setInterval(() => { if (document.visibilityState === 'visible') reg.update().catch(() => { }); }, 5 * 60 * 1000);
    }).catch(() => { });
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (reloaded) return; reloaded = true; location.reload(); });
  }

  /* ---------- actions (one map, used by the delegated click handler) ---------- */
  const ACT = {
    closeSheet: () => closeSheet(),
    tab: el => {
      const was = S.tab, next = el.dataset.t, top = S.layers[S.layers.length - 1];
      if (next === 'home' && was !== 'home' && top === 'tab') layersUp(1);
      else if (was === 'home' && next !== 'home' && top !== 'tab') layerPush('tab');
      S.tab = next; S.view = 'app'; render();
      if (S.tab === 'home') loadDays();
      if (S.tab === 'people') { loadFull(dayRosters().map(r => r.id)); loadTeam().then(() => { if (S.tab === 'people') render(); }, () => { }); }
    },
    toggleTheme: () => toggleTheme(),
    who: el => chooseWho(el.dataset.n),
    pinBack: () => { S.who = []; S.loginMsg = ''; S.pin = ''; renderLogin(); },
    weekShift: el => selectDate(addDays(S.date, +el.dataset.n)),
    pickDay: el => selectDate(el.dataset.d),
    newRoster: () => startSheet(),
    startSheet: () => startSheet(),
    startBlank: () => startBlank(),
    startTpl: el => startTpl(el.dataset.n, el.dataset.back),
    openRoster: el => openRoster(el.dataset.id),
    backHome: () => backHome(),
    saveOnly: () => saveDraft(false),
    savePdf: () => savePdf(),
    saveTpl: () => saveTpl(),
    asOpen: el => asOpen(el.dataset.n),
    asLine: el => asLine(el.dataset.v),
    asShift: el => asShift(+el.dataset.i),
    asTask: el => asTask(el.dataset.n),
    asMode: el => asMode(el.dataset.v),
    asTasksToggle: () => asTasksToggle(),
    shiftToggle: () => { if (AS) { AS.shiftOpen = !AS.shiftOpen; asDraw(); } },
    customToggle: () => { if (AS) { AS.timeOpen = !AS.timeOpen; asDraw(); } },
    customApply: () => customApply(),
    ltEdit: el => editTask('line', el.dataset.n),
    gtEdit: el => editTask('gen', el.dataset.n),
    ltAdd: () => addTask('line'),
    gtAdd: () => addTask('gen'),
    teSave: () => teSave(false),
    teOff: () => teSave(true),
    teCancel: () => teCancel(),
    updateNow: () => updateNow(),
    asSave: () => asSave(),
    asRemove: () => asRemove(),
    pickEdDate: () => pickEdDate(),
    calPrev: () => { CAL.m--; if (CAL.m < 0) { CAL.m = 11; CAL.y--; } drawCal(); },
    calNext: () => { CAL.m++; if (CAL.m > 11) { CAL.m = 0; CAL.y++; } drawCal(); },
    calDay: el => { CAL.sel = el.dataset.d; drawCal(); },
    calUse: () => { const f = CAL.onUse, v = CAL.sel; CAL.onUse = null; CAL.onCancel = null; if (f) f(v); },
    calCancel: () => { const f = CAL.onCancel; CAL.onUse = null; CAL.onCancel = null; if (f) f(); else closeSheet(); },
    refreshAll: () => refreshAll(),
    personSheet: el => personSheet(el.dataset.n),
    personAdd: () => personAdd(),
    personNewTask: () => personNewTask(),
    unassign: el => unassign(el.dataset.r, +el.dataset.i, el.dataset.n),
    tplOpen: el => tplOpen(el.dataset.n),
    tplEdit: el => startTplEdit(el.dataset.n),
    saveTplEdit: () => saveTplEdit(),
    pickSlot: el => pickSlot(el.dataset.v),
    team: () => openTeam(),
    backMore: () => { S.tab = 'more'; render(); },
    personEdit: el => personEdit(el.dataset.n || ''),
    taskEdit: el => taskEdit(el.dataset.n || ''),
    signOut: () => logout('Signed out')
  };

  /* Shows a spinner on the pressed button while its action runs, so the user sees the tap registered. */
  function busyWhile(el, p) {
    if (!el || !p || typeof p.then !== 'function') return;
    el.classList.add('busy'); el.disabled = true;
    const done = () => { el.classList.remove('busy'); el.disabled = false; };
    p.then(done, done);
  }

  document.addEventListener('click', e => {
    const c = e.target.closest('[data-cb]');
    if (c) { const fn = CBS[c.dataset.cb]; if (fn) busyWhile(c, fn(e)); return; }
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    const fn = ACT[el.dataset.act];
    if (fn) { e.preventDefault(); busyWhile(el, fn(el, e)); }
  });

  /* Hardware back: pops the top history step (sheet, editor or tab). */
  window.addEventListener('popstate', e => {
    if (S.ignorePop > 0) { S.ignorePop--; return; }
    const target = (e.state && e.state.kr) || 0;
    while (S.layers.length > target) {
      const top = S.layers[S.layers.length - 1];
      if (top === 'edit' && S.ed && S.ed.dirty) {
        try { history.pushState({ kr: S.layers.length }, ''); } catch (_) { }
        toast('Save first, or use the back arrow to leave without saving', true);
        return;
      }
      S.layers.pop();
      tearDown(top);
    }
  });

  document.addEventListener('input', e => {
    const el = e.target, k = el.dataset && el.dataset.in;
    autoEnd(el);
    if (!k) return;
    if (k === 'filter') return filterRows(el.value, el.closest('#modalRoot') ? '#modalRoot' : '#app');
    if (!S.ed) return;
    if (k === 'title') { S.ed.title = el.value; S.ed.dirty = true; }
    else if (k === 'note') { S.ed.note = el.value; S.ed.dirty = true; }
  });

  document.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || !e.target) return;
    if (e.target.id === 'ltNew') { e.preventDefault(); addTask('line'); }
    if (e.target.id === 'gtNew') { e.preventDefault(); addTask('gen'); }
  });

  document.addEventListener('submit', e => {
    const f = e.target;
    if (!f.dataset || f.dataset.form !== 'pin') return;
    e.preventDefault();
    const btn = f.querySelector('button[type=submit]');
    busyWhile(btn, submitPin(($('#pin') ? $('#pin').value : '').trim()));
  });

  /* ---------- start ---------- */
  /* ---------- freshness: the Sheet is the source of truth ----------
     Last-known data shows at once; a fresh bootstrap and day lists replace it when they arrive.
     Runs on start, when the app comes back (visibility and focus) and from the refresh button on Home. */
  let refreshing = null, lastRefresh = 0;
  function refreshAll() {
    if (!S.pin || !S.user || S.view === 'login') return Promise.resolve();
    if (refreshing) return refreshing;
    if (Date.now() - lastRefresh < 1000) return Promise.resolve();
    lastRefresh = Date.now();
    S.fresh = false;
    refreshing = (async () => {
      const daysP = loadDays();
      try {
        const j = await api('bootstrap');
        applyBoot(j); S.view = 'app'; S.teamLoaded = false; render();
        const ok = await daysP;
        S.fresh = ok ? true : 'failed'; render();
      } catch (e) {
        await daysP;
        if (e.code === 'AUTH' || e.code === 'USER' || e.code === 'SETUP') return logout(e.message);
        S.fresh = 'failed';
        if (S.boot) { if (e.code === 'NET') toast(e.message, true); render(); }
        else { S.view = 'login'; S.loginMsg = e.message; render(); }
      } finally { refreshing = null; }
    })();
    return refreshing;
  }

  function start() {
    try { history.replaceState({ kr: 0 }, ''); } catch (_) { }
    applyTheme(store.get('theme'));
    registerSW();

    document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshAll(); });
    window.addEventListener('focus', () => { refreshAll(); });
    if (S.pin && S.user) {
      const cached = store.get('boot');
      S.view = 'app';
      if (cached) applyBoot(cached);
      render();
      refreshAll().then(() => { if (S.boot && S.view === 'app') whatsNew(); });
    } else {
      S.view = 'login'; render();
    }
  }

  start();
})();

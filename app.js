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
      applyBoot(j); S.view = 'app'; S.tab = 'home';
      render(); loadDays(); whatsNew();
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
      '<div class="clk" id="clk">' + nowTime() + '</div></header>' +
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
    } catch (e) { handleErr(e, !!cached); }
  }

  function selectDate(d) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return;
    S.date = d; loadDays(); render();
  }

  /* ---------- starting and opening rosters ---------- */
  function blankDraft(date) {
    return { id: '', date: date, title: 'Daily roster', plannedBy: S.user, note: '', off: [], shifts: [], open: {}, dirty: true, savedAt: '' };
  }

  function fromRoster(r) {
    return { id: r.id, date: r.date, title: r.title || 'Roster', plannedBy: r.plannedBy || S.user, note: r.note || '', off: r.off || [], shifts: r.shifts || [], open: {}, dirty: false, savedAt: r.savedAt || '' };
  }

  function newRoster() { startSheet(); }

  function newRoster() { startSheet(); }

  /* New roster: pick blank or a template; the calendar then opens for the date. */
  function startSheet() {
    const tpls = (S.boot && S.boot.templates) || [];
    const tplRows = tpls.map(t => '<button class="pick" data-act="startTpl" data-n="' + esc(t.name) + '"><span class="pn">' + esc(t.name) + '<small>' + t.shifts + ' shifts</small></span></button>').join('');
    openSheet('New roster',
      '<p class="muted" style="margin:0 0 10px">Pick a starting point. You will then choose the roster date.</p>' +
      '<button class="pick" data-act="startBlank"><span class="pn">Blank roster<small>Start with no shifts</small></span></button>' +
      (tplRows ? '<p class="muted" style="margin:14px 0 6px">Or start from a template</p>' + tplRows : '<p class="muted">Save a roster as a template to reuse it on other days.</p>'));
  }

  /* Opens the calendar; the date picked in it is passed to go(). Cancelling keeps the sheet open. */
  let dateInput = null, dateGo = null;
  function askDate(go) {
    if (!dateInput) {
      dateInput = document.createElement('input');
      dateInput.type = 'date'; dateInput.className = 'dpick'; dateInput.tabIndex = -1; dateInput.setAttribute('aria-hidden', 'true');
      document.body.appendChild(dateInput);
      dateInput.addEventListener('change', () => {
        const v = dateInput.value, f = dateGo; dateGo = null;
        if (f && /^\d{4}-\d{2}-\d{2}$/.test(v)) f(v);
      });
    }
    dateGo = go; dateInput.value = '';
    try { if (dateInput.showPicker) dateInput.showPicker(); else dateInput.click(); }
    catch (_) { dateInput.click(); }
  }

  function startBlank() {
    askDate(date => { closeSheetDom(); S.date = date; S.ed = blankDraft(date); enterEdit(); render(); });
  }

  function startTpl(name) { askDate(date => startTplAt(name, date)); }

  async function startTplAt(name, date) {
    closeSheetDom(); S.date = date;
    try {
      const j = await api('templateGet', { name: name });
      const d = blankDraft(date);
      d.title = name;
      d.shifts = j.shifts || [];
      S.ed = d; enterEdit(); render();
    } catch (e) { handleErr(e); }
  }

  /* Templates can be edited: the same editor, saved back under the template name. */
  async function startTplEdit(name) {
    closeSheetDom();
    try {
      const j = await api('templateGet', { name: name });
      const d = blankDraft(TODAY());
      d.title = name; d.tpl = name; d.shifts = j.shifts || []; d.dirty = false;
      S.ed = d; enterEdit(); render();
    } catch (e) { handleErr(e); }
  }

  async function saveTplEdit() {
    const d = S.ed; if (!d || !d.tpl) return;
    const name = String(d.title || '').trim();
    if (!name) return toast('Give the template a name', true);
    if (!d.shifts.length) return toast('Add at least one time slot', true);
    try {
      await api('templateSave', { name: name, shifts: d.shifts.map(s => ({ line: s.line, start: s.start, end: s.end || '', tasks: s.tasks, staff: s.staff })) });
      if (d.tpl.toLowerCase() !== name.toLowerCase()) await api('templateDelete', { name: d.tpl });
      const list = (S.boot.templates || []).filter(t => t.name !== d.tpl && t.name.toLowerCase() !== name.toLowerCase());
      list.push({ name: name, savedBy: S.user, savedAt: '', shifts: d.shifts.length });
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
  /* ---------- editor: shift-first ---------- */
  const mins = t => { const m = /^(\d{2}):(\d{2})$/.exec(t || ''); return m ? (+m[1]) * 60 + (+m[2]) : 0; };

  function uniquePeople(d) {
    const seen = {};
    (d.shifts || []).forEach(s => s.staff.forEach(x => { seen[x.name] = true; }));
    return Object.keys(seen).length;
  }

  /* person -> other shift indexes that overlap in time (same person in two shifts at once) */
  function conflictsFor(i) {
    const out = {}, sh = S.ed.shifts[i];
    S.ed.shifts.forEach((o, k) => {
      if (k === i) return;
      const a0 = mins(sh.start), a1 = sh.end ? mins(sh.end) : a0 + 1;
      const b0 = mins(o.start), b1 = o.end ? mins(o.end) : b0 + 1;
      if (!(a0 < b1 && b0 < a1)) return;
      sh.staff.forEach(x => { if (o.staff.some(y => y.name === x.name)) (out[x.name] = out[x.name] || []).push(k); });
    });
    return out;
  }

  function otherShiftsOf(name, skipI) {
    return S.ed.shifts.map((s, k) => (k !== skipI && s.staff.some(x => x.name === name)) ? s.line : null).filter(Boolean);
  }

  function renderEditor() {
    const d = S.ed, people = uniquePeople(d), isTpl = !!d.tpl;
    document.body.classList.remove('shell');
    const offHtml = d.off.length
      ? '<div class="chips">' + d.off.map((o, k) => '<span class="chip warn">' + esc(o.name) + (o.reason ? ' · ' + esc(o.reason) : '') + ' <button class="icon-btn" data-act="removeOff" data-k="' + k + '" aria-label="Remove">' + svg('close') + '</button></span>').join('') + '</div>'
      : '<p class="muted">Nobody marked.</p>';
    const emptyShifts = '<div class="empty"><h3>No time slots yet</h3><p class="muted">Tap Add shift, pick the line and time, then add people.</p></div>';
    const groups = lineGroups();
    const head = '<header class="topbar"><button class="icon-btn" data-act="backHome" aria-label="Back">' + svg('back') + '</button>' +
      '<div class="ttl"><input class="ed-title" data-in="title" value="' + esc(d.title) + '" aria-label="' + (isTpl ? 'Template name' : 'Roster name') + '"></div>' +
      '<div class="tb-r">' + (d.dirty ? 'Not saved' : 'Saved') + '</div></header>';
    const dateBlock = isTpl ? '<p class="muted sumline">Template · a starting point for any day</p>'
      : '<label class="datechip">' + svg('cal') + '<span>' + esc(longDate(d.date)) + '</span>' +
        '<input class="dinput" type="date" value="' + d.date + '" data-in="edDate" aria-label="Roster date"></label>';
    const rest = isTpl ? '' :
      '<div class="sec-h" style="margin-top:12px"><h2>Not on duty</h2><button class="btn sm ghost" data-act="addOff">+ Mark</button></div>' + offHtml +
      '<div class="note"><div class="h">Note for staff (bottom of the PDF)</div>' +
      '<textarea data-in="note" rows="3" maxlength="600" aria-label="Note for staff">' + esc(d.note) + '</textarea></div>' +
      '<div style="text-align:center"><button class="link" data-act="saveTpl">Save as template</button></div>';
    const dock = isTpl
      ? '<button class="btn ghost" data-act="backHome">Cancel</button><button class="btn primary" data-act="saveTplEdit">' + svg('check') + ' Save template</button>'
      : '<button class="btn ghost" data-act="saveOnly">Save</button><button class="btn primary" data-act="savePdf">' + svg('share') + ' Save &amp; PDF</button>';
    $('#app').innerHTML = '<div class="wrap">' + head + dateBlock +
      '<p class="muted sumline">' + d.shifts.length + ' time slots · ' + people + ' people</p>' +
      '<div class="sec-h"><h2>Shifts</h2><button class="btn sm primary" data-act="addShift">' + svg('plus') + ' Add shift</button></div>' +
      (groups.length ? groups.map(lineGroup).join('') : emptyShifts) + rest + '</div>' +
      '<div class="dock">' + dock + '</div>';
  }

  /* Time slots grouped by production line, in the order each line first appears. */
  function lineGroups() {
    const order = [], map = {};
    S.ed.shifts.forEach((s, i) => { if (!map[s.line]) { map[s.line] = []; order.push(s.line); } map[s.line].push(i); });
    return order.map(line => ({ line: line, idx: map[line] }));
  }

  function lineGroup(g) {
    const d = S.ed, open = !!d.open[g.line], names = {};
    g.idx.forEach(i => d.shifts[i].staff.forEach(x => { names[x.name] = true; }));
    const n = Object.keys(names).length;
    const lt = d.shifts[g.idx[0]].tasks || [];
    return '<section class="line' + (open ? '' : ' collapsed') + '">' +
      '<button class="line-h" data-act="toggleLine" data-k="' + esc(g.line) + '" aria-expanded="' + open + '">' +
      '<div><h3>' + esc(g.line) + '</h3><span class="meta">' + g.idx.length + (g.idx.length > 1 ? ' time slots' : ' time slot') + ' · ' + n + (n === 1 ? ' person' : ' people') + '</span></div>' +
      '<span class="caret">' + svg('down') + '</span></button>' +
      '<div class="line-body">' +
      '<div class="lt"><span class="lt-l">Shift tasks</span>' + (lt.length ? lt.map(t => '<span class="chip">' + esc(t) + '</span>').join('') : '<span class="lt-none">None set</span>') +
      '<button class="btn sm ghost" data-act="lineTasks" data-k="' + esc(g.line) + '">Edit</button></div>' +
      g.idx.map(slotHtml).join('') + '</div></section>';
  }

  /* Shift tasks belong to the production line: one list, applied to every time slot of that line. */
  function lineTasks(line) {
    const idx = S.ed.shifts.findIndex(s => s.line === line); if (idx < 0) return;
    taskSheet({ kind: 'shift', i: idx });
    S.onClose = () => {
      const src = (S.ed.shifts[idx] || {}).tasks || [];
      S.ed.shifts.forEach(s => { if (s.line === line) s.tasks = src.slice(); });
      S.ed.dirty = true;
    };
  }

  function slotHtml(i) {
    const sh = S.ed.shifts[i], warn = conflictsFor(i);
    const rows = sh.staff.map((x, j) => {
      const w = warn[x.name] || [];
      return '<div class="prow' + (w.length ? ' warn' : '') + '">' +
        '<div class="pinfo"><b>' + esc(x.name) + '</b>' +
        '<small>' + (x.tasks.length ? esc(x.tasks.join(' · ')) : 'No tasks yet') + '</small>' +
        (w.length ? '<small class="cf">Also on ' + esc(w.map(k => S.ed.shifts[k].line).join(', ')) + ' at this time</small>' : '') + '</div>' +
        '<div class="pacts"><button class="btn sm line" data-act="personTasks" data-i="' + i + '" data-j="' + j + '">Tasks</button>' +
        '<button class="icon-btn rm" data-act="removePerson" data-i="' + i + '" data-j="' + j + '" aria-label="Remove ' + esc(x.name) + ' from this slot">' + svg('close') + '</button></div></div>';
    }).join('');
    return '<div class="slot">' +
      '<div class="slot-h"><b>' + esc(range(sh)) + '</b></div>' +
      (rows || '<p class="muted slot-empty">No one assigned yet.</p>') +
      '<div class="add-row"><button class="btn sm primary" data-act="addPerson" data-i="' + i + '">+ Add person</button>' +
      '<button class="btn sm ghost" data-act="editShift" data-i="' + i + '">Edit time</button>' +
      '<button class="btn sm danger" data-act="delShift" data-i="' + i + '">Delete</button></div></div>';
  }

  function chipList(list) { return list.length ? '<div class="chips">' + list.map(t => '<span class="chip">' + esc(t) + '</span>').join('') + '</div>' : ''; }

  function toggleLine(line) { S.ed.open[line] = !S.ed.open[line]; renderEditor(); }

  function addShift() { shiftSheet(-1); }
  function editShift(i) { shiftSheet(i); }

  /* One row per shift. A new shift is added from the same popup, so several can be made at once. */
  /* One time slot. The line is chosen once at the top of the popup, so all slots are for that line. */
  function shRowHtml(sh, editing) {
    return '<div class="sh-row"><div class="grid ' + (editing ? 'g2' : 'g3') + '">' +
      '<div class="field"><label>Start</label><input class="ss" type="time" value="' + esc(sh.start) + '"></div>' +
      '<div class="field"><label>End</label><input class="se" type="time" value="' + esc(sh.end || '') + '"' + (sh.manual ? ' data-manual="1"' : '') + '></div>' +
      (editing ? '' : '<button type="button" class="icon-btn rm" data-act="shRowDel" aria-label="Remove time slot">' + svg('close') + '</button>') +
      '</div></div>';
  }

  function shiftSheet(i) {
    const lines = S.boot.lines || [];
    if (!lines.length) return toast('No production lines yet. Add them in the Lines_Duties sheet.', true);
    const editing = i >= 0;
    const cur = editing ? S.ed.shifts[i] : null;
    const first = editing ? { start: cur.start, end: cur.end || '', manual: true } : { start: '06:00', end: plus8('06:00') };
    const chosen = editing ? cur.line : lines[0];
    const opts = lines.map(l => '<option' + (l === chosen ? ' selected' : '') + '>' + esc(l) + '</option>').join('');
    const body = '<div class="field"><label for="shLine">Production line</label><select id="shLine">' + opts + '</select></div>' +
      '<div id="shRows" class="sh-block">' + shRowHtml(first, editing) + '</div>' +
      (editing ? '' : '<button type="button" class="btn ghost block" data-act="shRowAdd">+ Add another time slot</button>');
    openSheet(editing ? 'Edit shift' : 'Add shifts', body,
      '<button class="btn ghost" data-act="closeSheet">Cancel</button>' +
      '<button class="btn primary" data-cb="' + cb(() => applyShifts(i)) + '">' + (editing ? 'Save shift' : 'Add shifts') + '</button>');
  }

  function shRowAdd() {
    const rows = document.querySelectorAll('#shRows .sh-row');
    const last = rows[rows.length - 1];
    const start = last ? last.querySelector('.se').value : '';
    const tmp = document.createElement('div');
    tmp.innerHTML = shRowHtml({ start: start, end: plus8(start) }, false);
    document.getElementById('shRows').appendChild(tmp.firstChild);
  }

  function applyShifts(i) {
    const line = document.getElementById('shLine').value;
    if (!line) return toast('Choose a production line', true);
    const rows = Array.prototype.slice.call(document.querySelectorAll('#modalRoot .sh-row'));
    if (!rows.length) return toast('Add at least one time slot', true);
    const items = [];
    for (const r of rows) {
      const start = r.querySelector('.ss').value, end = r.querySelector('.se').value;
      if (!start) return toast('Enter a start time for every slot', true);
      if (end && end === start) return toast('End time cannot be the same as the start time', true);
      items.push({ line: line, start: start, end: end });
    }
    if (i >= 0) Object.assign(S.ed.shifts[i], items[0]);
    else {
      const ref = S.ed.shifts.find(s => s.line === line);
      items.forEach(it => S.ed.shifts.push(Object.assign({ tasks: ref ? ref.tasks.slice() : [], staff: [] }, it)));
      S.ed.open = {}; S.ed.open[line] = true;   // the new line opens; every other line folds away
    }
    S.ed.dirty = true; closeSheet(); renderEditor();
    toast(items.length > 1 ? items.length + ' shifts added' : 'Shift saved');
  }

  function delShift(i) {
    const sh = S.ed.shifts[i];
    confirmBox('Delete this shift?', sh.line + ' · ' + range(sh) + ' will be removed with its people.', 'Delete', () => {
      S.ed.shifts.splice(i, 1); S.ed.dirty = true; closeSheet(); renderEditor();
    }, true);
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

  /* Add people: alphabetical, never reordered when selected. */
  function addPerson(i) {
    S.taskTarget = { kind: 'person-pick', i: i };
    const sh = S.ed.shifts[i];
    openSheet('Add people · ' + sh.line + ' ' + range(sh), addPeopleBody(i),'<button class="btn primary block" data-act="closeSheet">Done</button>');
  }

  function addPeopleBody(i) {
    const sh = S.ed.shifts[i];
    const offNames = S.ed.off.map(o => o.name);
    const rows = sortAZ(S.boot.staff || []).map(n => {
      const on = sh.staff.some(x => x.name === n);
      const off = offNames.indexOf(n) >= 0;
      const others = otherShiftsOf(n, i);
      if (off) return '<div class="pick" data-tn="' + esc(n.toLowerCase()) + '" style="opacity:.55"><span class="pn">' + esc(n) + '<small>Not on duty</small></span></div>';
      return '<button class="pick" data-act="togglePerson" data-i="' + i + '" data-n="' + esc(n) + '" data-tn="' + esc(n.toLowerCase()) + '">' +
        '<span class="pn">' + esc(n) + (others.length ? '<small>Also on ' + esc(others.join(', ')) + '</small>' : '<small>Free</small>') + '</span>' +
        '<span class="chip ' + (on ? 'ok' : '') + '">' + (on ? svg('check') + ' Added' : 'Add') + '</span></button>';
    }).join('');
    return '<input id="fltr" class="search" type="search" placeholder="Search names" data-in="filter" aria-label="Search names">' +
      '<div style="margin-top:8px">' + (rows || '<p class="muted">No active team members. Add them under More → Team.</p>') + '</div>';
  }

  function togglePerson(i, n) {
    const sh = S.ed.shifts[i];
    const idx = sh.staff.findIndex(x => x.name === n);
    if (idx >= 0) sh.staff.splice(idx, 1); else sh.staff.push({ name: n, tasks: [] });
    S.ed.dirty = true;
    refreshSheet(addPeopleBody(i));
  }

  function removePerson(i, j) {
    const x = S.ed.shifts[i].staff[j];
    S.ed.shifts[i].staff.splice(j, 1); S.ed.dirty = true; renderEditor();
    toast(x.name + ' removed from this shift');
  }

  function offBody() {
    const onShift = {};
    S.ed.shifts.forEach(s => s.staff.forEach(x => { onShift[x.name] = true; }));
    const off = S.ed.off.map(o => o.name);
    const rows = sortAZ(S.boot.staff || []).map(n => {
      if (off.indexOf(n) >= 0) return '';
      if (onShift[n]) return '<div class="pick" data-tn="' + esc(n.toLowerCase()) + '" style="opacity:.55"><span class="pn">' + esc(n) + '<small>On a shift today</small></span></div>';
      return '<button class="pick" data-act="pickOff" data-n="' + esc(n) + '" data-tn="' + esc(n.toLowerCase()) + '"><span class="pn">' + esc(n) + '<small>Free</small></span><span class="chip">Mark</span></button>';
    }).join('');
    return '<div class="field"><label for="offReason">Reason (optional)</label><input id="offReason" placeholder="e.g. leave, sick"></div>' +
      '<input id="fltr" class="search" type="search" placeholder="Search names" data-in="filter" aria-label="Search names">' +
      '<div style="margin-top:8px">' + (rows || '<p class="muted">Everyone is already marked or on a shift.</p>') + '</div>';
  }

  function addOff() {
    openSheet('Not on duty', offBody(), '<button class="btn primary block" data-act="closeSheet">Done</button>');
  }

  function pickOff(n) {
    const reason = ($('#offReason') ? $('#offReason').value : '').trim();
    S.ed.off.push({ name: n, reason: reason });
    S.ed.dirty = true;
    refreshSheet(offBody());
  }

  function removeOff(k) { S.ed.off.splice(k, 1); S.ed.dirty = true; renderEditor(); }

  /* ---------- tasks on shifts and people (multi-select) ---------- */
  function activeTasks() { return ((S.boot && S.boot.tasks) || []).filter(t => t.status !== 'Inactive'); }

  function taskList(t) {
    const sh = S.ed.shifts[t.i];
    return t.kind === 'shift' ? sh.tasks : sh.staff[t.j].tasks;
  }

  function taskBody() {
    const sel = taskList(S.taskTarget);
    const tasks = activeTasks();
    const lineOf = {};
    tasks.forEach(x => { lineOf[x.name] = x.line; });
    const rows = sortAZ(tasks.map(x => x.name)).map(n => {
      const on = sel.indexOf(n) >= 0;
      return '<button class="pick" data-act="pickTask" data-n="' + esc(n) + '" data-tn="' + esc(n.toLowerCase()) + '">' +
        '<span class="pn">' + esc(n) + (lineOf[n] ? '<small>' + esc(lineOf[n]) + '</small>' : '') + '</span>' +
        '<span class="chip ' + (on ? 'ok' : '') + '">' + (on ? svg('check') + ' Added' : 'Add') + '</span></button>';
    }).join('');
    return (sel.length ? chipList(sel) : '<p class="muted">Nothing selected yet. Tap tasks below to add them.</p>') +
      '<input id="fltr" class="search" type="search" placeholder="Search tasks" data-in="filter" aria-label="Search tasks" style="margin-top:12px">' +
      '<div style="margin-top:8px">' + (rows || '<p class="muted">No tasks yet. Create one below.</p>') + '</div>' +
      '<div class="sgroup" style="margin-top:18px"><b>Create a new task</b></div>' +
      '<div class="field"><label for="nTask">Task name</label><input id="nTask" placeholder="e.g. Clean filling head"></div>' +
      '<div class="field"><label for="nTaskLine">Line (optional)</label><select id="nTaskLine"><option value="">Any line</option>' +
      (S.boot.lines || []).map(l => '<option>' + esc(l) + '</option>').join('') + '</select></div>' +
      '<button class="btn block" data-act="createTask">Create &amp; add</button>';
  }

  function taskSheet(t) {
    S.taskTarget = t;
    const sh = S.ed.shifts[t.i];
    const title = t.kind === 'shift' ? 'Shift tasks · ' + sh.line : 'Tasks · ' + sh.staff[t.j].name;
    openSheet(title, taskBody(), '<button class="btn primary block" data-act="closeSheet">Done</button>');
  }
  function shiftTasks(i) { taskSheet({ kind: 'shift', i: i }); }
  function personTasks(i, j) { taskSheet({ kind: 'person', i: i, j: j }); }

  function pickTask(n) {
    const sel = taskList(S.taskTarget), idx = sel.indexOf(n);
    if (idx >= 0) sel.splice(idx, 1); else sel.push(n);
    S.ed.dirty = true;
    refreshSheet(taskBody());
  }

  async function createTask() {
    const name = ($('#nTask').value || '').trim();
    const line = $('#nTaskLine').value;
    if (!name) return toast('Type a task name first', true);
    try {
      const j = await api('taskSave', { name: name, line: line });
      S.boot.tasks = j.tasks || S.boot.tasks;
      store.set('boot', S.boot);
      const sel = taskList(S.taskTarget);
      if (sel.indexOf(name) < 0) sel.push(name);
      S.ed.dirty = true;
      refreshSheet(taskBody());
      toast('Task created and added');
    } catch (e) { handleErr(e); }
  }

  /* ---------- save, PDF, templates, leaving ---------- */
  function payload(d) {
    d = d || S.ed;
    return {
      id: d.id, date: d.date, title: d.title, note: d.note, off: d.off,
      shifts: d.shifts.map(s => ({ line: s.line, start: s.start, end: s.end || '', tasks: s.tasks, staff: s.staff }))
    };
  }

  function checkDraft(d) {
    d = d || S.ed;
    if (!String(d.title || '').trim()) return 'Give the roster a title.';
    if (!d.shifts.length) return 'Add at least one shift.';
    if (!uniquePeople(d)) return 'Add at least one person to a shift.';
    return '';
  }

  function snapshot(d) {
    return { id: d.id, date: d.date, title: d.title, plannedBy: d.plannedBy, note: d.note, off: d.off, shifts: d.shifts, savedAt: d.savedAt };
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
      note: d.note, off: d.off, shifts: d.shifts.filter(s => s.staff.length)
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
      list.push({ name: name, savedBy: S.user, savedAt: '', shifts: S.ed.shifts.length });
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
      '<button class="btn primary" data-act="startTpl" data-n="' + esc(name) + '">Use for this day</button>');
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

  /* ---------- what's new: opens by itself once per release ---------- */
  function whatsNew() {
    const note = (window.KR_NOTES || [])[0];
    if (!note || store.get('seen') === window.KR_VERSION) return;
    S.onClose = () => store.set('seen', window.KR_VERSION);
    openSheet("What's new · v" + note.v,
      '<p><b>' + esc(note.title) + '</b></p><ul class="notes">' + note.items.map(i => '<li>' + esc(i) + '</li>').join('') + '</ul>',
      '<button class="btn primary block" data-act="closeSheet">Got it</button>');
  }

  /* Updates install by themselves: the new version takes over and the page reloads (after a save if the editor has changes). */
  function registerSW() {
    if (!('serviceWorker' in navigator)) return;
    const activate = w => { if (w) w.postMessage({ type: 'SKIP_WAITING' }); };
    navigator.serviceWorker.register('sw.js').then(reg => {
      if (reg.waiting && navigator.serviceWorker.controller) activate(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const w = reg.installing; if (!w) return;
        w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) activate(w); });
      });
    }).catch(() => { });
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloaded) return; reloaded = true;
      if (S.ed && S.ed.dirty) { S.reloadPending = true; return toast('A new version is ready. It loads after you save.'); }
      location.reload();
    });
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
    shRowAdd: () => shRowAdd(),
    toggleTheme: () => toggleTheme(),
    shRowDel: el => el.closest('.sh-row').remove(),
    who: el => chooseWho(el.dataset.n),
    pinBack: () => { S.who = []; S.loginMsg = ''; S.pin = ''; renderLogin(); },
    weekShift: el => selectDate(addDays(S.date, +el.dataset.n)),
    pickDay: el => selectDate(el.dataset.d),
    newRoster: () => newRoster(),
    startSheet: () => startSheet(),
    startBlank: () => startBlank(),
    startTpl: el => startTpl(el.dataset.n),
    openRoster: el => openRoster(el.dataset.id),
    backHome: () => backHome(),
    saveOnly: () => saveDraft(false),
    savePdf: () => savePdf(),
    saveTpl: () => saveTpl(),
    addShift: () => addShift(),
    editShift: el => editShift(+el.dataset.i),
    delShift: el => delShift(+el.dataset.i),
    toggleLine: el => toggleLine(el.dataset.k),
    lineTasks: el => lineTasks(el.dataset.k),
    addPerson: el => addPerson(+el.dataset.i),
    togglePerson: el => togglePerson(+el.dataset.i, el.dataset.n),
    shiftTasks: el => shiftTasks(+el.dataset.i),
    personTasks: el => personTasks(+el.dataset.i, +el.dataset.j),
    removePerson: el => removePerson(+el.dataset.i, +el.dataset.j),
    addOff: () => addOff(),
    pickOff: el => pickOff(el.dataset.n),
    removeOff: el => removeOff(+el.dataset.k),
    pickTask: el => pickTask(el.dataset.n),
    createTask: () => createTask(),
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
    if (k === 'pickDate') return selectDate(el.value);
    if (k === 'sDate') { const s = el.closest('.datechip'); if (s && /^\d{4}-\d{2}-\d{2}$/.test(el.value)) s.querySelector('span').textContent = longDate(el.value); return; }
    if (!S.ed) return;
    if (k === 'title') { S.ed.title = el.value; S.ed.dirty = true; }
    else if (k === 'note') { S.ed.note = el.value; S.ed.dirty = true; }
    else if (k === 'edDate' && /^\d{4}-\d{2}-\d{2}$/.test(el.value)) { S.ed.date = el.value; S.ed.dirty = true; renderEditor(); }
  });

  document.addEventListener('submit', e => {
    const f = e.target;
    if (!f.dataset || f.dataset.form !== 'pin') return;
    e.preventDefault();
    const btn = f.querySelector('button[type=submit]');
    busyWhile(btn, submitPin(($('#pin') ? $('#pin').value : '').trim()));
  });

  /* ---------- start ---------- */
  async function refresh() {
    try {
      const j = await api('bootstrap');
      applyBoot(j); S.view = 'app'; render(); whatsNew();
    } catch (e) {
      if (e.code === 'AUTH' || e.code === 'USER' || e.code === 'SETUP') return logout(e.message);
      if (S.boot) { if (e.code === 'NET') toast(e.message, true); render(); whatsNew(); }
      else { S.view = 'login'; S.loginMsg = e.message; render(); }
    }
  }

  function start() {
    try { history.replaceState({ kr: 0 }, ''); } catch (_) { }
    applyTheme(store.get('theme'));
    registerSW();
    setInterval(() => { const c = $('#clk'); if (c) c.textContent = nowTime(); }, 15000);
    if (S.pin && S.user) {
      const cached = store.get('boot');
      S.view = 'app';
      if (cached) applyBoot(cached);
      render();
      loadDays();   // last roster lists show at once; fresh ones follow
      refresh();
    } else {
      S.view = 'login'; render();
    }
  }

  start();
})();

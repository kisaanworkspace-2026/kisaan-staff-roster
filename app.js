/* KISAAN SHIFT ROSTER v2 - mobile-first UI.
 * State is plain data; HTML is built from templates; events are delegated (data-act / data-on / data-field). */
(function () {
  'use strict';

  const VER = self.KR_VERSION || '0';
  const S = {
    role: null, pin: '', settings: {}, lines: [], extraLines: [], staff: [], duties: [],
    date: '', slots: [], off: [], dirty: false, draftActive: false, loading: false,
    q: '', collapsed: {}, pick: null, req: 0, busy: false, pdf: null, update: null, confirmFn: null, force: false
  };

  // ---------------------------------------------------------------- helpers
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = n => String(n).padStart(2, '0');
  const uid = () => 's' + Math.random().toString(36).slice(2, 10);
  const mk = (st) => ({ get(k) { try { return st.getItem(k); } catch (_) { return null; } }, set(k, v) { try { st.setItem(k, v); } catch (_) { } }, del(k) { try { st.removeItem(k); } catch (_) { } } });
  const ls = mk(window.localStorage), ses = mk(window.sessionStorage);
  const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const parseYmd = s => { const p = s.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); };
  const addDays = (s, n) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
  const longDate = s => parseYmd(s).toLocaleDateString('en-GB', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });
  const niceDate = s => parseYmd(s).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  const dow = s => parseYmd(s).toLocaleDateString('en-GB', { weekday: 'long' });
  function relDay(s) {
    const t = ymd(new Date()); if (s === t) return 'Today'; if (s === addDays(t, 1)) return 'Tomorrow'; if (s === addDays(t, -1)) return 'Yesterday'; return dow(s);
  }
  const toMin = t => { const m = /^(\d{1,2}):(\d{2})$/.exec(t || ''); return m ? (+m[1]) * 60 + (+m[2]) : null; };
  function fmt12(t) { const m = toMin(t); if (m == null) return t || ''; let h = Math.floor(m / 60); const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12; return h + ':' + pad(m % 60) + ' ' + ap; }
  const rangeTxt = s => fmt12(s.start) + (s.end ? ' – ' + fmt12(s.end) : '');
  const byTime = (a, b) => (toMin(a.start) == null ? 9999 : toMin(a.start)) - (toMin(b.start) == null ? 9999 : toMin(b.start));
  const withId = s => ({ id: uid(), line: s.line, start: s.start || '', end: s.end || '', duty: s.duty || '', staff: (s.staff || []).slice() });
  const slotById = id => S.slots.find(s => s.id === id);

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
    const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 70000);
    try {
      const r = await fetch(url, { method: 'POST', body: JSON.stringify(Object.assign({ action: action, pin: S.pin }, data || {})), signal: ctl.signal });
      const j = await r.json();
      if (!j.ok) { const e = new Error(j.error || 'Request failed'); e.code = j.code; throw e; }
      return j;
    } catch (e) {
      if (e.code) throw e;
      const err = new Error(e.name === 'AbortError' ? 'The server took too long. Try again.' : 'No connection. Check your internet and try again.');
      err.code = 'NET'; throw err;
    } finally { clearTimeout(timer); }
  }

  // ---------------------------------------------------------------- conflicts
  function interval(s) { const a = toMin(s.start); if (a == null) return null; let b = toMin(s.end); if (b == null || b <= a) b = a + 1; return [a, b]; }
  function overlap(a, b) { const x = interval(a), y = interval(b); return !!(x && y && x[0] < y[1] && y[0] < x[1]); }
  function analyse() {
    const list = [], perSlot = {}, add = (id, m) => { (perSlot[id] = perSlot[id] || []).push(m); };
    const by = {};
    S.slots.forEach(sl => sl.staff.forEach(n => { (by[n] = by[n] || []).push(sl); }));
    Object.keys(by).forEach(n => {
      const a = by[n];
      for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) {
        if (overlap(a[i], a[j])) {
          list.push(n + ': ' + a[i].line + ' ' + rangeTxt(a[i]) + ' and ' + a[j].line + ' ' + rangeTxt(a[j]));
          add(a[i].id, n + ' also in ' + a[j].line + ' ' + rangeTxt(a[j]));
          add(a[j].id, n + ' also in ' + a[i].line + ' ' + rangeTxt(a[i]));
        }
      }
    });
    const offNames = S.off.map(o => o.name);
    S.slots.forEach(sl => sl.staff.forEach(n => {
      if (offNames.indexOf(n) >= 0) { list.push(n + ' is marked not available but is on ' + sl.line + ' ' + rangeTxt(sl)); add(sl.id, n + ' is marked not available'); }
    }));
    S.slots.forEach(sl => { if (sl.end && toMin(sl.end) != null && toMin(sl.start) != null && toMin(sl.end) <= toMin(sl.start)) { list.push(sl.line + ': end time must be after start (' + fmt12(sl.start) + ')'); add(sl.id, 'End time must be after the start time'); } });
    return { list: list, perSlot: perSlot };
  }
  function busyFor(slot, name) {
    return S.slots.filter(o => o.id !== slot.id && o.staff.indexOf(name) >= 0 && overlap(o, slot));
  }

  // ---------------------------------------------------------------- lines
  function lineOrder() {
    const o = S.lines.slice(); S.extraLines.forEach(l => { if (o.indexOf(l) < 0) o.push(l); });
    S.slots.forEach(s => { if (o.indexOf(s.line) < 0) o.push(s.line); }); return o;
  }

  // ---------------------------------------------------------------- drafts
  let draftTimer;
  const draftKey = d => 'kr_draft_' + d;
  function canon(slots, off) {
    return JSON.stringify({
      s: slots.map(s => [s.line, s.start, s.end, s.duty, s.staff.slice().sort()]).sort((a, b) => JSON.stringify(a) < JSON.stringify(b) ? -1 : 1),
      o: off.map(o => o.name).sort()
    });
  }
  function saveDraft() { if (S.role === 'manager' && S.date && S.dirty) ls.set(draftKey(S.date), JSON.stringify({ ts: Date.now(), slots: S.slots, off: S.off, extra: S.extraLines })); }
  function touch() { S.dirty = true; S.pdf = null; clearTimeout(draftTimer); draftTimer = setTimeout(saveDraft, 400); renderStatus(); }
  function clearDrafts() { try { Object.keys(localStorage).filter(k => k.indexOf('kr_draft_') === 0).forEach(k => localStorage.removeItem(k)); } catch (_) { } }

  // ---------------------------------------------------------------- screens
  function renderLogin(msg) {
    S.role = null;
    $('#app').innerHTML =
      '<div class="login"><form class="login-card" id="loginForm" autocomplete="off">' +
      '<img src="assets/icon-192.png" alt="">' +
      '<h1>Kisaan Shift Roster</h1><p class="muted">Enter your PIN to continue</p>' +
      '<input class="pin" id="pinInput" type="password" inputmode="numeric" autocomplete="current-password" maxlength="12" placeholder="••••" aria-label="PIN">' +
      '<label class="remember"><input type="checkbox" id="rememberBox"' + (ls.get('kr_remember') === '1' ? ' checked' : '') + '> Keep me signed in on this device</label>' +
      '<button class="btn primary block" type="submit">Sign in</button>' +
      (msg ? '<div class="login-err" role="alert">' + esc(msg) + '</div>' : '') +
      '<p class="ver">Version ' + esc(VER) + '</p></form></div>';
    const f = $('#loginForm');
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const pin = $('#pinInput').value.trim(); if (!pin) return;
      const remember = $('#rememberBox').checked;
      S.pin = pin; const btn = f.querySelector('button'); btn.disabled = true; btn.textContent = 'Checking…';
      try {
        await startSession();
        if (remember) { ls.set('kr_pin', pin); ls.set('kr_remember', '1'); ses.del('kr_pin'); } else { ses.set('kr_pin', pin); ls.del('kr_pin'); ls.del('kr_remember'); }
      } catch (err) { S.pin = ''; renderLogin(err.message); }
    });
    setTimeout(() => { const i = $('#pinInput'); if (i) i.focus(); }, 50);
  }

  function skeleton() { return '<div class="skel"></div><div class="skel"></div><div class="skel"></div>'; }

  function renderShell() {
    const mgr = S.role === 'manager';
    $('#app').innerHTML =
      '<div id="updateBar"></div>' +
      '<header class="topbar"><img src="assets/icon-192.png" alt=""><div class="t"><h1>' + esc(S.settings.COMPANY_NAME || 'Kisaan Shift Roster') + '</h1>' +
      '<div class="sub"><span class="pill-role">' + (mgr ? 'Manager' : 'Staff view') + '</span><span>v' + esc(VER) + '</span></div></div>' +
      '<button class="icon-btn" data-act="menu" aria-label="Menu">⋯</button></header>' +
      '<div class="wrap">' +
      '<section class="datebar"><button class="nav" data-act="prevDay" aria-label="Previous day">‹</button>' +
      '<button class="datepick" data-act="openDate" aria-label="Choose date"><span class="dow" id="dRel"></span><span class="dt" id="dTxt"></span>' +
      '<input type="date" id="dateInput" data-field="date" tabindex="-1"></button>' +
      '<button class="nav" data-act="nextDay" aria-label="Next day">›</button></section>' +
      '<div class="status" id="status"></div>' +
      (mgr ? '' : '<input class="search" type="search" placeholder="Find your name…" data-field="search" aria-label="Find your name" value="' + esc(S.q) + '" style="margin-bottom:12px">') +
      '<div id="conflicts"></div><main class="board" id="board"></main></div>' +
      '<footer class="dock"><div class="inner" id="dock"></div></footer>';
    renderUpdateBar(); renderDate(); renderBoard(); renderDock(); renderStatus();
  }

  function renderDate() {
    const i = $('#dateInput'); if (!i) return;
    i.value = S.date; $('#dRel').textContent = relDay(S.date); $('#dTxt').textContent = niceDate(S.date);
  }

  function renderStatus() {
    const el = $('#status'); if (!el) return;
    const ops = new Set(); S.slots.forEach(s => s.staff.forEach(n => ops.add(n)));
    const lines = new Set(S.slots.filter(s => s.staff.length).map(s => s.line));
    let h = '';
    if (S.loading) h = '<span class="chip">Loading…</span>';
    else {
      if (S.role === 'manager') {
        if (S.draftActive) h += '<span class="chip warn">Unsaved draft restored <button data-act="discardDraft">Discard</button></span>';
        else if (S.dirty) h += '<span class="chip warn">Unsaved changes</span>';
        else if (S.slots.length) h += '<span class="chip ok">✓ Saved</span>';
      }
      h += '<span class="chip">' + ops.size + (ops.size === 1 ? ' operator' : ' operators') + '</span><span class="chip">' + lines.size + (lines.size === 1 ? ' line' : ' lines') + '</span>';
    }
    el.innerHTML = h;
    const so = $('#sOps'); if (so) so.textContent = ops.size; const sl = $('#sLines'); if (sl) sl.textContent = lines.size;
    const lo = $('#lOps'); if (lo) lo.textContent = ops.size === 1 ? 'operator' : 'operators'; const ll = $('#lLines'); if (ll) ll.textContent = lines.size === 1 ? 'line' : 'lines';
  }

  function renderDock() {
    const el = $('#dock'); if (!el) return;
    if (S.role === 'manager') {
      el.innerHTML = '<div class="dock-stats"><b id="sOps">0</b> <span id="lOps">operators</span><br><b id="sLines">0</b> <span id="lLines">lines</span></div>' +
        '<button class="btn primary" data-act="publish"' + (S.busy || S.loading ? ' disabled' : '') + '>📄 Save &amp; create PDF</button>';
    } else {
      el.innerHTML = '<button class="btn line" data-act="download"' + (S.loading ? ' disabled' : '') + '>↓ PDF</button>' +
        '<button class="btn primary" data-act="share"' + (S.loading ? ' disabled' : '') + ' style="flex:1">Share on WhatsApp</button>';
    }
    renderStatus();
  }

  // ---------------------------------------------------------------- board
  function renderBoard() {
    const b = $('#board'); if (!b) return;
    if (S.loading) { b.innerHTML = skeleton(); return; }
    const mgr = S.role === 'manager', q = S.q.trim().toLowerCase();
    let h = '';
    if (mgr && !S.slots.length) {
      h += '<div class="empty-hint span2"><h3>No roster for ' + esc(niceDate(S.date)) + ' yet</h3><p>Copy the last saved day and adjust it, or add time slots under each line.</p>' +
        '<div class="row"><button class="btn primary sm" data-act="copyPrev">⎘ Copy previous day</button></div></div>';
    }
    if (mgr) h += offCard();
    let shown = 0;
    lineOrder().forEach(line => {
      let slots = S.slots.filter(s => s.line === line).sort(byTime);
      if (!mgr) { if (q) slots = slots.filter(s => s.staff.some(n => n.toLowerCase().indexOf(q) >= 0)); if (!slots.length) return; }
      shown++; h += lineCard(line, slots, mgr, q);
    });
    if (!mgr && !shown) h += '<div class="empty-hint span2"><h3>' + (q ? 'No match for “' + esc(S.q) + '”' : 'No roster published for this day') + '</h3><p>' + (q ? 'Check the spelling or clear the search.' : 'Try another date with the arrows above.') + '</p></div>';
    b.innerHTML = h; updateMeta();
  }

  function offCard() {
    const pills = S.off.map(o => '<span class="pill off">' + esc(o.name) + '<button class="x" data-act="rmOff" data-name="' + esc(o.name) + '" aria-label="Remove">×</button></span>').join('');
    return '<section class="card off-card span2"><div class="h"><span>Not available (' + S.off.length + ')</span></div>' +
      '<div class="staff-row">' + pills + '<button class="add-staff" data-act="openOff">+ Mark staff off</button></div></section>';
  }

  function lineCard(line, slots, mgr, q) {
    const ops = slots.reduce((n, s) => n + s.staff.length, 0);
    const col = S.collapsed[line] ? ' collapsed' : '';
    let body = '';
    if (mgr) {
      body = slots.map(slotEdit).join('') + '<button class="add-slot" data-act="addSlot" data-line="' + esc(line) + '">+ Add time slot</button>';
    } else {
      body = slots.map(s => {
        const pills = s.staff.map(n => '<span class="pill static' + (q && n.toLowerCase().indexOf(q) >= 0 ? ' hit' : '') + '">' + esc(n) + '</span>').join('');
        return '<div class="vslot"><div class="top"><span class="vtime">' + esc(rangeTxt(s)) + '</span><span class="vduty">' + esc(s.duty) + '</span></div><div class="staff-row">' + pills + '</div></div>';
      }).join('');
    }
    return '<section class="card' + col + '" data-line="' + esc(line) + '"><button class="line-h" data-act="toggleLine" data-line="' + esc(line) + '"><h2>' + esc(line) + '</h2>' +
      '<span class="meta">' + slots.length + ' slot' + (slots.length === 1 ? '' : 's') + ' · ' + ops + ' staff</span><span class="caret">▾</span></button>' +
      '<div class="line-body"' + (mgr ? '' : ' style="padding:0"') + '>' + body + '</div></section>';
  }

  function dutyChips(slot) {
    const list = S.duties.filter(d => !d.line || d.line === slot.line).map(d => d.name).filter((n, i, a) => a.indexOf(n) === i);
    if (!list.length) return '';
    return '<div class="duty-chips">' + list.map(n => '<button type="button" data-act="pickDuty" data-v="' + esc(n) + '"' + (slot.duty === n ? ' class="on"' : '') + '>' + esc(n) + '</button>').join('') + '</div>';
  }

  function slotEdit(s) {
    const pills = s.staff.map(n => '<span class="pill">' + esc(n) + '<button class="x" data-act="rmStaff" data-slot="' + s.id + '" data-name="' + esc(n) + '" aria-label="Remove ' + esc(n) + '">×</button></span>').join('');
    return '<article class="slot" data-slot="' + s.id + '"><div class="slot-top">' +
      '<div class="field"><label>Start</label><input type="time" step="300" data-field="start" value="' + esc(s.start) + '"></div>' +
      '<div class="field"><label>End</label><input type="time" step="300" data-field="end" value="' + esc(s.end) + '"></div>' +
      '<button class="icon-btn" data-act="delSlot" data-slot="' + s.id + '" aria-label="Delete slot">🗑</button></div>' +
      '<div class="field"><label>Duty / task</label><input type="text" data-field="duty" value="' + esc(s.duty) + '" placeholder="e.g. Milk pasteurization" autocomplete="off">' + dutyChips(s) + '</div>' +
      '<div class="staff-row">' + pills + '<button class="add-staff" data-act="openPicker" data-slot="' + s.id + '">+ Staff</button></div>' +
      '<div class="slot-warn"></div></article>';
  }

  function updateMeta() {
    const a = analyse();
    document.querySelectorAll('.slot').forEach(el => {
      const m = a.perSlot[el.dataset.slot]; el.classList.toggle('conflict', !!m);
      const w = el.querySelector('.slot-warn'); if (w) w.textContent = m ? '⚠ ' + m.join(' · ') : '';
    });
    const c = $('#conflicts');
    if (c) c.innerHTML = (S.role === 'manager' && a.list.length) ? '<div class="conflicts"><strong>⚠ ' + a.list.length + ' scheduling notice' + (a.list.length > 1 ? 's' : '') + '</strong><ul>' + a.list.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul></div>' : '';
    renderStatus();
  }

  // ---------------------------------------------------------------- sheets
  function openSheet(html) { $('#modalRoot').innerHTML = '<div class="backdrop" data-act="closeSheet"></div><div class="sheet" role="dialog" aria-modal="true">' + html + '</div>'; document.body.classList.add('noscroll'); }
  function closeSheet() { $('#modalRoot').innerHTML = ''; document.body.classList.remove('noscroll'); if (S.pick) { S.pick = null; renderBoard(); } }
  function confirmSheet(title, body, okLabel, fn, danger) {
    S.confirmFn = fn;
    openSheet('<h3>' + esc(title) + '</h3><p class="muted" style="margin-top:6px">' + esc(body) + '</p><div class="stack"><button class="btn ' + (danger ? 'danger' : 'primary') + ' block" data-act="confirmOk">' + esc(okLabel) + '</button><button class="btn line block" data-act="closeSheet">Cancel</button></div>');
  }

  function menuSheet() {
    const mgr = S.role === 'manager';
    openSheet('<div class="sheet-h"><h3>Menu</h3></div>' +
      (mgr ? '<button class="menu-item" data-act="copyPrev"><span class="ic">⎘</span>Copy previous day</button><button class="menu-item" data-act="addLine"><span class="ic">＋</span>Add production line</button><button class="menu-item" data-act="reload"><span class="ic">↻</span>Reload this day from the Sheet</button>' : '') +
      '<button class="menu-item" data-act="notes"><span class="ic">✦</span>What’s new · release notes</button>' +
      '<button class="menu-item" data-act="checkUpdate"><span class="ic">⬇</span>Check for updates</button>' +
      '<button class="menu-item red" data-act="signOut"><span class="ic">⏻</span>Sign out</button>' +
      '<p class="muted" style="text-align:center;margin-top:10px;font-size:12px">Version ' + esc(VER) + '</p>');
  }

  function notesSheet() {
    const notes = (self.KR_NOTES || []).map(n => '<h4>v' + esc(n.v) + ' — ' + esc(n.title) + ' <span class="date">' + esc(n.date) + '</span></h4><ul>' + n.items.map(i => '<li>' + esc(i) + '</li>').join('') + '</ul>').join('');
    openSheet('<div class="sheet-h"><h3>What’s new</h3><button class="btn primary sm" data-act="closeSheet">Got it</button></div><div class="notes">' + notes + '</div>');
  }

  function pickerSheet() {
    const off = S.pick.mode === 'off';
    openSheet('<div class="sheet-h"><div><h3>' + (off ? 'Mark staff not available' : 'Assign staff') + '</h3><p class="muted" id="pSub"></p></div><button class="btn primary sm" data-act="closeSheet">Done</button></div>' +
      '<input class="search" type="search" placeholder="Search staff" data-field="pq" autocomplete="off"><ul class="plist" id="pList"></ul>');
    renderPicker();
  }
  function renderPicker() {
    const ul = $('#pList'); if (!ul) return;
    const keep = ul.scrollTop, off = S.pick.mode === 'off', slot = off ? null : slotById(S.pick.slotId);
    const q = (S.pick.q || '').toLowerCase();
    const sel = n => off ? S.off.some(o => o.name === n) : slot.staff.indexOf(n) >= 0;
    const rows = S.staff.filter(n => !q || n.toLowerCase().indexOf(q) >= 0).sort((a, b) => (sel(b) - sel(a)) || a.localeCompare(b));
    ul.innerHTML = rows.map(n => {
      let tag = '', dis = false;
      if (!off) {
        const isOff = S.off.some(o => o.name === n), busy = busyFor(slot, n);
        if (isOff) { tag = '<span class="ps off">Not available</span>'; dis = !sel(n); }
        else if (busy.length) tag = '<span class="ps busy">Busy · ' + esc(busy[0].line) + ' ' + esc(fmt12(busy[0].start)) + '</span>';
      }
      return '<li><label class="prow' + (dis ? ' dis' : '') + '"><input type="checkbox" data-on="toggleStaff" data-name="' + esc(n) + '"' + (sel(n) ? ' checked' : '') + (dis ? ' disabled' : '') + '><span class="pn">' + esc(n) + '</span>' + tag + '</label></li>';
    }).join('') || '<li class="muted" style="padding:16px 4px">No staff found</li>';
    ul.scrollTop = keep;
    const count = off ? S.off.length : slot.staff.length;
    $('#pSub').textContent = count + ' selected' + (off ? '' : ' · ' + rangeTxt(slot));
  }

  // ---------------------------------------------------------------- actions
  const acts = {
    closeSheet: closeSheet,
    confirmOk() { const f = S.confirmFn; S.confirmFn = null; closeSheet(); if (f) f(); },
    menu: menuSheet,
    notes: notesSheet,
    prevDay() { gotoDate(addDays(S.date, -1)); },
    nextDay() { gotoDate(addDays(S.date, 1)); },
    openDate() { const i = $('#dateInput'); if (!i) return; try { i.showPicker(); } catch (_) { i.focus(); i.click(); } },
    toggleLine(el) { const l = el.dataset.line; S.collapsed[l] = !S.collapsed[l]; el.closest('.card').classList.toggle('collapsed', !!S.collapsed[l]); },
    addSlot(el) {
      const line = el.dataset.line, list = S.slots.filter(s => s.line === line).sort(byTime), last = list[list.length - 1];
      const ns = { id: uid(), line: line, start: last ? (last.end || last.start) : '05:00', end: '', duty: '', staff: [] };
      S.slots.push(ns); touch(); renderBoard();
      const n = document.querySelector('[data-slot="' + ns.id + '"]'); if (n) n.scrollIntoView({ block: 'center', behavior: 'smooth' });
    },
    delSlot(el) {
      const i = S.slots.findIndex(s => s.id === el.dataset.slot); if (i < 0) return;
      const gone = S.slots.splice(i, 1)[0]; touch(); renderBoard();
      toast('Slot deleted', { action: 'Undo', fn: () => { S.slots.push(gone); touch(); renderBoard(); } });
    },
    pickDuty(el) {
      const slot = slotById(el.closest('[data-slot]').dataset.slot); if (!slot) return;
      slot.duty = slot.duty === el.dataset.v ? '' : el.dataset.v;
      const card = el.closest('.slot'); card.querySelector('[data-field=duty]').value = slot.duty;
      card.querySelectorAll('.duty-chips button').forEach(b => b.classList.toggle('on', b.dataset.v === slot.duty));
      touch();
    },
    openPicker(el) { S.pick = { mode: 'slot', slotId: el.dataset.slot, q: '' }; pickerSheet(); },
    openOff() { S.pick = { mode: 'off', q: '' }; pickerSheet(); },
    rmStaff(el) { const s = slotById(el.dataset.slot); if (!s) return; s.staff = s.staff.filter(n => n !== el.dataset.name); touch(); renderBoard(); },
    rmOff(el) { S.off = S.off.filter(o => o.name !== el.dataset.name); touch(); renderBoard(); },
    addLine() { openSheet('<h3>Add production line</h3><div class="field" style="margin-top:12px"><label>Line name</label><input type="text" id="newLine" maxlength="60" placeholder="e.g. Butter Line" autocomplete="off"></div><div class="stack"><button class="btn primary block" data-act="confirmAddLine">Add line</button></div>'); setTimeout(() => { const i = $('#newLine'); if (i) i.focus(); }, 80); },
    confirmAddLine() {
      const i = $('#newLine'); const name = (i && i.value || '').trim(); if (!name) return;
      if (lineOrder().some(l => l.toLowerCase() === name.toLowerCase())) { toast('That line already exists', { type: 'warn' }); return; }
      closeSheet(); S.extraLines.push(name); S.slots.push({ id: uid(), line: name, start: '05:00', end: '', duty: '', staff: [] }); touch(); renderBoard();
    },
    copyPrev() { closeSheet(); if (S.slots.length) confirmSheet('Replace this day?', 'The current roster on screen will be replaced by the last saved day before ' + niceDate(S.date) + '.', 'Copy previous day', doCopyPrev); else doCopyPrev(); },
    reload() { closeSheet(); confirmSheet('Reload from the Sheet?', 'Unsaved changes for this day will be discarded.', 'Reload', () => { ls.del(draftKey(S.date)); loadDate(S.date, true); }, true); },
    discardDraft() { ls.del(draftKey(S.date)); loadDate(S.date, true); },
    publish: publish,
    download() { withPdf(blob => saveBlob(blob)); },
    share() { withPdf(sharePdf); },
    dlResult() { if (S.pdf) saveBlob(S.pdf.blob); },
    shareResult() { if (S.pdf) sharePdf(S.pdf.blob); },
    applyUpdate() { if (S.update && S.update.worker) { S.update.worker.postMessage({ type: 'SKIP_WAITING' }); toast('Updating…'); } else location.reload(); },
    checkUpdate() { closeSheet(); checkForUpdate(true); },
    signOut() { closeSheet(); ls.del('kr_pin'); ses.del('kr_pin'); clearDrafts(); S.pin = ''; S.slots = []; S.off = []; renderLogin(); }
  };

  const ons = {
    toggleStaff(el) {
      const n = el.dataset.name;
      if (S.pick.mode === 'off') {
        const i = S.off.findIndex(o => o.name === n);
        if (i >= 0) S.off.splice(i, 1); else S.off.push({ name: n, reason: '' });
      } else {
        const s = slotById(S.pick.slotId), i = s.staff.indexOf(n);
        if (i >= 0) s.staff.splice(i, 1); else s.staff.push(n);
      }
      touch(); updateMeta(); renderPicker();
    }
  };

  function onField(t) {
    const f = t.dataset.field;
    if (f === 'date') { if (t.value) gotoDate(t.value); return; }
    if (f === 'search') { S.q = t.value; renderBoard(); return; }
    if (f === 'pq') { S.pick.q = t.value; renderPicker(); return; }
    const card = t.closest('[data-slot]'); const s = card && slotById(card.dataset.slot); if (!s) return;
    s[f] = t.value; if (f === 'duty') card.querySelectorAll('.duty-chips button').forEach(b => b.classList.toggle('on', b.dataset.v === s.duty));
    touch(); updateMeta();
  }

  document.addEventListener('click', e => { const t = e.target.closest('[data-act]'); if (!t) return; const fn = acts[t.dataset.act]; if (fn) { e.preventDefault(); fn(t, e); } });
  document.addEventListener('input', e => { const t = e.target.closest('[data-field]'); if (t) onField(t); });
  document.addEventListener('change', e => {
    const o = e.target.closest('[data-on]'); if (o) { ons[o.dataset.on](o, e); return; }
    const f = e.target.closest('[data-field]'); if (f) onField(f);
  });

  // ---------------------------------------------------------------- data flow
  async function startSession() {
    const b = await api('bootstrap');
    S.role = b.role; S.settings = b.settings || {}; S.lines = b.lines || []; S.staff = b.staff || []; S.duties = b.duties || [];
    const today = ymd(new Date());
    if (!S.date) S.date = S.role === 'manager' ? addDays(today, 1) : today;
    renderShell();
    await loadDate(S.date, true);
    if (ls.get('kr_seen') !== VER) { ls.set('kr_seen', VER); notesSheet(); }
  }

  function gotoDate(d) { if (!d || d === S.date) return; saveDraft(); S.date = d; S.q = ''; renderDate(); loadDate(d); }

  async function loadDate(date, force) {
    const id = ++S.req; S.date = date; S.loading = true; S.pdf = null; renderDate(); renderBoard(); renderDock();
    try {
      const r = await api('roster', { date: date });
      if (id !== S.req) return;
      S.slots = r.slots.map(withId); S.off = r.off || []; S.extraLines = []; S.dirty = false; S.draftActive = false;
      if (S.role === 'manager') {
        const raw = ls.get(draftKey(date));
        if (raw) {
          try {
            const d = JSON.parse(raw);
            if (canon(d.slots, d.off) !== canon(S.slots, S.off)) { S.slots = d.slots; S.off = d.off; S.extraLines = d.extra || []; S.dirty = true; S.draftActive = true; }
            else ls.del(draftKey(date));
          } catch (_) { ls.del(draftKey(date)); }
        }
      }
    } catch (e) {
      if (id !== S.req) return;
      if (e.code === 'AUTH' || e.code === 'LOCKED' || e.code === 'SETUP') { ls.del('kr_pin'); ses.del('kr_pin'); renderLogin(e.code === 'AUTH' ? 'Your PIN is no longer valid. Please sign in again.' : e.message); return; }
      toast(e.message, { type: 'err', ms: 5000 }); S.slots = []; S.off = [];
    }
    S.loading = false; renderBoard(); renderDock();
  }

  async function doCopyPrev() {
    try {
      toast('Copying…');
      const r = await api('previous', { date: S.date });
      if (!r.slots.length) { toast('No earlier roster found', { type: 'warn' }); return; }
      S.slots = r.slots.map(withId); S.extraLines = []; touch(); renderBoard();
      toast('Copied from ' + niceDate(r.foundDate) + '. Review and save.');
    } catch (e) { toast(e.message, { type: 'err' }); }
  }

  // ---------------------------------------------------------------- PDF / publish
  function pdfOpts() { return { date: S.date, slots: S.slots, settings: S.settings, longDate: longDate(S.date), lineOrder: lineOrder() }; }
  const pdfName = () => 'KISAAN_Shift_Roster_' + S.date + '.pdf';
  async function makePdfBlob() {
    if (S.pdf && S.pdf.date === S.date) return S.pdf.blob;
    const blob = await window.RosterPdf.build(pdfOpts()); S.pdf = { date: S.date, blob: blob }; return blob;
  }
  async function withPdf(fn) {
    if (!S.slots.some(s => s.staff.length)) { toast('Nothing to export for this day', { type: 'warn' }); return; }
    try { toast('Preparing PDF…', { ms: 1500 }); fn(await makePdfBlob()); } catch (e) { toast('Could not create the PDF: ' + e.message, { type: 'err' }); }
  }
  function saveBlob(blob) {
    const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = pdfName();
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000);
  }
  async function sharePdf(blob) {
    const f = new File([blob], pdfName(), { type: 'application/pdf' });
    if (navigator.canShare && navigator.canShare({ files: [f] })) {
      try { await navigator.share({ files: [f], title: pdfName(), text: 'Shift roster – ' + longDate(S.date) }); } catch (e) { if (e.name !== 'AbortError') saveBlob(blob); }
    } else { saveBlob(blob); toast('Sharing is not supported here. PDF downloaded: attach it in WhatsApp.', { ms: 5000 }); }
  }

  async function publish() {
    if (S.busy || S.role !== 'manager') return;
    if (!S.slots.some(s => s.staff.length)) { toast('Assign at least one staff member first', { type: 'warn' }); return; }
    const noStart = S.slots.find(s => toMin(s.start) == null);
    if (noStart) { toast('Every slot needs a start time (' + noStart.line + ')', { type: 'warn' }); return; }
    const a = analyse();
    if (a.list.length && !S.force) { confirmSheet(a.list.length + ' scheduling notice' + (a.list.length > 1 ? 's' : ''), 'Review the yellow warnings on screen. You can still save.', 'Save anyway', () => { S.force = true; publish(); }); return; }
    S.force = false; S.busy = true; renderDock();
    const steps = [{ t: 'Saving roster to Google Sheet', s: 'run' }, { t: 'Creating A4 PDF', s: 'wait' }, { t: 'Storing PDF in Google Drive', s: 'wait' }];
    const draw = () => openSheet('<h3>Publishing roster</h3><div class="prog">' + steps.map(x => '<div><span class="i">' + (x.s === 'run' ? '<span class="spin"></span>' : x.s === 'ok' ? '✅' : x.s === 'err' ? '⚠️' : '•') + '</span>' + esc(x.t) + '</div>').join('') + '</div>');
    draw();
    let driveInfo = null, err = null;
    try {
      await api('save', { date: S.date, slots: S.slots.map(s => ({ line: s.line, start: s.start, end: s.end, duty: s.duty, staff: s.staff })), off: S.off });
      steps[0].s = 'ok'; steps[1].s = 'run'; S.dirty = false; S.draftActive = false; ls.del(draftKey(S.date)); renderStatus(); draw();
      S.pdf = null; const blob = await makePdfBlob(); steps[1].s = 'ok'; steps[2].s = 'run'; draw();
      try {
        const u8 = new Uint8Array(await blob.arrayBuffer());
        driveInfo = await api('uploadPdf', { date: S.date, pdfBase64: window.RosterPdf.toBase64(u8) }); steps[2].s = 'ok';
      } catch (e) { steps[2].s = 'err'; err = 'Saved and PDF created, but the Drive upload failed: ' + e.message; }
    } catch (e) {
      const i = steps.findIndex(x => x.s === 'run'); if (i >= 0) steps[i].s = 'err';
      err = e.message;
      if (e.code === 'AUTH' || e.code === 'LOCKED') { S.busy = false; closeSheet(); renderLogin(e.message); return; }
    }
    S.busy = false; renderDock();
    const havePdf = S.pdf && S.pdf.date === S.date;
    openSheet('<h3>' + (steps[0].s === 'ok' ? '✓ Roster saved' : 'Could not save') + '</h3>' +
      '<div class="prog">' + steps.map(x => '<div><span class="i">' + (x.s === 'ok' ? '✅' : x.s === 'err' ? '⚠️' : '•') + '</span>' + esc(x.t) + '</div>').join('') + '</div>' +
      (err ? '<p class="login-err" style="text-align:left">' + esc(err) + '</p>' : '') +
      '<div class="stack">' + (havePdf ? '<button class="btn primary block" data-act="shareResult">Share on WhatsApp</button><button class="btn line block" data-act="dlResult">↓ Download PDF</button>' : '') +
      (driveInfo ? '<a class="btn ghost block" target="_blank" rel="noopener" href="' + esc(driveInfo.fileUrl) + '">Open in Drive</a>' : '') +
      '<button class="btn ghost block" data-act="closeSheet">Close</button></div>');
  }

  // ---------------------------------------------------------------- updates (service worker)
  let reg = null, reloading = false;
  function renderUpdateBar() {
    const el = $('#updateBar'); if (!el) return;
    el.innerHTML = S.update ? '<div class="update-bar"><span>New version' + (S.update.version ? ' ' + esc(S.update.version) : '') + ' is ready</span><button class="lnk" data-act="notes">Notes</button><button class="btn" data-act="applyUpdate">Update</button></div>' : '';
  }
  function offerUpdate(worker) {
    S.update = { worker: worker, version: '' }; renderUpdateBar();
    fetch('version.js', { cache: 'no-store' }).then(r => r.text()).then(t => { const m = /KR_VERSION\s*=\s*'([^']+)'/.exec(t); if (m) { S.update.version = 'v' + m[1]; renderUpdateBar(); } }).catch(() => { });
  }
  async function checkForUpdate(manual) {
    if (!reg) { if (manual) toast('Updates are checked automatically when installed from the browser.'); return; }
    try { await reg.update(); } catch (_) { }
    if (manual) setTimeout(() => { if (!S.update) toast('You are on the latest version (v' + VER + ')'); }, 1800);
  }
  function setupSW() {
    if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (reloading) return; reloading = true; location.reload(); });
    navigator.serviceWorker.register('sw.js').then(r => {
      reg = r;
      if (r.waiting && navigator.serviceWorker.controller) offerUpdate(r.waiting);
      r.addEventListener('updatefound', () => {
        const w = r.installing; if (!w) return;
        w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offerUpdate(w); });
      });
      setInterval(() => r.update().catch(() => { }), 20 * 60 * 1000);
      document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => { }); });
    }).catch(() => { });
  }

  // ---------------------------------------------------------------- boot
  window.addEventListener('beforeunload', saveDraft);
  function boot() {
    setupSW();
    S.pin = ls.get('kr_pin') || ses.get('kr_pin') || '';
    if (!S.pin) { renderLogin(); return; }
    $('#app').innerHTML = '<div class="login"><div class="login-card"><img src="assets/icon-192.png" alt=""><h1>Kisaan Shift Roster</h1><p class="muted">Connecting…</p><div class="skel" style="height:50px"></div></div></div>';
    startSession().catch(e => { if (e.code === 'NET') { renderLogin(e.message); } else { S.pin = ''; ls.del('kr_pin'); ses.del('kr_pin'); renderLogin(e.code === 'AUTH' ? '' : e.message); } });
  }
  boot();
})();

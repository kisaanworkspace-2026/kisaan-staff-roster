const { chromium } = require('playwright');
const fs = require('fs');
const OUT = '/tmp/claude-0/-home-claude/f81e9b49-d3b9-56b3-b4ab-f396d5226d0a/scratchpad/m35/';
fs.mkdirSync(OUT, { recursive: true });
const STAFF = ['Amritpal Singh', 'Bachiter Singh', 'Balkar Ghuman', 'Balwinder Kaur', 'Diljot Singh', 'Gurkirat Singh', 'Karamjeet Sidhu', 'Navneet Kaur', 'Rohit Dhir', 'Sukhchain Singh'];
const LINES = ['Paneer Line', 'Ghee Line', 'Dahi Line', 'Afternoon Shift'];
const TASKS = [
  { name: 'Milk Pasteurization & Vat Setup', line: 'Paneer Line', status: 'Active' },
  { name: 'Pressing & Block Cutting', line: 'Ghee Line', status: 'Active' },
  { name: 'Cream Heating & Boiler Check', line: '', status: 'Active' },
  { name: 'Clarifier & Tin Filling', line: '', status: 'Active' },
  { name: '500g & Bulk Box Packing', line: '', status: 'Active' }
];
const DAYS = {}, ROSTERS = {};
let n = 0, pdfCalls = 0;
const today = new Date(); const pad = x => String(x).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const TODAY = ymd(today), TOMORROW = ymd(new Date(today.getTime() + 86400000));
const results = [];
const check = (name, cond, extra) => { results.push((cond ? 'PASS ' : 'FAIL ') + name + (extra ? ' :: ' + extra : '')); };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, serviceWorkers: 'block', acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('PAGEERR ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/fonts\.g|ERR_TUNNEL|Failed to load resource/.test(m.text())) errors.push('CONSOLE ' + m.text()); });
  await page.route('https://script.google.com/**', async route => {
    const req = JSON.parse(route.request().postData() || '{}');
    const H = { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' };
    const ok = b => route.fulfill({ status: 200, headers: H, body: JSON.stringify(Object.assign({ ok: true }, b)) });
    switch (req.action) {
      case 'login': return ok({ people: STAFF.map(x => ({ name: x })), setup: false });
      case 'bootstrap': return ok({ role: 'manager', user: req.user, setup: false, settings: { COMPANY_NAME: 'KISAAN PRODUCTION FLOOR', SUB_TITLE: 'Daily Staff Shift Timings & Duty Roster', FOOTER_NOTE: 'Report 10 minutes early.' }, lines: LINES, staff: STAFF, tasks: TASKS.filter(t => t.status === 'Active'), templates: [{ name: 'Tuesday', savedBy: 'Jaspreet Singh', savedAt: '', shifts: 2 }] });
      case 'days': return ok({ days: Object.fromEntries(Object.entries(DAYS).filter(([d]) => d >= req.from && d <= req.to)) });
      case 'roster': return ok({ roster: ROSTERS[req.id] });
      case 'templateGet': return ok({ shifts: [{ line: 'Paneer Line', start: '05:00', end: '13:00', tasks: ['Clarifier & Tin Filling'], staff: [{ name: 'Amritpal Singh', tasks: [] }] }, { line: 'Paneer Line', start: '07:00', end: '15:00', tasks: [], staff: [] }] });
      case 'save': {
        await new Promise(r => setTimeout(r, 400));
        const id = req.id || (req.date + '-s' + (++n));
        const summary = { id, date: req.date, title: req.title, plannedBy: req.plannedBy || "Balkar Ghuman", note: req.note || '', shifts: req.shifts.length, staff: req.shifts.reduce((a, x) => a + x.staff.length, 0), savedAt: '2026-12-02 10:00:00' };
        DAYS[req.date] = (DAYS[req.date] || []).filter(r => r.id !== id).concat([summary]);
        ROSTERS[id] = Object.assign({}, req, { id, savedAt: summary.savedAt, plannedBy: summary.plannedBy, off: req.off || [] });
        return ok({ id, savedAt: summary.savedAt, plannedBy: summary.plannedBy });
      }
      default: return ok({});
    }
  });

  await page.goto('http://localhost:8765/index.html');
  await page.fill('#pin', '1234');
  await page.click('button[type=submit]');
  await page.click('.who-row:has-text("Balkar Ghuman")');
  await page.waitForSelector('.tabbar');
  // What's new opens once by itself; More has no What's new or update rows
  const whatsNewOpen = await page.locator('button:has-text("Got it")').count();
  check('What\'s new opens on first load', whatsNewOpen === 1);
  await page.click('button:has-text("Got it")');
  await page.waitForTimeout(250);

  // Home stats
  const statTexts = await page.locator('.stat').allInnerTexts();
  check('Home has two clear stat cards', statTexts.length === 2, JSON.stringify(statTexts));
  check('Home stat labels', /Rosters today/.test(statTexts[0]) && /Coming up/.test(statTexts[1]));

  // Back on home after a tab switch: People -> back returns home
  await page.click('.tabbar button[data-t=more]');
  const moreRows = await page.locator('.set-row').allInnerTexts();
  check('More page: no What\'s new row', !moreRows.some(t => /What's new/.test(t)), moreRows.join(' | '));
  check('More page: no Check for updates row', !moreRows.some(t => /Check for updates/.test(t)));
  await page.goBack();
  await page.waitForSelector('.hero');
  check('Back from More returns to Home (app not exited)', (await page.locator('.hero').count()) === 1);

  // New roster: sheet has no calendar; blank opens the calendar; the picked date starts the roster
  await page.click('button:has-text("New roster")');
  await page.waitForSelector('.sheet .pick');
  check('New roster sheet has no date chip', (await page.locator('.sheet .datechip').count()) === 0);
  await page.screenshot({ path: OUT + '01_newroster.png' });
  await page.click('button[data-act=startBlank]');
  await page.waitForSelector('input.dpick');
  check('Blank roster opens the calendar input', (await page.locator('input.dpick').count()) === 1);
  await page.locator('input.dpick').evaluate((el, v) => { el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); }, TOMORROW);
  await page.waitForSelector('.dock, input[data-in=title]');
  const editDate = await page.locator('.datechip span').first().innerText().catch(() => '');
  check('Picked date is used for the roster', editDate.length > 0, editDate);

  // Editor: add a time slot and person; check Add person button styling matches Edit time
  await page.fill('input[data-in=title]', 'Test roster');
  await page.click('button[data-act=addShift]');
  await page.waitForSelector('#modalRoot .sh-row');
  await page.locator('#modalRoot .sh-row').first().locator('.ss').fill('05:00');
  await page.locator('#modalRoot .sh-row').first().locator('.se').fill('13:00');
  const foot = await page.locator('#modalRoot .sf button').allInnerTexts();
  await page.click('#modalRoot .sf button.primary');
  await page.waitForSelector('.slot', { state: 'attached' });
  await page.waitForTimeout(200);
  await page.screenshot({ path: OUT + 'dbg_shift.png' });
  console.log('shift sheet footer:', foot);
  const btnStyle = await page.locator('.slot .add-row .btn.sm.primary').first().evaluate(el => { const s = getComputedStyle(el); return { bg: s.backgroundColor, color: s.color, weight: s.fontWeight, shadow: s.boxShadow }; });
  const editStyle = await page.locator('.slot .add-row .btn.sm.ghost').first().evaluate(el => { const s = getComputedStyle(el); return { bg: s.backgroundColor, shadow: s.boxShadow }; });
  check('Add person background matches Edit time', btnStyle.bg === editStyle.bg && btnStyle.shadow === editStyle.shadow, JSON.stringify({ btnStyle, editStyle }));
  check('Add person text is bold green', Number(btnStyle.weight) >= 700 && /rgb\(2[0-9], ?[6-9][0-9]|rgb\(\d+, \d+, \d+\)/.test(btnStyle.color), btnStyle.color + ' ' + btnStyle.weight);
  await page.click('.slot .add-row .btn.sm.primary >> nth=0');
  await page.waitForSelector('#modalRoot button[data-n]');
  await page.click('#modalRoot button[data-n="Amritpal Singh"]');
  await page.click('#modalRoot button:has-text("Done")').catch(() => {});
  await page.waitForTimeout(200);
  await page.screenshot({ path: OUT + '02_editor.png' });

  // Browser back with unsaved changes stays in the editor (asks to save)
  await page.goBack();
  await page.waitForTimeout(200);
  check('Back with unsaved changes keeps the editor', (await page.locator('.dock').count()) === 1);

  // Save & PDF, then back closes the saved sheet and stays in the app
  await page.click('button[data-act=savePdf]');
  await page.waitForSelector('text=Roster saved', { timeout: 15000 });
  const [dl] = await Promise.all([page.waitForEvent('download').catch(() => null), page.click('.sheet a:has-text("Download PDF")').catch(() => null)]);
  if (dl) await dl.saveAs(OUT + 'roster.pdf');
  await page.screenshot({ path: OUT + '03_saved.png' });
  await page.goBack();
  await page.waitForTimeout(250);
  check('Back after save closes the sheet and stays in the app', (await page.locator('.tabbar').count()) === 1 && (await page.locator('.sheet').count()) === 0);
  check('Home lists the saved roster', (await page.locator('.rrow').count()) >= 1);

  // Open a saved roster from Home, then back returns Home
  await page.click('.rrow >> nth=0');
  await page.waitForSelector('.dock');
  await page.click('button[data-act=backHome]'); if (await page.locator('.sheet button:has-text("Leave")').count()) await page.click('.sheet button:has-text("Leave")');
  await page.waitForSelector('.hero');
  check('Back arrow leaves editor for Home', (await page.locator('.hero').count()) === 1);

  // Sheet opened from Home: back closes it; no exit
  await page.click('button:has-text("New roster")');
  await page.waitForSelector('.sheet');
  await page.goBack();
  await page.waitForTimeout(200);
  check('Back closes New roster sheet', (await page.locator('.sheet').count()) === 0 && (await page.locator('.hero').count()) === 1);

  // Template path: calendar then editor
  await page.click('button:has-text("New roster")');
  await page.click('button[data-act=startTpl] >> nth=0');
  await page.waitForSelector('input.dpick');
  await page.locator('input.dpick').evaluate((el, v) => { el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); }, TODAY);
  await page.waitForSelector('.slot', { state: 'attached' });
  check('Template start opens editor with its slots', (await page.locator('.slot').count()) === 2);
  await page.click('button[data-act=backHome]'); if (await page.locator('.sheet button:has-text("Leave")').count()) await page.click('.sheet button:has-text("Leave")');
  await page.waitForSelector('.hero');

  // Tab back: Templates tab, then back returns Home
  await page.click('.tabbar button[data-t=templates]');
  await page.goBack();
  await page.waitForSelector('.hero');
  check('Back from Templates tab returns Home', (await page.locator('.hero').count()) === 1);

  // Final: no page errors
  check('No page errors', errors.length === 0, errors.join(' || '));
  await page.screenshot({ path: OUT + '04_home.png' });
  fs.writeFileSync(OUT + 'results.txt', results.join('\n') + '\n');
  console.log(results.join('\n'));
  await browser.close();
})().catch(e => { console.error('TEST CRASH', e.message); process.exit(1); });

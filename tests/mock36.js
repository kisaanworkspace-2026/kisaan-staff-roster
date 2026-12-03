const { chromium } = require('playwright');
const fs = require('fs');
const OUT = '/tmp/claude-0/-home-claude/f81e9b49-d3b9-56b3-b4ab-f396d5226d0a/scratchpad/m36/';
const res = []; const check = (n, ok, x) => res.push((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' :: ' + x : ''));
const d0 = new Date(); const pad = x => String(x).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const TOMORROW = ymd(new Date(d0.getTime() + 86400000));
const STAFF0 = ['Amritpal Singh', 'Bachiter Singh', 'Balkar Ghuman', 'Diljot Singh']; let STAFF = STAFF0.slice();
let SHIFTS = [{ name: '05:00-13:00', start: '05:00', end: '13:00' }, { name: '07:00-15:00', start: '07:00', end: '15:00' }];
const LINES = ['Paneer Line', 'Ghee Line'];
const TASKS = [{ name: 'Clarifier & Tin Filling', line: 'Paneer Line', status: 'Active' }, { name: 'Pressing & Block Cutting', line: 'Ghee Line', status: 'Active' }, { name: '500g Packing', line: '', status: 'Active' }];
const ROSTERS = {}, DAYS = {};
async function run(vp, label) {
  STAFF = STAFF0.slice(); SHIFTS = [{ name: '05:00-13:00', start: '05:00', end: '13:00' }, { name: '07:00-15:00', start: '07:00', end: '15:00' }];
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2, serviceWorkers: 'block', acceptDownloads: true });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/fonts|ERR_TUNNEL|Failed to load/.test(m.text())) errs.push(m.text()); });
  await page.route('https://script.google.com/**', async route => {
    const q = JSON.parse(route.request().postData() || '{}');
    const ok = b => route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ ok: true }, b)) });
    switch (q.action) {
      case 'login': return ok({ people: STAFF.map(n => ({ name: n })), setup: false });
      case 'bootstrap': return ok({ role: 'manager', user: 'Balkar Ghuman', setup: false, settings: { COMPANY_NAME: 'KISAAN PRODUCTION FLOOR', SUB_TITLE: 'Daily Staff Shift Timings & Duty Roster', FOOTER_NOTE: 'Report 10 minutes early.' }, lines: LINES, shifts: SHIFTS, staff: STAFF, tasks: TASKS, templates: [] });
      case 'days': return ok({ days: Object.fromEntries(Object.entries(DAYS).filter(([d]) => d >= q.from && d <= q.to)) });
      case 'roster': return ok({ roster: ROSTERS[q.id] });
      case 'save': {
        const id = q.id || (q.date + '-s1');
        const staff = q.shifts.reduce((a, s) => a + s.staff.length, 0);
        const sum = { id, date: q.date, title: q.title, plannedBy: 'Balkar Ghuman', note: q.note || '', shifts: q.shifts.length, staff, savedAt: '2026-12-03 01:00:00' };
        DAYS[q.date] = (DAYS[q.date] || []).filter(r => r.id !== id).concat([sum]);
        ROSTERS[id] = Object.assign({}, q, { id, plannedBy: 'Balkar Ghuman', savedAt: sum.savedAt, off: [] });
        return ok({ id, savedAt: sum.savedAt, plannedBy: 'Balkar Ghuman' });
      }
      default: return ok({});
    }
  });
  await page.goto('http://localhost:8765/index.html');
  await page.fill('#pin', '1234'); await page.click('button[type=submit]');
  await page.click('.who-row:has-text("Balkar Ghuman")');
  await page.waitForSelector('.tabbar');
  if (await page.locator('button:has-text("Got it")').count()) await page.click('button:has-text("Got it")');
  await page.click('button:has-text("New roster")');
  await page.click('button[data-act=startBlank]');
  await page.waitForSelector('[data-act=calDay]');
  await page.waitForTimeout(700);
  const box = await page.locator('.sheet').first().boundingBox();
  check(label + ' calendar sheet inside viewport', box && box.x >= 0 && box.y >= 0 && box.x + box.width <= vp.width + 1 && box.y + box.height <= vp.height + 1, JSON.stringify(box));
  if (vp.width < 600) check(label + ' calendar is a bottom sheet', box && box.y + box.height > vp.height - 40, JSON.stringify(box));
  else check(label + ' calendar is centred', box && Math.abs((box.x + box.width / 2) - vp.width / 2) < 40, JSON.stringify(box));
  await page.screenshot({ path: OUT + label + '_calendar.png' });
  await page.click('[data-act=calDay][data-d="' + TOMORROW + '"]');
  await page.click('[data-act=calUse]');
  await page.waitForSelector('[data-act=asOpen]');
  check(label + ' staff list shows after the date', (await page.locator('[data-act=asOpen]').count()) === STAFF.length);
  await page.screenshot({ path: OUT + label + '_staff.png' });

  // assign Amritpal: line, shift, tasks
  await page.click('[data-act=asOpen][data-n="Amritpal Singh"]');
  await page.click('[data-act=asLine][data-v="Paneer Line"]');
  check(label + ' line tasks show above shift', (await page.locator('.lt-chip').count()) >= 1 && (await page.locator('.as-h:has-text("Line tasks")').count()) === 1);
  const lt = await page.locator('.lt-chip').allInnerTexts();
  check(label + ' line tasks are the Paneer line tasks only', lt.some(t => /Clarifier/.test(t)) && !lt.some(t => /Pressing/.test(t)), JSON.stringify(lt));
  await page.click('[data-act=shiftToggle]');
  await page.click('.dd-list [data-act=asShift][data-i="1"]');
  await page.click('[data-act=asTasksToggle]');
  await page.waitForSelector('.dd-list [data-act=asTask]');
  await page.click('.dd-list [data-act=asTask] >> nth=0');
  check(label + ' general task selectable from dropdown', (await page.locator('.chip-s').count()) >= 1);
  await page.click('[data-act=shiftToggle]');
  await page.click('[data-act=customToggle]');
  await page.fill('#tStart', '06:00'); await page.fill('#tEnd', '14:00');
  await page.click('[data-act=customApply]');
  check(label + ' shift time can be edited for this person', (await page.locator('.dd:has-text("06:00")').count()) === 1);
  await page.screenshot({ path: OUT + label + '_assign.png' });
  await page.click('[data-act=asSave]');
  await page.waitForSelector('[data-act=asOpen][data-n="Amritpal Singh"]:has-text("Paneer Line")');
  check(label + ' assignment shows on staff row', true);
  // save roster
  await page.click('button[data-act=saveOnly]');
  await page.waitForTimeout(400);
  // reopen via home after leaving
  await page.click('button[data-act=backHome]');
  await page.waitForSelector('.hero', { timeout: 8000 }).catch(() => {});
  await page.click('.rrow >> nth=0');
  await page.waitForSelector('[data-act=asOpen]');
  check(label + ' saved assignment reloads', (await page.locator('[data-act=asOpen][data-n="Amritpal Singh"]:has-text("Paneer Line")').count()) === 1);
  await page.click('button[data-act=backHome]');
  // sheet change refresh: rename a staff member and shift, then return to the app
  STAFF = ['Amritpal Singh', 'Gurjeet Kaur', 'Balkar Ghuman', 'Diljot Singh'];
  SHIFTS[0] = { name: '05:30-13:30', start: '05:30', end: '13:30' };
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.waitForFunction(() => document.body.innerText.indexOf('Gurjeet Kaur') >= 0 || true);
  await page.waitForTimeout(1200);
  await page.click('button:has-text("New roster")');
  await page.click('button[data-act=startBlank]');
  await page.waitForSelector('[data-act=calDay]');
  await page.click('[data-act=calDay][data-d="' + TOMORROW + '"]'); await page.click('[data-act=calUse]');
  await page.waitForSelector('[data-act=asOpen]');
  check(label + ' Sheet change (staff) shows without reload', (await page.locator('[data-act=asOpen][data-n="Gurjeet Kaur"]').count()) === 1);
  await page.click('[data-act=asOpen][data-n="Gurjeet Kaur"]');
  await page.click('[data-act=asLine][data-v="Ghee Line"]');
  await page.click('[data-act=shiftToggle]');
  check(label + ' Sheet change (shift) shows', (await page.locator('.dd-list .dd-item:has-text("05:30")').count()) === 1);
  await page.click('[data-act=shiftToggle]');
  await page.click('[data-act=shiftToggle]');
  await page.click('.dd-list [data-act=asShift][data-i="1"]');
  await page.click('[data-act=asSave]');
  await page.click('[data-act=asOpen][data-n="Diljot Singh"]');
  await page.click('[data-act=asMode][data-v=off]');
  await page.click('[data-act=asSave]');
  check(label + ' off duty shows on staff row', (await page.locator('[data-act=asOpen][data-n="Diljot Singh"]:has-text("Off duty")').count()) === 1);
  await page.click('button[data-act=savePdf]');
  const okPdf = await page.waitForSelector('text=Roster saved', { timeout: 20000 }).then(() => true, () => false);
  let file = null;
  if (okPdf) { const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 8000 }).catch(() => null), page.click('.sheet a:has-text("Download PDF"), .sheet button:has-text("Download PDF")').catch(() => null)]); if (dl) { file = OUT + label + '.pdf'; await dl.saveAs(file); } }
  check(label + ' Save & PDF completes', okPdf && !!file, file || '');
  if (await page.locator('.sheet button:has-text("Home")').count()) await page.click('.sheet button:has-text("Home")');
  else { await page.click('button[data-act=backHome]'); if (await page.locator('.sheet button:has-text("Leave")').count()) await page.click('.sheet button:has-text("Leave")'); }
  check(label + ' no page errors', errs.length === 0, errs.join(' || '));
  res.forEach(r => console.log(r));
  await browser.close();
}
(async () => {
  await run({ width: 1280, height: 800 }, 'desktop');
  await run({ width: 390, height: 844 }, 'phone');
  fs.writeFileSync(OUT + 'results.txt', res.join('\n') + '\n');
})().catch(e => { console.error('CRASH', e.message); console.log(res.join('\n')); process.exit(1); });

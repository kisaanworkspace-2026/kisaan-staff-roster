// Serves a newer version.js and checks the "New version available" popup appears by itself.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  const p = await c.newPage({ viewport: { width: 390, height: 844 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route('**/version.js*', r => r.request().resourceType() === 'script' ? r.continue() : r.fulfill({ contentType: 'application/javascript', body:
    "self.KR_VERSION='3.6.9';self.KR_NOTES=[{v:'3.6.9',date:'2026-12-03',title:'Test',items:['One change','Second change']}];" }));
  await p.route('**/script.google.com/**', r => r.fulfill({ contentType: 'application/json', body: '{"ok":true,"data":{}}' }));
  await p.goto('http://localhost:8765/index.html', { waitUntil: 'load' });
  await p.waitForSelector('.sheet h3:has-text("New version available")', { timeout: 8000 }).then(() => console.log('PASS popup appears automatically'), () => console.log('FAIL popup not shown'));
  console.log('items:', await p.locator('.notes-box li').count() === 2 ? 'PASS what\'s new listed' : 'FAIL what\'s new');
  console.log('button:', await p.locator('button[data-act=updateNow]').count() === 1 ? 'PASS Refresh now present' : 'FAIL');
  console.log('errors:', errs.length ? errs : 'none');
  await b.close();
})();

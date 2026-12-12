import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

test('Claude setup supports handoff, manual fallback and mobile without account writes', async () => {
  const root = path.resolve(import.meta.dirname, '..');
  const server = http.createServer(async (req, res) => {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    const file = path.resolve(root, '.' + pathname + (pathname.endsWith('/') ? 'index.html' : ''));
    if (!file.startsWith(root + path.sep)) return res.writeHead(403).end();
    try {
      const body = await readFile(file);
      res.setHeader('Content-Type', file.endsWith('.js') ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : file.endsWith('.png') ? 'image/png' : 'text/html');
      res.end(body);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const writes = [], errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => {
      const req = route.request();
      if (req.method() !== 'GET') writes.push(req.url());
      return new URL(req.url()).origin === origin ? route.continue() : route.abort();
    });
    await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async () => { throw new Error('Clipboard denied'); } }, configurable: true,
    }));
    await page.goto(origin + '/workground/connect-claude.html');
    const href = new URL(await page.getByRole('link', { name: 'Add to Claude', exact: false }).first().getAttribute('href'));
    assert.equal(href.origin, 'https://claude.ai');
    assert.equal(href.searchParams.get('connectorName'), 'Rose Designer');
    assert.equal(href.searchParams.get('connectorUrl'), 'https://partners-pilot.wildroseautomations.ca/rose-designer/mcp');
    assert.equal(href.searchParams.get('modal'), 'add-custom-connector');
    await page.getByRole('link', { name: 'Set up manually', exact: true }).click();
    assert.equal(await page.locator('#rose-claude-manual').evaluate(el => el.open), true);
    await page.getByRole('button', { name: 'Copy URL', exact: true }).click();
    await page.getByRole('status').filter({ hasText: 'Select and copy' }).waitFor();
    assert.equal(await page.getByRole('textbox', { name: 'Rose connector server address' }).evaluate(el => el.selectionEnd - el.selectionStart), href.searchParams.get('connectorUrl').length);
    await page.getByRole('button', { name: 'Show my saved Rose agent.' }).click();
    await page.getByRole('status').filter({ hasText: 'Copy this text: Show my saved Rose agent.' }).waitFor();
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(origin + '/workground/?demo=swift-line-locating&section=Settings&settings=claude');
    await page.getByRole('heading', { name: 'Bring your Rose into Claude.' }).waitFor();
    assert.equal(await page.locator('[data-settings-tab=claude]').getAttribute('aria-pressed'), 'true');
    await page.locator('[data-settings-tab=website]').click();
    assert.equal(await page.getByRole('heading', { name: 'Bring your Rose into Claude.' }).isVisible(), false);
    await page.locator('[data-settings-tab=claude]').click();
    assert.equal(await page.getByRole('heading', { name: 'Bring your Rose into Claude.' }).isVisible(), true);
    assert.deepEqual(writes, []);
    assert.deepEqual(errors, []);
    await page.goto(origin + '/workground/?section=Settings&settings=claude');
    await page.waitForURL('**/login.html?next=*');
    assert.equal(new URL(page.url()).searchParams.get('next'), 'workground/?section=Settings&settings=claude');
  } finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
});

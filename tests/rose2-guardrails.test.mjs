import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const root = path.resolve(import.meta.dirname, '..');
const fixture = `<!doctype html><body>
<button data-rose-renderer="legacy">Classic</button><button data-rose-renderer="rose2">Rose 2.0</button>
<p id="rose-preview-rollout-status"></p><div class="widget-slot"><div id="rose-workground-widget"><p>Classic saved agent</p><button class="wr-end-voice" style="display:none">End old call</button></div><div id="rose2-workground-preview" hidden></div></div>
<script src="/workground/rose-preview-rollout.js"></script><script>
window.testAccount={id:'owner-a',token:'synthetic-owner-a'};window.testConfig={appearance:{assistantName:'Private A',brandPrimary:'#245ac7'},settings:{businessName:'Private A'},context:[]};
RosePreviewRollout.connect({getAccount:()=>testAccount,snapshot:()=>testConfig,beforeConversation:async()=>{}});
RosePreviewRollout.captureConfig(testConfig);RosePreviewRollout.syncAccount({validated:true});
</script></body>`;

async function environment() {
  const server = http.createServer(async (req, res) => {
    if (req.url === '/test') { res.setHeader('Content-Type', 'text/html'); res.end(fixture); return; }
    const file = path.resolve(root, '.' + new URL(req.url, 'http://localhost').pathname);
    if (!file.startsWith(root + path.sep)) return res.writeHead(403).end();
    try { res.setHeader('Content-Type', 'text/javascript'); res.end(await readFile(file)); } catch { res.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  const page = await browser.newPage();
  return { page, url: 'http://127.0.0.1:' + server.address().port + '/test', close: async () => { await browser.close(); server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); } };
}

test('an in-flight private reply is aborted and removed when account credentials change', async () => {
  const e = await environment();
  try {
    const sent = [], failed = [];
    e.page.on('requestfailed', request => failed.push(request.url()));
    await e.page.route('https://wildrose-widget.wildeautomations.com/**', async route => {
      const req = route.request(), pathname = new URL(req.url()).pathname;
      sent.push({ pathname, auth: req.headers().authorization });
      if (pathname === '/api/chat/message') return; // Kept pending until the browser aborts it.
      await route.fulfill({ json: pathname === '/api/rose-account-access' ? { allowed: true } : { chatId: 'private-a-chat' } });
    });
    await e.page.goto(e.url);
    await e.page.locator('[data-rose-renderer="rose2"]').click();
    await e.page.locator('#rose2-workground-preview #captions').click();
    await e.page.locator('#rose2-workground-preview #chat-input').fill('Private account question');
    await e.page.locator('#rose2-workground-preview #chat-send').click();
    await e.page.waitForRequest('**/api/chat/message');
    await e.page.evaluate(() => { testAccount={id:'owner-b',token:'synthetic-owner-b'};dispatchEvent(new StorageEvent('storage',{key:'wildroseDashboardToken'})); });
    assert.equal(await e.page.locator('#rose2-workground-preview #chat-messages').count(), 0);
    await e.page.waitForTimeout(50);
    assert.ok(failed.some(url => url.endsWith('/api/chat/message')));
    assert.ok(sent.every(item => item.auth === 'Bearer synthetic-owner-a'));
    assert.equal(await e.page.locator('[data-rose-renderer="rose2"]').isDisabled(), true);
    await e.page.evaluate(() => { testConfig={appearance:{assistantName:'Private B',retained:'B'},settings:{voiceId:'voice-b'}};RosePreviewRollout.captureConfig(testConfig);return RosePreviewRollout.syncAccount({validated:true}); });
    assert.equal(await e.page.locator('#rose-workground-widget').isVisible(), true, 'B does not inherit A’s opt-in');
    await e.page.locator('[data-rose-renderer="rose2"]').click();
    await e.page.locator('#rose2-workground-preview #agent-display-name').filter({hasText:'Private B'}).waitFor();
    assert.equal(await e.page.locator('#rose2-workground-preview #chat-messages li').count(), 0);
    assert.equal(await e.page.evaluate(() => RosePreviewRollout.preserveDraft({appearance:{},settings:{}}).settings.voiceId), 'voice-b');
  } finally { await e.close(); }
});

test('active legacy calls block switching and a failed new renderer falls back without account requests', async () => {
  const e = await environment();
  try {
    const calls = [];
    await e.page.route('https://wildrose-widget.wildeautomations.com/**', route => { calls.push(route.request().url()); return route.abort(); });
    await e.page.route('**/rose2-preview.js*', route => route.abort());
    await e.page.goto(e.url);
    await e.page.locator('.wr-end-voice').evaluate(el => el.style.display='block');
    await e.page.locator('[data-rose-renderer="rose2"]').click();
    await e.page.locator('#rose-preview-rollout-status').filter({hasText:/hang up/}).waitFor();
    assert.equal(await e.page.locator('#rose-workground-widget').isVisible(), true);
    await e.page.locator('.wr-end-voice').evaluate(el => el.style.display='none');
    await e.page.locator('[data-rose-renderer="rose2"]').click();
    await e.page.locator('#rose-preview-rollout-status').filter({hasText:/Classic preview is available/}).waitFor();
    assert.equal(await e.page.locator('#rose-workground-widget').isVisible(), true);
    assert.equal(await e.page.locator('[data-rose-renderer="legacy"]').getAttribute('aria-pressed'),'true');
    assert.deepEqual(calls,[]);
  } finally { await e.close(); }
});

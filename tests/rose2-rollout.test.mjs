import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import { readFile, mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const root = path.resolve(import.meta.dirname, '..');
const copy = value => JSON.parse(JSON.stringify(value));
function account(id, paid = true) {
  return { id, token: 'synthetic-' + id, email: id + '@example.test', paid, revision: 7,
    draft: { appearance: { assistantName: 'Rose ' + id, greetingMessage: 'Welcome to ' + id, brandPrimary: '#245a40', backgroundColor: '#f5f5f7', textColor: '#26262c', buttonColor: '#30343b', orbColor: '#245ac7', orbAnimation: 'breathe', retainedAppearance: { customerChoice: id }, widgetCopy: { subtitle: 'Saved subtitle', retained: id } }, settings: { businessName: 'Business ' + id, website: 'https://' + id + '.example.test', voiceId: 'voice-' + id, retainedSetting: id }, context: [{ id: 'note-' + id, text: 'Approved fact ' + id, source: 'owner' }], connections: [], workflows: [], builderHistory: [] },
    published: { appearance: { assistantName: 'Published ' + id }, marker: id } };
}

test('opt-in uses the same account draft, preserves fields, keeps publish separate and isolates account switches', { timeout: 90000 }, async () => {
  const accounts = [account('acct-a'), account('acct-b', false)], requests = [];
  accounts[1].draft.appearance.character = { imageUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aXioAAAAASUVORK5CYII=', description: 'Saved custom portrait' };
  const originals = accounts.map(copy);
  const server = http.createServer(async (req, res) => {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    const file = path.resolve(root, '.' + pathname + (pathname.endsWith('/') ? 'index.html' : ''));
    if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
    try { const body = await readFile(file.endsWith('/') ? file + 'index.html' : file); res.setHeader('Content-Type', file.endsWith('.js') ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : file.endsWith('.png') ? 'image/png' : 'text/html'); res.end(body); } catch { res.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const local = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 1050 }, reducedMotion: 'reduce' });
    page.setDefaultTimeout(10000);
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      if (localStorage.getItem('rose2-test-seeded')) return;
      localStorage.setItem('rose2-test-seeded', 'true');
      localStorage.setItem('wildroseDashboardToken', 'synthetic-acct-a');
      localStorage.setItem('roseClientSettingsAccountIdentity', 'acct-a');
      for (const id of ['acct-a', 'acct-b']) localStorage.setItem('roseWorkgroundOnboarding:v2:' + id + '@example.test', 'seen');
    });
    await page.route('**/*', async route => {
      const req = route.request(), url = new URL(req.url());
      if (url.origin === local) return route.continue();
      if (url.origin === 'https://wildroseautomations.ca' && url.pathname.endsWith('/wildrose-widget-sandbox.js')) return route.fulfill({ path: path.join(root, 'workground/wildrose-widget-sandbox.js'), contentType: 'text/javascript' });
      if (url.origin !== 'https://wildrose-widget.wildeautomations.com') return route.abort();
      const owner = accounts.find(a => req.headers().authorization === 'Bearer ' + a.token);
      const body = req.postDataJSON(); requests.push({ path: url.pathname, method: req.method(), body, owner: owner?.id });
      const response = value => route.fulfill({ json: value });
      if (url.pathname === '/api/rose-account-dashboard') {
        if (!owner) return route.fulfill({ status: 401, json: { error: 'Sign in required' } });
        return response({ ok: true, account: { email: owner.email }, customer: { checkoutLeadId: owner.id, businessName: 'Business ' + owner.id, website: owner.draft.settings.website }, draft: owner.draft, published: owner.published, draftRevision: owner.revision, access: { accountType: 'individual', allowed: owner.paid }, install: { connected: false } });
      }
      if (url.pathname === '/api/rose-account-access') return response({ allowed: owner?.paid === true, accountType: 'individual', reason: owner?.paid ? 'active' : 'payment_required' });
      if (url.pathname === '/api/rose-account-draft') {
        assert.ok(owner, 'Draft write must be authenticated');
        if (body.baseRevision !== owner.revision) return route.fulfill({ status: 409, json: { error: 'Draft conflict' } });
        if (body.action === 'save') { owner.draft = copy(body.draft); owner.revision++; return response({ ok: true, draft: owner.draft, revision: owner.revision }); }
        assert.fail('Preview migration must not publish');
      }
      if (url.pathname === '/api/chat/start') { assert.ok(owner); assert.equal(body.previewMode, true); return response({ chatId: owner.id + '-chat' }); }
      if (url.pathname === '/api/chat/message') { assert.ok(owner); assert.equal(body.chatId, owner.id + '-chat'); return response({ reply: 'Saved account reply from ' + owner.id }); }
      if (/checkout|billing|invite|create-account|publish/.test(url.pathname) && req.method() !== 'GET') assert.fail('Unexpected business mutation: ' + url.pathname);
      if (url.pathname === '/api/rose-account-knowledge') return response({ notes: owner?.draft.context || [] });
      return response({ ok: true, workflows: [], connections: [], notifications: [], notes: [], keys: [], voices: [], runs: [], requests: [] });
    });
    await page.goto(local + '/workground/');
    await page.locator('body.account-validated').waitFor();
    await page.locator('#rose-workground-widget .wr-ai').waitFor();
    await page.waitForFunction(() => !document.querySelector('[data-rose-renderer="rose2"]').disabled);
    const writeCount = () => requests.filter(r => r.path === '/api/rose-account-draft').length;
    const before = writeCount();
    assert.equal(await page.locator('#rose2-workground-preview').isVisible(), false);
    await page.locator('[data-rose-renderer="rose2"]').click();
    await page.locator('#rose2-workground-preview #agent-display-name').filter({ hasText: 'Rose acct-a' }).waitFor();
    assert.equal(writeCount(), before, 'Changing renderer does not save');
    assert.deepEqual(accounts, originals, 'Opt-in changes no account or publication data');
    assert.equal(requests.filter(r => r.path.startsWith('/api/chat/') || r.path.startsWith('/api/voice/')).length, 0, 'Opening never starts a conversation');
    const companion = page.locator('#rose2-workground-preview #companion');
    assert.equal((await companion.boundingBox()).width, 280);
    assert.equal((await companion.boundingBox()).height, 342);
    const savedFields = await page.evaluate(() => draftSnapshot());
    assert.equal(savedFields.appearance.orbColor, '#245ac7');
    assert.equal(savedFields.appearance.retainedAppearance.customerChoice, 'acct-a');
    assert.equal(savedFields.appearance.widgetCopy.retained, 'acct-a');
    assert.equal(savedFields.settings.voiceId, 'voice-acct-a');
    assert.equal(savedFields.settings.retainedSetting, 'acct-a');
    await page.locator('#rose2-workground-preview #captions').click();
    await page.locator('#rose2-workground-preview #chat-input').fill('Keep this unsent message');
    await page.evaluate(() => { state.name = 'Updated account A'; applyPreview(); });
    assert.equal(await page.locator('#rose2-workground-preview #chat-input').inputValue(), 'Keep this unsent message');
    await page.locator('[data-rose-renderer="legacy"]').click();
    assert.equal(await page.locator('#rose-workground-widget').isVisible(), true);
    await page.locator('[data-rose-renderer="rose2"]').click();
    assert.equal(await page.locator('#rose2-workground-preview #chat-input').inputValue(), 'Keep this unsent message');
    assert.equal(writeCount(), before);
    await page.locator('#rose2-workground-preview #chat-input').fill('Test saved draft');
    await page.locator('#rose2-workground-preview #chat-send').click();
    await page.locator('#rose2-workground-preview #chat-messages .assistant').filter({ hasText: 'Saved account reply from acct-a' }).waitFor();
    assert.equal(accounts[0].draft.appearance.assistantName, 'Updated account A');
    assert.deepEqual(accounts[0].published, originals[0].published);
    assert.equal(accounts[0].draft.settings.retainedSetting, 'acct-a');
    await page.reload();
    await page.locator('#rose2-workground-preview #agent-display-name').filter({ hasText: 'Updated account A' }).waitFor();
    await mkdir(path.join(root, 'artifacts'), { recursive: true });
    await page.screenshot({ path: path.join(root, 'artifacts/rose2-workground-account-a.png') });
    // Existing account-switch code clears caches and reloads for B. B has not opted in.
    await page.evaluate(() => { localStorage.setItem('wildroseDashboardToken', 'synthetic-acct-b'); dispatchEvent(new StorageEvent('storage', { key: 'wildroseDashboardToken' })); });
    assert.equal(await page.locator('#rose2-workground-preview #chat-messages').count(), 0, 'Account change clears the prior conversation immediately');
    await page.evaluate(() => hydrateRoseAccount());
    await page.waitForFunction(() => localStorage.getItem('roseClientSettingsAccountIdentity') === 'acct-b');
    await page.locator('body.account-validated').waitFor();
    assert.equal(await page.locator('#rose2-workground-preview').isVisible(), false);
    await page.locator('[data-rose-renderer="rose2"]').click();
    await page.locator('#rose2-workground-preview #agent-display-name').filter({ hasText: 'Rose acct-b' }).waitFor();
    assert.equal(await page.locator('#rose2-workground-preview #idle-avatar').isVisible(), true, 'Existing custom portrait is retained');
    assert.equal(await page.locator('#rose2-workground-preview #motion-orb').isVisible(), false);
    assert.equal(await page.locator('#rose2-workground-preview #chat-messages li').count(), 0);
    const priorChats = requests.filter(r => r.path.startsWith('/api/chat/')).length;
    await page.locator('#rose2-workground-preview #captions').click();
    await page.locator('#rose2-workground-preview #chat-input').fill('Unpaid test');
    await page.locator('#rose2-workground-preview #chat-send').click();
    await page.locator('#rose2-workground-preview #chat-error').filter({ hasText: /keep editing/ }).waitFor();
    assert.equal(requests.filter(r => r.path.startsWith('/api/chat/')).length, priorChats);
    assert.deepEqual(accounts[1], originals[1], 'Unpaid account retains draft, revision and publication');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
});

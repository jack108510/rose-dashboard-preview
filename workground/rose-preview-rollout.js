/* Account-scoped preview choice only. This module never saves or publishes an agent. */
(() => {
  const clone = value => JSON.parse(JSON.stringify(value || {}));
  const key = id => 'rosePreviewRenderer:v1:' + encodeURIComponent(id);
  let hooks, accountKey = '', credential = '', renderer = 'legacy', agent, base = {}, baseOwner = '', config = {}, switching = false, awaitingHydration = false;
  const account = () => awaitingHydration ? null : hooks?.getAccount?.() || null;
  const note = message => { const el = document.getElementById('rose-preview-rollout-status'); if (el) el.textContent = message; };
  const show = () => {
    const legacy = document.getElementById('rose-workground-widget'), next = document.getElementById('rose2-workground-preview');
    if (legacy) legacy.hidden = renderer === 'rose2';
    if (next) next.hidden = renderer !== 'rose2';
    document.querySelectorAll('[data-rose-renderer]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.roseRenderer === renderer));
      button.disabled = switching || (button.dataset.roseRenderer === 'rose2' && !account()?.id);
    });
    const slot = document.querySelector('.widget-slot'); if (slot) slot.dataset.previewRenderer = renderer;
  };
  const legacyCalling = () => {
    const end = document.querySelector('#rose-workground-widget .wr-end-voice');
    return end && !end.hidden && getComputedStyle(end).display !== 'none';
  };
  async function choose(next, { remember = true } = {}) {
    if (switching || !['legacy', 'rose2'].includes(next)) return;
    if (next === renderer) return;
    if (agent?.isBusy() || legacyCalling()) { note('Finish the current conversation or hang up before switching previews.'); return; }
    const owner = account();
    if (next === 'rose2' && (!owner?.id || !owner.token)) { note('Sign in to try Rose 2.0 with your saved agent.'); return; }
    switching = true; show();
    try {
      if (next === 'rose2') {
        const module = agent ? null : await import('./rose2-preview.js?v=rose2-opt-in-1');
        if (account()?.id !== owner.id || account()?.token !== owner.token) throw Error('Your account changed. Please try again.');
        config = clone(hooks.snapshot());
        if (agent) agent.update(config);
        else agent = module.mountAccountPreview(document.getElementById('rose2-workground-preview'), { getAccount: account, getConfig: () => config, beforeConversation: hooks.beforeConversation });
      }
      renderer = next;
      if (remember && owner?.id) { try { localStorage.setItem(key(owner.id), next); } catch {} }
      note(next === 'rose2' ? 'Rose 2.0 preview · Same saved agent. Publish separately.' : 'Classic preview · Same saved agent.');
    } catch (error) {
      await agent?.dispose().catch(() => {}); agent = null; renderer = 'legacy';
      note('Classic preview is available. Rose 2.0 could not load; your saved agent is unchanged.');
    } finally { switching = false; show(); }
  }
  async function invalidate() {
    awaitingHydration = true;
    const previous = agent; agent = null; renderer = 'legacy';
    document.getElementById('rose2-workground-preview')?.shadowRoot?.replaceChildren();
    accountKey = credential = baseOwner = ''; base = {}; config = {};
    const end = document.querySelector('#rose-workground-widget .wr-end-voice'); if (legacyCalling()) end?.click();
    show(); note('Your account changed. Reload or sign in before using Rose 2.0.');
    await previous?.dispose().catch(() => {});
  }
  async function syncAccount({ validated = false } = {}) {
    if (validated) awaitingHydration = false;
    const owner = account(), id = owner?.id || '', token = owner?.token || '';
    if (!validated && credential && credential !== token) { await invalidate(); return; }
    if (id === accountKey && token === credential) { show(); return; }
    const previous = agent; agent = null; renderer = 'legacy';
    document.getElementById('rose2-workground-preview')?.shadowRoot?.replaceChildren();
    accountKey = id; credential = token;
    if (baseOwner !== id) { base = {}; baseOwner = id; }
    show();
    await previous?.dispose().catch(() => {});
    if (id !== account()?.id || token !== account()?.token) return;
    let preference; try { preference = localStorage.getItem(key(id)); } catch {}
    if (id && preference === 'rose2') await choose('rose2', { remember: false });
    else note(id ? 'Classic preview · Try Rose 2.0 without changing your account.' : 'Sign in to try Rose 2.0 with your saved agent.');
  }
  window.RosePreviewRollout = Object.freeze({
    connect(next) {
      hooks = next;
      document.querySelectorAll('[data-rose-renderer]').forEach(button => button.addEventListener('click', () => void choose(button.dataset.roseRenderer)));
      show();
    },
    captureConfig(value) {
      const id = hooks?.getAccount?.()?.id || '';
      if (id !== baseOwner) { base = {}; baseOwner = id; }
      base = { appearance: { ...base.appearance, ...clone(value.appearance) }, settings: { ...base.settings, ...clone(value.settings) } };
    },
    preserveDraft(value) {
      const currentBase = baseOwner === (hooks?.getAccount?.()?.id || '') ? base : {};
      return { ...value, appearance: { ...currentBase.appearance, ...value.appearance, widgetCopy: { ...currentBase.appearance?.widgetCopy, ...value.appearance?.widgetCopy } }, settings: { ...currentBase.settings, ...value.settings } };
    },
    updateConfig(value) {
      config = clone(value);
      if (agent) { try { agent.update(config); } catch { void invalidate(); } }
    },
    syncAccount,
    showChat() { if (renderer === 'rose2') { void agent?.showChat(); return true; } return false; },
  });
  addEventListener('storage', event => {
    if (['wildroseDashboardToken', 'roseDashboardToken'].includes(event.key)) void invalidate();
  });
  addEventListener('pagehide', () => { void agent?.dispose().catch(() => {}); });
})();

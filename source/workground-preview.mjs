import { mountRoseAgent } from './rose2-agent/src/rose2-agent.mjs';
import { createRoseVoiceAdapter } from './rose2-agent/src/rose2-voice.mjs';
import { checkMicrophone } from './rose2-agent/src/microphone.mjs';

// Fixed existing account API. No model/config value may select the auth destination.
const API = 'https://wildrose-widget.wildeautomations.com';
export function mountAccountPreview(host, { getAccount, getConfig, beforeConversation, onBusy = () => {} }) {
  const initial = getAccount();
  if (!initial?.id || !initial.token) throw Error('Sign in before trying Rose 2.0.');
  const identity = initial.id, credential = initial.token;
  let disposed = false, chatId, chatPending, generation = 0, config = structuredClone(getConfig()), voiceActive = false;
  const pending = new Set();
  const current = () => !disposed && getAccount()?.id === identity && getAccount()?.token === credential;
  const requireCurrent = () => { if (!current()) throw Error('Your account changed. Reopen this preview.'); };
  async function request(route, body) {
    requireCurrent();
    const controller = new AbortController(); pending.add(controller);
    const timeout = setTimeout(() => controller.abort(), 45000);
    try {
      const response = await fetch(API + route, { method: body === undefined ? 'GET' : 'POST', redirect: 'error', headers: { Authorization: 'Bearer ' + credential, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: controller.signal });
      const value = await response.json().catch(() => ({})); requireCurrent();
      if (!response.ok || value.ok === false) throw Error(response.status >= 500 ? 'Live conversations are temporarily unavailable. Your saved agent is unchanged.' : value.error || 'Rose could not complete this request.');
      return value;
    } finally { clearTimeout(timeout); pending.delete(controller); }
  }
  async function ready() {
    requireCurrent();
    const access = await request('/api/rose-account-access');
    if (!access.allowed) throw Error('Live conversations are unavailable for this account. You can keep editing your saved draft.');
    await beforeConversation(); requireCurrent();
  }
  const context = () => ({ previewMode: true, page: location.origin + location.pathname });
  const call = async (name, args = {}) => {
    if (name === 'test_rose') {
      await ready(); const turn = generation;
      if (!chatId) {
        chatPending ||= request('/api/chat/start', context()).then(value => value.chatId).finally(() => chatPending = null);
        chatId = await chatPending;
      }
      const answer = await request('/api/chat/message', { previewMode: true, chatId, content: args.question });
      if (turn !== generation) throw Error('The draft changed while Rose was answering. Please retry.');
      return answer;
    }
    if (name === 'start_rose_voice') {
      // ready() ran in the microphone probe before acquiring or transmitting audio.
      const value = await request('/api/voice/start', context());
      if (value.transport !== 'elevenlabs-rose' || typeof value.accessToken !== 'string' || !value.accessToken.startsWith('/api/voice/socket?ticket=')) throw Error('The voice service returned an unsupported connection.');
      const signed = new URL(value.accessToken, API); signed.protocol = 'wss:';
      if (signed.origin !== new URL(API.replace('https:', 'wss:')).origin) throw Error('Invalid voice origin.');
      return { callId: 'account-preview', signedUrl: signed.href, transport: 'elevenlabs-websocket', workletBaseUrl: new URL('./rose2-worklets/', import.meta.url).href, maxDurationMs: 120000 };
    }
    if (name === 'end_rose_voice') return { ended: true }; // Closing the existing socket ends the account session.
    throw Error('Unsupported preview operation.');
  };
  const voiceFactory = options => createRoseVoiceAdapter({ ...options, allowAccount: true, transportOrigin: API.replace('https:', 'wss:'), probe: async () => {
    await ready(); const result = await checkMicrophone(); return { ...result, message: result.message?.replaceAll('Claude', 'this browser') };
  } });
  const saved = () => ({ draft: config, demo: false, voiceAvailable: true });
  const agent = mountRoseAgent(host, { saved: saved(), call, voiceFactory, setActive: active => { voiceActive = active; onBusy(active); } });
  const info = () => {
    agent.root.getElementById('budget-note').textContent = 'Your account draft · Publish separately';
    agent.root.getElementById('trial-info').textContent = 'Voice uses your existing Rose account and provider. Starting a call requests microphone permission. Previewing does not publish your agent.';
    const a = config.appearance || {}, orb = agent.root.getElementById('motion-orb').roseMotionOrb;
    if (orb) { orb.setColorMode(a.orbColorMode || 'single'); if (Array.isArray(a.orbPalette)) orb.setPalette(a.orbPalette); if (a.orbAnimation) orb.setAnimation(a.orbAnimation); }
    if (typeof a.glassOpacity === 'number') { const shell = agent.root.getElementById('companion'); shell.style.background = `color-mix(in srgb, ${a.backgroundColor || '#f5f5f7'} ${Math.round(Math.max(0, Math.min(1, a.glassOpacity)) * 100)}%, transparent)`; shell.style.backdropFilter = a.glassOpacity < 1 ? 'blur(16px)' : 'none'; }
  };
  info();
  return {
    isBusy: () => voiceActive || agent.isBusy(),
    showChat: () => agent.api.showChat(),
    update(next) {
      requireCurrent();
      if (JSON.stringify(next) === JSON.stringify(config)) return;
      config = structuredClone(next); generation++; chatId = null;
      if (voiceActive) void agent.stop();
      agent.update(saved()); info();
    },
    async dispose() { disposed = true; generation++; pending.forEach(c => c.abort()); pending.clear(); await agent.dispose(); },
  };
}

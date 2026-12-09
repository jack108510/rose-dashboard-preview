import '../vendor/rose-motion-orb.js';
import { mountRose2 } from './rose2.generated.mjs';
import { createRoseVoiceAdapter } from './rose2-voice.mjs';

const empty = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='1' height='1'/%3E";
const color = (value, fallback) => /^#[a-f\d]{6}$/i.test(value || '') ? value : fallback;

export function mountRoseAgent(host, { saved, call, setActive, report, voiceFactory = createRoseVoiceAdapter }) {
  const mounted = mountRose2(host), { api, root } = mounted;
  const find = id => root.getElementById(id);
  let record = saved, orb, disposed = false;
  const setState = state => { orb?.setState(state); host.dataset.state = state; };
  const voice = voiceFactory({ call, getSaved: () => record, setActive, setState, report });
  api.bind({
    onMessage: async ({ message }) => {
      setState('thinking');
      try { const answer = await call('test_rose', { question: message }); if (!answer.reply) throw Error('Rose returned no answer.'); return answer.reply; }
      finally { if (!disposed) setState('idle'); }
    },
    onCall: async options => {
      const result = await voice.start({ ...options, onEnd: api.endCall, onSoundBlocked: () => { find('sound').hidden = false; }, onFailure: message => {
        if (disposed) return;
        api.setStatus('Voice unavailable'); find('status').hidden = false; find('status').textContent = message;
      } });
      return result;
    },
  });
  find('sound').onclick = async () => { try { await voice.resume(); find('sound').hidden = true; } catch { find('status').hidden = false; find('status').textContent = 'Allow sound in your browser, then retry.'; } };
  const modeChanged = () => { if (find('companion').classList.contains('chat-mode')) find('sound').hidden = true; };
  host.addEventListener('rose2:modechange', modeChanged);
  const callEnded = () => { void voice.stop().catch(error => { find('status').hidden = false; find('status').textContent = error.message; }); setState('idle'); find('sound').hidden = true; find('idle-avatar').hidden = !record.draft?.appearance?.character; };
  host.addEventListener('rose2:callend', callEnded);
  // dispatchEvent works inside MCP sandboxes that block native form submission.
  const submit = () => find('chat-form').dispatchEvent(new Event('submit', { cancelable: true }));
  find('chat-send').onclick = event => { event.preventDefault(); submit(); };
  find('chat-input').onkeydown = event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); submit(); } };
  function update(next) {
    record = next;
    const a = record.draft?.appearance || {}, portrait = a.character;
    api.setCharacter({ name: a.assistantName || 'Rose', greeting: a.greetingMessage || 'How can I help?', imageUrl: portrait?.imageUrl || empty, imageDescription: portrait?.description || 'Rose animated orb' });
    find('idle-avatar').hidden = !portrait;
    const logo = find('branding-logo');
    logo.hidden = !a.avatarUrl;
    if (a.avatarUrl) logo.src = a.avatarUrl; else logo.removeAttribute('src');
    find('motion-orb').hidden = !!portrait;
    if (portrait) { orb?.destroy(); orb = null; }
    else if (!orb) { orb = new window.RoseMotionOrb(find('motion-orb'), { color: color(a.orbColor, color(a.brandPrimary, '#ff5722')), state: host.dataset.state || 'idle' }); find('motion-orb').roseMotionOrb = orb; }
    else orb.setColor(color(a.orbColor, color(a.brandPrimary, '#ff5722')));
    const mapping = { brandPrimary: '--rose-accent', buttonColor: '--rose-call-background', backgroundColor: '--rose-surface', textColor: '--rose-text' };
    for (const [key, property] of Object.entries(mapping)) { host.style.removeProperty(property); if (typeof a[key] === 'string' && CSS.supports('color', a[key])) host.style.setProperty(property, a[key]); }
    find('budget-note').textContent = record.demo ? 'Rose 2.0 · Temporary saved draft' : 'Rose 2.0 · Saved draft';
    find('trial-info').textContent = record.demo ? 'Click Call to start a two-minute voice test. Audio is sent to Rose’s voice provider; recording is disabled.' : 'Voice testing is available on your installed Rose. Chat tests this saved draft here.';
    // No logo becomes a replacement character: avatarUrl remains saved branding.
    host.dataset.standard = 'rose-2.0-motion-orb';
  }
  update(saved);
  return { update, root, api, stop: () => api.endCall(), isBusy: () => !!root.querySelector('.pending'),
    async dispose() { disposed = true; host.removeEventListener('rose2:modechange', modeChanged); host.removeEventListener('rose2:callend', callEnded); orb?.destroy(); await voice.stop(); await mounted.dispose(); } };
}

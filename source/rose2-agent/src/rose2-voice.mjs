import { ElevenTransport } from './eleven-transport.mjs';
import { checkMicrophone } from './microphone.mjs';

// Keeps the existing app-only broker, revision/ownership checks and bounded call.
export function createRoseVoiceAdapter({ call, getSaved, setActive = () => {}, setState = () => {}, report = () => {}, Transport = ElevenTransport, probe = checkMicrophone, allowAccount = false, transportOrigin = 'wss://api.elevenlabs.io' }) {
  let active;
  const release = async token => {
    if (!token?.config || token.released) return;
    token.released = true;
    await call('end_rose_voice', { call_id: token.config.callId });
  };
  async function stop() {
    const token = active;
    if (!token) return;
    active = null;
    clearTimeout(token.timer); cancelAnimationFrame(token.frame);
    setActive(false); setState('idle');
    await token.transport?.close();
    await release(token);
    report({ state: 'ended' });
  }
  return {
    stop,
    resume: () => active?.transport?.resumeAudioPlayback(),
    async start({ setStatus, onEnd, muted = false, onSoundBlocked = () => {}, onFailure = () => {} }) {
      if (active) throw Error('End the current voice call first.');
      const saved = getSaved();
      if ((!saved.demo && !allowAccount) || !saved.voiceAvailable) throw Error(saved.demo ? 'Rose’s voice service is not configured for this session.' : 'Voice testing is available on your installed Rose. Use Chat to test this draft here.');
      const token = {};
      active = token; setActive(true); setState('thinking');
      const isCurrent = () => active === token;
      try {
        setStatus('Checking microphone…');
        const checked = await probe();
        if (!isCurrent()) throw Error('Call cancelled.');
        if (checked.status !== 'ready') throw Error(checked.message);
        setStatus('Connecting to Rose…');
        token.config = await call('start_rose_voice', { expected_revision: saved.revision });
        if (!isCurrent()) { await release(token); throw Error('Call cancelled.'); }
        if (token.config.transport !== 'elevenlabs-websocket' || new URL(token.config.signedUrl).origin !== transportOrigin) throw Error('Unsupported Rose voice transport.');
        token.transport = new Transport({ ...token.config, muted });
        token.timer = setTimeout(() => { if (isCurrent()) void onEnd(); }, Math.min(token.config.maxDurationMs || 120000, 120000));
        await token.transport.connect({
          onConnected() { if (isCurrent()) setStatus('Connecting audio…'); },
          onCallReady(analyzer) {
            if (!isCurrent()) return;
            setStatus('Listening'); setState('listening');
            report({ state: 'connected', revision: saved.revision });
            void token.transport.resumeAudioPlayback().catch(onSoundBlocked);
            let lastSound = -Infinity;
            const animate = () => {
              if (!isCurrent()) return;
              if (analyzer?.calculateVolume() > 0.1) lastSound = performance.now();
              const speaking = performance.now() - lastSound < 500;
              setStatus(speaking ? 'Rose is speaking' : 'Listening', speaking);
              setState(speaking ? 'speaking' : 'listening');
              token.frame = requestAnimationFrame(animate);
            };
            token.frame = requestAnimationFrame(animate);
          },
          onDisconnected() { if (isCurrent()) void onEnd(); },
          onError(message) {
            if (!isCurrent()) return;
            report({ state: 'failed', message });
            // endCall restores the idle UI, so show the failure after cleanup.
            const showFailure = () => onFailure(message);
            void Promise.resolve(onEnd()).then(showFailure, showFailure);
          },
        });
        if (!isCurrent()) throw Error('Call ended before connecting.');
        return { end: stop, setMuted: value => { if (!isCurrent()) throw Error('The call has ended.'); return token.transport.setMuted(value); } };
      } catch (error) {
        if (isCurrent()) { try { await stop(); } catch {} report({ state: 'failed', message: error.message }); }
        throw error;
      }
    },
  };
}

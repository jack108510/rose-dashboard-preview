import { Conversation } from '@elevenlabs/client';

// Thin adapter so the existing Rose controls keep their cancellation lifecycle.
export class ElevenTransport {
  constructor(config, { ConversationImpl = Conversation } = {}) { this.config = config; this.closed = false; this.muted = !!config.muted; this.Conversation = ConversationImpl; }
  async connect(handlers) {
    const assets = new URL(this.config.workletBaseUrl);
    const session = await this.Conversation.startSession({ signedUrl: this.config.signedUrl, connectionType: 'websocket',
      dynamicVariables: this.config.dynamicVariables,
      workletPaths: {
        rawAudioProcessor: new URL('rawAudioProcessor.js', assets).href,
        audioConcatProcessor: new URL('audioConcatProcessor.js', assets).href,
      },
      libsampleratePath: new URL('libsamplerate.worklet.js', assets).href,
      // Pinned client 1.38.0 exposes the created input/connection here. Gate
      // queued PCM synchronously, before callbacks can transmit initial audio.
      onConversationCreated: session => {
        this.session = session;
        const send = session.connection.sendMessage.bind(session.connection);
        session.connection.sendMessage = message => {
          if (this.muted && Object.hasOwn(message, 'user_audio_chunk')) return;
          return send(message);
        };
      },
      onConnect: () => { if (!this.closed) handlers.onConnected(); },
      onDisconnect: () => { if (!this.closed) handlers.onDisconnected(); },
      onError: () => { if (!this.closed) handlers.onError('Rose’s voice connection failed. Check microphone access and try again.'); },
    });
    this.session = session;
    if (this.closed) { await session.endSession(); return; }
    await this.setMuted(this.muted);
    handlers.onCallReady({ calculateVolume: () => session.getOutputVolume() });
  }
  async resumeAudioPlayback() { await this.session?.setVolume({ volume: 1 }); }
  async setMuted(value) {
    if (typeof value !== 'boolean') throw new TypeError('Microphone mute must be true or false.');
    if (!this.session || this.closed) throw Error('The voice connection is not ready.');
    if (value) this.muted = true;
    // Await the actual input controller; setMicMuted() discards errors in this SDK.
    await this.session.input.setMuted(value);
    this.muted = value;
  }
  async close() { this.closed = true; await this.session?.endSession(); }
}

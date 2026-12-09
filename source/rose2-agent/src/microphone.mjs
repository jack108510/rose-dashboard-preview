// No audio is recorded or uploaded: acquire a stream only to establish whether
// this particular host iframe can use the microphone, then release every track.
export async function checkMicrophone({ mediaDevices = globalThis.navigator?.mediaDevices,
  policy = globalThis.document?.permissionsPolicy || globalThis.document?.featurePolicy } = {}) {
  if (policy?.allowsFeature && !policy.allowsFeature('microphone')) {
    return { status: 'blocked', message: 'Claude is blocking microphone access in this embedded preview.' };
  }
  if (!mediaDevices?.getUserMedia) return { status: 'unsupported', message: 'This preview has no microphone API.' };
  let stream;
  try {
    stream = await mediaDevices.getUserMedia({ audio: true, video: false });
    return { status: 'ready', message: 'Microphone works here. Rose’s live voice connection is the next step.' };
  } catch (error) {
    if (error.name === 'NotAllowedError' || error.name === 'SecurityError') return { status: 'denied', message: 'Microphone permission was denied or blocked. Allow it for Claude, then retry.' };
    if (error.name === 'NotFoundError') return { status: 'missing', message: 'No microphone was found on this device.' };
    return { status: 'failed', message: 'The microphone could not start. Check your device and retry.' };
  } finally { for (const track of stream?.getTracks() || []) track.stop(); }
}

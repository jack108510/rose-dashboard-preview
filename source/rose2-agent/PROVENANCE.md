# Rose 2.0 shared preview component

Copied from the deployed connector migration source `/Users/jackserver/rose-2-standard-connector` (0.1.22). The generated shell contains the approved saved Rose 2.0 interface, with cancellation-safe call controls. The procedural renderer comes from the saved Rose 2.0 motion-orb project. This copy adds dependency injection for the Workground account voice adapter; connector defaults are unchanged.

The Workground adapter uses existing authenticated account endpoints and locally served SDK 1.38.0 audio worklets. It does not create accounts or persisted preview agents and does not publish anything. Render-only switching is separate from existing draft saving. Third-party client/worklet source remains under the pinned ElevenLabs package MIT license; libsamplerate's license is included alongside that worklet.

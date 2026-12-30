# Noise suppression

Play the included noisy speech clip and switch between Original, Processed and
Removed at the same position. Listen for voice changes as well as background
noise. Try your own file, microphone or shared browser tab.

The sample menu offers fan noise and clicks, simulated café chatter, original
synthesized music and overlapping speech. Each uses the same opening phrases
so you can compare the results across environments.

The demo uses Katakit's `createMicrophoneSession`, `createMicrophoneStream`
and independent `processAudio` pipeline with RNNoise.
One in-memory `audioCompared` event holds each completed pair of aligned
signals. The difference and waveforms are derived locally. Changing sources
discards the comparison.

Speech: [Open Speech Repository](https://www.voiptroubleshooter.com/open_speech/).
See [AGENTS.md](AGENTS.md) for setup, capture ownership and verification.

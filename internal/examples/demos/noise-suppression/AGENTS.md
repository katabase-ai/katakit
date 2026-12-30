# Running noise suppression

[README](README.md) introduces the exercise. In a Katakit checkout, use Node
24+ and pnpm 11.9.0, run `pnpm install`, `pnpm build:pkgs`, then
`pnpm -F @katakit/demo-noise-suppression dev`. The editable package uses
workspace builds. Once promoted, the standalone copy path is
`examples/demos/noise-suppression`. Inside that copy run `pnpm install`,
`pnpm dev`, `pnpm test:ci` and `pnpm build`.

Serve over HTTPS or localhost. Keep the Vite isolation headers on the host.
Allow jsDelivr module downloads and WebAssembly compilation; the page loads
RNNoise on arrival. No audio is uploaded. The included speech is the first
10.4 seconds of [Open Speech Repository, list 1](https://www.voiptroubleshooter.com/open_speech/american/OSR_us_000_0010_8k.wav),
mixed with synthetic filtered pink noise, hum and clicks. `cafe.mp3` layers
offset, pitch-shifted speech from the same recording with synthesized clinks;
`voices.mp3` adds a second passage and `music.mp3` adds original synthesized
chords. Use short, browser-decodable audio or video files:
the whole file is decoded locally and only the first 30 seconds are compared.

`NoiseSuppression.tsx` owns one load or recording. Source changes abort the
prior operation and discard its result. `audio.ts` uses a Katakit microphone
session and accepts a tab opener. The standalone host uses its own tab worklet.
An embedding host can inject its media opener and own the input lease. Playback
closes on unmount or page exit. Live monitoring starts muted; use
headphones and share a different tab to avoid feedback. Raw audio can
include browser processing even when the microphone requests suppression off.

`comparison.ts` sends mono 48 kHz PCM through `processAudio` and retains both
branches. Each successfully drained comparison gets a fresh Katakit log.
The `audioCompared` event carries the source and the two sample buffers,
treated as immutable. Replaying the complete in-memory history reconstructs
the difference without running RNNoise. There is no persistence. Partial
capture, playback position, gain selection and preview are transient. All
waveforms use the same square-root peak scale. Subtraction can expose timing
or phase changes in speech; the result is not an isolated noise estimate.

Verify switching tracks mid-word without restarting, seeking, looping, local
file selection and retrying invalid files. Test permission denial, stopping
a share and leaving during capture in desktop Chrome. Confirm the browser
capture indicator turns off. Check keyboard selection and mobile widths.
`pnpm demos:copy-check noise-suppression` verifies the isolated build; tests
use controlled PCM and processors, so also check the default clip in a browser.

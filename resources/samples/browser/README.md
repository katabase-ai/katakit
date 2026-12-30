# Transcribe a streaming recording

Play a 65.6-second design meeting in your browser and watch Moonshine Tiny
recognize it locally. Listen for the selling price and the production cost.
Then open **Compare with the reference text** to see how the recognizer handled
the overlapping speakers. Only the audio goes to the recognizer.

## Run the recipe

Copy this directory into an empty folder outside the repository. With Node.js
24 and npm, run these commands in that folder:

```sh
npm install --no-save @katakit/transcription@0.3.0 vite@6.4.6
npx vite build
npx vite preview
```

Open the localhost address Vite prints. Click **Play and transcribe**.
The first run downloads the Moonshine runtime and model. No microphone,
account, API key or file upload is required. Final lines appear above a
changing draft. **Stop** cancels even during startup and can discard unfinished
speech. Play again to start a fresh session. The page stores nothing on reload.

## Connect your own player

`main.js` starts a new Moonshine session and resumes Web Audio from the button
click. After the model is ready, the browser streams `audio.mp3` at normal speed.
The audio graph mixes to mono at 16 kHz. `pcm.js` passes the sound through to
the speakers and sends copies of the uncompressed samples (PCM) to the page
in 80 ms blocks. The page submits them in order with `addAudioChunk`. If two
seconds of submissions back up, playback pauses while the recognizer catches up.

After playback ends the graph supplies two seconds of silence to let the
recognizer finish, then the page waits for pending submissions before aborting
the worker and closing Web Audio. The adapter has no guaranteed final flush.
Buffering stalls can introduce silence on the recognition clock, so compare
wording rather than assuming that model times equal reference cue times.
Use the `segment` callback to send final lines to your own application.

Change `base` in `main.js` to another published recording directory, keeping
the revision and trailing slash. For a local media copy, extract the
[AMI bundle](https://katakit-samples.katabase.com/ami-design-kickoff/1/ami-design-kickoff-1.zip?download=1)
into `public/` so `public/ami-design-kickoff-1/audio.mp3` exists. Set
`base` to `new URL('/ami-design-kickoff-1/', location.href)` and rebuild.
This serves the recording locally; the model and runtime still need network
access on first use.

For deployment, serve `dist/` over HTTPS with the isolation headers in
`vite.config.mjs`. A separate recording host must permit anonymous cross-origin
reads. Allow the Moonshine worker, jsDelivr runtime and model downloads in your
site's security policy.

Recording and manual annotations: [AMI Meeting Corpus](https://groups.inf.ed.ac.uk/ami/corpus/),
ES2002a, Mix-Headset and Corner, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
Katakit trimmed the recording, adjusted gain, limited peaks, encoded the media
and regrouped the reference timings. Keep the [manifest](https://katakit-samples.katabase.com/ami-design-kickoff/1/sample.json)
with redistributed copies.

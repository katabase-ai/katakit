# Using sample data

Use a short recording to try a demo or test your own application, then compare
the recognized words with its reference transcript. Start with
[Recordings](recordings.md) and choose a passage that fits your task: a single
speaker for following a speech, or a conversation for following speaker turns.

Previewing a recording only plays the media. It does not start recognition or
send audio into a demo. [Video links](video-links.md) open another site's
player; they are not directly usable audio inputs.

## Try a recording

Open **Sample data**. A **candidate** is under consideration. **Prepared**
means the files have been made; **published** means they are available for
distribution. **Retired** entries are kept for context. The first recordings
are still candidates. Once an excerpt is published, check its available actions:

- **Preview** plays media in your browser. You can listen without running a
  recognizer or sending words to a demo.
- **Use in demo** appears only when the host supports the excerpt as input.
  It selects a demo. Start recognition there to process the audio at normal
  speed. Check the demo's privacy notice: cloud-assisted features can send
  recognized text to a model service.
- **Download** links identify the files available for that revision. Keep
  the credit, source link, licence and modification notes with any copy.
  Check the terms for the recording and text separately before redistribution.

If a demo offers only microphone input, opening a watch link or playing a
preview won't connect it to the demo. **View prepared results** in a demo
shows an existing example of the output. To evaluate recognition, compare
fresh output against the reference after the run.

One recording can have several excerpts. Each is an uninterrupted passage with
its own ID, revision and matching reference text. Keep that revision with your
test results so you can repeat the same test.

## Use it in your application

Use a downloaded audio file or extract it from a published bundle. Serve the
file from your application during development. For hosted media, keep the
base URL configurable and pin the file path to a specific revision. Check
the published byte count and checksum before using the file in a test.

This browser example accepts a directory URL ending in `/` and a relative
audio path supplied by your application. It decodes a short file to mono
PCM (uncompressed audio samples) and connects a recognizer. It needs no
microphone, gallery code or reference transcript.

```ts
import { moonshine } from '@katakit/transcription/adapters/moonshine';

async function openSample(base: URL, path: string, signal: AbortSignal) {
  const response = await fetch(new URL(path, base), { signal });
  if (!response.ok) throw new Error(`Audio request failed: ${response.status}`);
  const decoder = new OfflineAudioContext(1, 1, 16000);
  const audio = await decoder.decodeAudioData(await response.arrayBuffer());
  signal.throwIfAborted();
  const mono = new Float32Array(audio.length);
  for (let channel = 0; channel < audio.numberOfChannels; channel++) {
    const data = audio.getChannelData(channel);
    for (let i = 0; i < mono.length; i++) mono[i] += data[i] / audio.numberOfChannels;
  }

  const session = moonshine({ arch: 'small' }).create();
  session.emitter.on('segment', ({ text }) => console.log(text));
  session.emitter.on('error', ({ error }) => console.error(error));
  const recognizer = await session.start(signal);
  return async (fromFrame: number, toFrame: number) => {
    signal.throwIfAborted();
    await recognizer.addAudioChunk(mono.slice(fromFrame, toFrame), audio.sampleRate);
  };
}
```

Pass an `AbortController`'s signal to `openSample`. The returned function
submits a range of decoded frames. Drive it from your player's elapsed
media time: at 16,000 frames per second, the first 100 ms correspond to
`await submit(0, 1600)` if you named the function `submit`. Await each
submission, continue from the previous end frame and send any remaining
frames at the end. Pause submissions while playback is paused. The example
leaves playback, scheduling and error recovery to your application.

Allow time for final segments to arrive before aborting the controller and
releasing the player. Submission acknowledges delivery; cancellation can
discard unfinished speech. See [TranscriberAdapter](../reference/transcription/transcriber-adapter.md)
for session ownership. [Moonshine](../reference/transcription/moonshine.md)
recognizes English locally and downloads its runtime and model on first use.
Use HTTPS or localhost with cross-origin isolation. A separate media host
must allow the application's origin to fetch the file.

## Compare the transcript

Use the reference for the **same revision**. Plain text helps check wording.
Where available, timed segments or captions locate speech relative to the
start of the excerpt. A cue at zero starts at the cut, even if the original
recording has a long introduction. Add the original cut offset only when
looking up the passage in the source. Speakers may overlap, and a timed
sentence gives no exact timestamp for an individual word.

Check how the reference was edited and aligned before treating differences
as recognition errors. Save the model name and settings with your results.
Keep the reference separate from the recognizer and the application's event log.

For examples of what an application can do with recognized speech, explore the
[transcription](https://github.com/katabase-ai/katakit/tree/main/examples/demos/transcription),
[structured notes](https://github.com/katabase-ai/katakit/tree/main/examples/demos/notes)
and [list extraction](https://github.com/katabase-ai/katakit/tree/main/examples/demos/list-extraction)
demos. Each demo documents its own inputs and model requirements.

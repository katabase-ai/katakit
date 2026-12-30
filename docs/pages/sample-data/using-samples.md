---
documentationMaturity:
  level: reviewed
---

# Using sample data

## Why we provide sample data

Sample data gives you a quick way to try Katakit and a consistent set of inputs
for building and testing your own applications. You can explore the demos
without recording yourself, then reuse the same material to compare results
as you change models, prompts or application logic.

The collection includes speeches, meetings and dialogue, with different
speaking styles and challenges such as overlapping voices, interruptions and
background noise. Our prepared recordings include reference transcripts to
help you examine what recognition captured or missed and how that affects
your application’s results.

Start with [Recordings](recordings.md) and choose a passage that fits your task: a single
speaker for following a speech, or a conversation for following speaker turns.

Previewing a recording only plays the media. It does not start recognition or
send audio into a demo. [Video links](video-links.md) open another site's
player; they are not directly usable audio inputs.

## Try a recording

Open [“is that wholesale or retail?”](recordings/ami-design-kickoff.md) and select
**Play audio** or **Play video**. Listen for what the team
knows about the price and what remains uncertain. Compare your notes with
the [reference text](https://katakit-samples.katabase.com/ami-design-kickoff/1/reference.txt).

Use the links on each recording page to play or download the excerpt:

- **Play audio** and, where available, **Play video** open media in your browser. You can listen without running a
  recognizer or sending words to a demo.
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

Give the browser the published media URL directly. This player streams the
65.6-second AMI excerpt as you listen. The browser handles buffering and
seeking; you can start playback without saving or uploading a file.

```html
<audio
  controls
  preload="metadata"
  crossorigin="anonymous"
  src="https://katakit-samples.katabase.com/ami-design-kickoff/1/audio.mp3"
></audio>
```

For video, use `video.mp4` from the same directory and add `captions.vtt`
as a captions track. Keep the base URL configurable and pin the revision
(`1` here). The [manifest](https://katakit-samples.katabase.com/ami-design-kickoff/1/sample.json)
lists the files, byte counts, SHA-256 checksums and original cut offsets.
The player alone does no recognition. To transcribe as you listen, feed
the actual decoded audio samples to your recognizer at playback speed.

### Transcribe during playback

Copy the [browser recipe](https://github.com/katabase-ai/katakit/tree/main/resources/samples/browser)
into an empty directory and follow its README. Click **Play and transcribe**.
The first run downloads Moonshine Tiny. It recognizes English locally and
doesn't request microphone access. Once you see a final line, click **Stop**,
then play again to start a fresh session. Open **Compare with the reference
text** separately to check the wording.

The browser streams the recording. A Web Audio worklet sends the same sound
to the speakers and, in 80 ms blocks, to `addAudioChunk` as mono PCM. Change
`base` in `main.js` to use a different recording directory or an extracted
bundle. Keep the trailing slash and use the recording and reference from the
same revision. Stop cancels unfinished speech. At the end of the recording
the recipe allows time for final lines before releasing the recognizer.

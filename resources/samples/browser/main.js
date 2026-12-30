import { moonshine } from '@katakit/transcription/adapters/moonshine';

// Keep the trailing slash. A directory served by this app also works.
const base = new URL('https://katakit-samples.katabase.com/ami-design-kickoff/1/', location.href);
const play = document.querySelector('#play');
const stop = document.querySelector('#stop');
const status = document.querySelector('#status');
const lines = document.querySelector('#lines');
const draft = document.querySelector('#draft');
document.querySelector('#reference').href = new URL('reference.txt', base);
document.querySelector('#credit').href = new URL('sample.json', base);

play.onclick = async () => {
  play.disabled = true;
  stop.disabled = false;
  lines.replaceChildren();
  draft.textContent = '';
  status.textContent = 'Loading Moonshine Tiny…';

  const controller = new AbortController();
  const { signal } = controller;
  const audio = new Audio();
  const session = moonshine({ arch: 'tiny' }).create();
  let context;
  let tap;
  let pending = Promise.resolve();
  let queued = 0;
  let tail;
  let catchingUp = false;

  const close = async message => {
    if (signal.aborted) return;
    controller.abort();
    stop.disabled = true;
    stop.onclick = null;
    audio.onended = audio.onerror = null;
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
    tap?.port.close();
    tap?.disconnect();
    if (context) await context.close();
    draft.textContent = '';
    status.textContent = message;
    play.disabled = false;
  };

  const cancel = () => close('Stopped. Unfinished speech may be lost.');
  const fail = error => close(`Recognition stopped: ${error.message ?? error}`);
  stop.onclick = cancel;
  window.addEventListener('pagehide', cancel, { signal });
  session.emitter.on('error', ({ error }) => fail(error));
  session.emitter.on('provisionalSegment', ({ text }) => {
    draft.textContent = text;
  });
  session.emitter.on('segment', ({ text }) => {
    draft.textContent = '';
    const line = document.createElement('p');
    line.textContent = text;
    lines.append(line);
  });

  try {
    if (!crossOriginIsolated)
      throw new Error('Serve the page with the isolation headers in vite.config.mjs.');
    context = new AudioContext({ sampleRate: 16000 });
    const [recognizer] = await Promise.all([
      session.start(signal),
      context.resume(),
      context.audioWorklet.addModule(new URL('./pcm.js', import.meta.url)),
    ]);
    signal.throwIfAborted();

    audio.crossOrigin = 'anonymous';
    audio.onerror = () => fail(new Error('Cannot play audio.mp3. Check the URL and CORS.'));
    audio.onended = () => {
      // Keep the graph running briefly: silence lets Moonshine finish a line.
      status.textContent = 'Finishing recognition…';
      tail = context.sampleRate * 2;
    };
    tap = new AudioWorkletNode(context, 'playback-pcm', {
      channelCount: 1,
      channelCountMode: 'explicit',
      outputChannelCount: [1],
    });
    tap.onprocessorerror = () => fail(new Error('PCM processing failed.'));
    // Preserve order and bound the backlog. Submission is not a final transcript.
    const submit = async (previous, data) => {
      try {
        await previous;
        if (!signal.aborted) await recognizer.addAudioChunk(data, context.sampleRate);
      } catch (error) {
        await fail(error);
      } finally {
        queued--;
      }
    };
    tap.port.onmessage = async ({ data }) => {
      if (signal.aborted) return;
      queued++;
      pending = submit(pending, data);
      if (queued >= 25 && !catchingUp && !audio.paused && tail === undefined) {
        // Pause both clocks so a slow model doesn't lose speech or queue silence.
        catchingUp = true;
        status.textContent = 'Waiting for recognition to catch up…';
        audio.pause();
        try {
          await context.suspend();
          await pending;
          signal.throwIfAborted();
          await context.resume();
          signal.throwIfAborted();
          await audio.play();
          if (!signal.aborted) status.textContent = 'Playing and transcribing…';
        } catch (error) {
          await fail(error);
        } finally {
          catchingUp = false;
        }
      }
      if (tail !== undefined && (tail -= data.length) <= 0) {
        tap.port.onmessage = null;
        await pending;
        await close('Finished.');
      }
    };
    const source = context.createMediaElementSource(audio);
    audio.src = new URL('audio.mp3', base).href;
    source.connect(tap).connect(context.destination);
    status.textContent = 'Buffering…';
    await audio.play();
    if (!signal.aborted) status.textContent = 'Playing and transcribing…';
  } catch (error) {
    await fail(error);
  }
};

# gestureRecognizer

`gestureRecognizer()` from `@katakit/transcription/adapters/mediapipe`
recognizes seven static hand gestures: `Closed_Fist`, `Open_Palm`,
`Pointing_Up`, `Thumb_Down`, `Thumb_Up`, `Victory`, and `ILoveYou`.
The model tracks one hand. Motions such as waving require application logic
that compares results over time.

## Read camera frames

Call this from a user action with a stop button. The application owns the
[camera](create-camera-stream.md) and the recognition session separately.

```ts
import { gestureRecognizer } from '@katakit/transcription/adapters/mediapipe';
import { createCameraStream } from '@katakit/transcription/browser';

async function recognize(stopButton: HTMLButtonElement) {
  const controller = new AbortController();
  const camera = await createCameraStream();
  const session = gestureRecognizer().create();
  session.emitter.on('result', ({ gestures, timestampMs }) => {
    const top = gestures[0]?.[0];
    console.log(timestampMs, top?.categoryName ?? 'No hand', top?.score);
  });

  stopButton.onclick = () => controller.abort();
  controller.signal.addEventListener('abort', camera.stop, { once: true });
  try {
    const started = await session.start(controller.signal);
    const reader = camera.getStream().getReader();
    while (true) {
      const { done, value: frame } = await reader.read();
      if (done) break;
      await started.addVideoFrame(frame);
    }
  } catch (error) {
    if (error !== controller.signal.reason) throw error;
  } finally {
    controller.abort();
    stopButton.onclick = null;
  }
}
```

`addVideoFrame` takes ownership of the frame, including on failure. Await it
before reading again so the camera skips frames while the model is busy.
For other video sources, supply frames with increasing microsecond timestamps.

Each successful call emits one `result` before resolving. `timestampMs` is
the frame timestamp in milliseconds. `gestures[0]` and `handedness[0]` hold
categories with `categoryName` and `score`. `landmarks[0]` and
`worldLandmarks[0]` hold 21 points each in normalized image coordinates and
world coordinates (meters). An unrecognized hand returns `None`; no hand
produces empty arrays. A held gesture can appear in many consecutive results.

`start` and `addVideoFrame` reject on failure or cancellation. A worker
crash also emits `error` with `{ error }`. Aborting terminates the worker;
the example also stops the camera because it owns the capture handle.

## Browser and hosting requirements

Use HTTPS or localhost with module workers, transferable `VideoFrame` objects,
`OffscreenCanvas`, WebGL 2, and WebAssembly. Inference runs locally on the CPU.
First use requires network access. The inline worker loads the
[MediaPipe Tasks Vision 1.5.0 SDK](https://www.npmjs.com/package/@mediapipe/tasks-vision/v/1.5.0)
and compatible WASM from jsDelivr and the 8.37 MB
[Gesture Recognizer model](https://huggingface.co/litert-community/MediaPipe-GestureRecognizer)
from Google Cloud Storage. Both are licensed under Apache 2.0.

Cross-origin isolation is optional. If you set a content security policy,
allow `blob:` workers, module scripts from `https://cdn.jsdelivr.net`,
WebAssembly compilation, and fetches from `https://cdn.jsdelivr.net` and
`https://storage.googleapis.com`.

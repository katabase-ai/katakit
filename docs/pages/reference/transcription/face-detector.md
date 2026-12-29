# faceDetector

`faceDetector()` from `@katakit/transcription/adapters/mediapipe` locates
faces in camera frames using short-range BlazeFace. Use it to count faces
or draw a box around each one. The detector does not identify people or
track their identities across frames.

## Read camera frames

Start from a user action. This example owns the [camera](create-camera-stream.md)
and stops it when the session ends.

```ts
import { faceDetector } from '@katakit/transcription/adapters/mediapipe';
import { createCameraStream } from '@katakit/transcription/browser';

async function detectFaces(stopButton: HTMLButtonElement) {
  const camera = await createCameraStream();
  const controller = new AbortController();
  const session = faceDetector().create();
  session.emitter.on('result', ({ detections, timestampMs }) => {
    console.log(timestampMs, detections.length);
    for (const face of detections) {
      console.log(face.boundingBox, face.categories[0]?.score, face.keypoints);
    }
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

`addVideoFrame` takes ownership of the frame and closes it. Await each call
before reading again. Each successful call emits one `result` with the frame
timestamp in milliseconds and a `detections` array. The array is empty when
no face is visible.

- `boundingBox` gives the top-left `originX` and `originY`, `width` and
  `height` in pixels when available.
- `categories[0]?.score` gives the detection confidence.
- `keypoints` contains the right eye, left eye, nose tip, mouth center,
  right ear and left ear, in that order. Multiply `x` by the frame width and
  `y` by its height to get pixel coordinates.

`start` and `addVideoFrame` reject on failure or cancellation. A worker
crash also emits `error` with `{ error }`. Aborting terminates this worker.
When sharing a camera with another model, use a separate `getStream()` reader
and cancel that reader to leave the other model running.

## Browser and hosting requirements

The detector uses the same [browser features and hosting policy](gesture-recognizer.md#browser-and-hosting-requirements)
as the gesture recognizer. On first use it downloads MediaPipe Tasks Vision
1.5.0 and WASM from jsDelivr and the 230 kB
[BlazeFace short-range model](https://huggingface.co/litert-community/MediaPipe-FaceDetector-BlazeFace-Short-Range)
from Google Cloud Storage. Both are licensed under Apache 2.0. Inference
runs locally in a dedicated worker.

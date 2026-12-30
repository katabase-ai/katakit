# poseLandmarker

`poseLandmarker()` from `@katakit/transcription/adapters/mediapipe` tracks
33 body landmarks for one person at a time. Use the image coordinates to
draw points over the camera feed or the 3D coordinates to estimate how far
apart two joints are.

## Track the left wrist

Call this function from a user action. The example owns the
[camera](create-camera-stream.md) and stops it when the session ends.

```ts
import { poseLandmarker } from '@katakit/transcription/adapters/mediapipe';
import { createCameraStream } from '@katakit/transcription/browser';

async function trackWrist(stopButton: HTMLButtonElement) {
  const camera = await createCameraStream();
  const controller = new AbortController();
  const session = poseLandmarker().create();
  session.emitter.on('result', ({ landmarks, timestampMs }) => {
    const wrist = landmarks[0]?.[15];
    if (wrist && wrist.visibility >= 0.5) {
      console.log(timestampMs, wrist.x, wrist.y);
    } else {
      console.log(timestampMs, 'Left wrist out of view');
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
before reading again so the camera skips frames while the model is busy.
For other sources, submit frames with increasing microsecond timestamps.

## Read the result

Each successful call emits one `result` before resolving. `timestampMs` is
the frame timestamp in milliseconds. Both arrays are empty when the model
finds no pose. Otherwise, each contains one array in the same
[landmark order](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker#pose_landmarker_model).

- `landmarks[0]` gives image coordinates. Multiply `x` by the frame width
  and `y` by its height for pixels. `z` estimates depth relative to the hips;
  smaller values are closer to the camera.
- `worldLandmarks[0]` gives estimated `x`, `y`, and `z` in meters, with the
  origin midway between the hips.

Each point includes `visibility`, the estimated likelihood that the point
is visible. The optional `presence` score estimates whether it is in the
frame. Segmentation masks are disabled.

`start` and `addVideoFrame` reject on failure or cancellation. A worker
crash also emits `error` with `{ error }`. Aborting terminates the worker.
If another model shares the camera, cancel just the pose reader and abort
its session so the other model keeps receiving frames.

## Browser and hosting requirements

Use the same [browser features and hosting policy](gesture-recognizer.md#browser-and-hosting-requirements)
as the gesture recognizer. On first use the worker downloads MediaPipe
Tasks Vision 1.5.0 and WASM from jsDelivr and the 5.78 MB
[Pose Landmarker Lite model](https://huggingface.co/litert-community/MediaPipe-PoseLandmarker-Lite)
from Google Cloud Storage. Both are licensed under Apache 2.0. Inference
runs locally on the CPU.

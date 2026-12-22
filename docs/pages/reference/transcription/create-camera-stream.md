# createCameraStream

`createCameraStream()` requests camera access only. Call it from a user
action on HTTPS or localhost in a browser with `requestVideoFrameCallback`
and `VideoFrame` support.

Call `getStream()` once per model. Each read waits for a fresh frame, so a
slow model skips frames while it processes the previous one. Each reader
owns its frames and must close them after use. When you pass a frame to
[`gestureRecognizer`](gesture-recognizer.md), [`faceDetector`](face-detector.md),
or [`poseLandmarker`](pose-landmarker.md), the adapter takes ownership and
closes it for you.

If you process frames directly, close each one in a `finally` block. This
example draws the camera feed onto a canvas:

```ts
import { createCameraStream } from '@katakit/transcription/browser';

const camera = await createCameraStream();
stopButton.onclick = camera.stop;
const reader = camera.getStream().getReader();
const context = canvas.getContext('2d')!;

try {
  while (true) {
    const { done, value: frame } = await reader.read();
    if (done) break;
    try {
      context.drawImage(frame, 0, 0, canvas.width, canvas.height);
    } finally {
      frame.close();
    }
  }
} finally {
  camera.stop();
}
```

The application supplies the canvas and stop button. `reader.cancel()` ends
one subscription. `camera.stop()` releases the camera and closes all streams.

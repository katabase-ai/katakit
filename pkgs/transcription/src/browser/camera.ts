/**
 * Opens the camera for video processing. Call `getStream()` once per consumer.
 * Each read waits for a fresh frame, which the consumer must close after use.
 * Call `stop()` to release the camera and close all streams.
 */
export const createCameraStream = async () => {
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  const camera = await navigator.mediaDevices.getUserMedia({ video: true });
  const track = camera.getVideoTracks()[0]!;
  video.srcObject = camera;

  const readers = new Set<() => void>();
  const stop = () => {
    if (!video.srcObject) return;
    track.onended = null;
    track.stop();
    video.srcObject = null;
    for (const close of readers) close();
  };

  track.onended = stop;
  try {
    await video.play();
  } catch (error) {
    stop();
    throw error;
  }

  const getStream = () => {
    let request: number | undefined;
    let close: () => void;
    const cancel = () => {
      if (request !== undefined) video.cancelVideoFrameCallback(request);
      readers.delete(close);
    };

    return new ReadableStream<VideoFrame>(
      {
        start(controller) {
          if (!video.srcObject) return controller.close();
          close = () => {
            cancel();
            controller.close();
          };
          readers.add(close);
        },
        pull(controller) {
          if (request !== undefined) return;
          request = video.requestVideoFrameCallback((_, { mediaTime }) => {
            request = undefined;
            const timestamp = Math.round(mediaTime * 1_000_000);
            controller.enqueue(new VideoFrame(video, { timestamp }));
          });
        },
        cancel,
      },
      // Only request a frame when the consumer is ready to process it.
      { highWaterMark: 0 }
    );
  };

  return { getStream, stop };
};

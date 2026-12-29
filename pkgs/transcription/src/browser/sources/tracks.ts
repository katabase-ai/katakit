import { browserInput } from '../audioStream';

export const trackInput = (request: () => Promise<MediaStream>, missingAudio: string) => {
  return browserInput(async (signal, end) => {
    const stream = await request();
    const release = () => {
      for (const track of stream.getTracks()) {
        track.onended = null;
        track.stop();
      }
    };
    if (signal.aborted) {
      release();
      throw signal.reason;
    }
    signal.addEventListener('abort', release, { once: true });
    if (!stream.getAudioTracks().length) throw new Error(missingAudio);
    for (const track of stream.getTracks()) track.onended = () => end();
    return {
      connect(context) {
        if (stream.getAudioTracks().every(track => track.readyState === 'ended'))
          throw new Error('Audio sharing ended. Start capture again.');
        return context.createMediaStreamSource(stream);
      },
    };
  });
};

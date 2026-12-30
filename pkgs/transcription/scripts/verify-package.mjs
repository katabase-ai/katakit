import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const root = dirname(import.meta.dirname);
const fixture = await mkdtemp(join(tmpdir(), 'transcription-package-'));
const modules = join(fixture, 'node_modules');
const directory = join(modules, '@katakit/transcription');
const options = { cwd: fixture, stdio: 'inherit' };
try {
  const manifest = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
  const pack = ['pack', '--pack-destination', fixture];
  if (process.env.npm_execpath) {
    execFileSync(process.execPath, [process.env.npm_execpath, ...pack], { cwd: root });
  } else {
    execFileSync('pnpm', pack, { cwd: root });
  }
  await mkdir(directory, { recursive: true });
  const archive = `katakit-transcription-${manifest.version}.tgz`;
  execFileSync('tar', ['-xf', archive, '-C', directory, '--strip-components=1'], options);
  const packed = JSON.parse(await readFile(join(directory, 'package.json'), 'utf8'));
  assert.deepEqual(Object.keys(packed.exports).toSorted(), [
    '.',
    './adapters/mediapipe',
    './adapters/moonshine',
    './adapters/vosk',
    './audio',
    './browser',
    './react',
  ]);
  for (const entry of Object.values(packed.exports)) assert.ok(!('source' in entry));

  // Node supplies AbortSignal for the base consumer without enabling the DOM library.
  const require = createRequire(import.meta.url);
  await mkdir(join(modules, '@types'));
  await symlink(
    dirname(require.resolve('@types/node/package.json')),
    join(modules, '@types/node'),
    'junction'
  );
  for (const name of [...Object.keys(packed.dependencies), 'react', '@types/react']) {
    await symlink(
      await realpath(join(root, 'node_modules', name)),
      join(modules, name),
      'junction'
    );
  }
  await writeFile(join(fixture, 'package.json'), '{"type":"module"}');
  await writeFile(
    join(fixture, 'smoke.mjs'),
    `
    import assert from 'node:assert/strict';
    import '@katakit/transcription';
    import { createMicrophoneSession, createMicrophoneStream, createCameraStream } from '@katakit/transcription/browser';
    import { processAudio, rnnoise } from '@katakit/transcription/audio';
    const processed = await processAudio({ sampleRate: 48000, getStream: () => new ReadableStream({
      start(c) { c.enqueue(Float32Array.of(0.5)); c.close(); }
    }) }, []);
    assert.equal((await processed.getStream().getReader().read()).value[0], 0.5);
    await processed.done;
    assert.equal(typeof rnnoise().create, 'function');
    import { faceDetector, gestureRecognizer, poseLandmarker } from '@katakit/transcription/adapters/mediapipe';
    import { moonshine } from '@katakit/transcription/adapters/moonshine';
    import { vosk } from '@katakit/transcription/adapters/vosk';
    import { useMicrophone, useMicrophoneLevel, useTranscriber } from '@katakit/transcription/react';
    assert.equal(typeof gestureRecognizer().create().start, 'function');
    assert.equal(typeof faceDetector().create().start, 'function');
    assert.equal(typeof poseLandmarker().create().start, 'function');
    assert.equal(new Set([faceDetector().key, gestureRecognizer().key, poseLandmarker().key]).size, 3);
    assert.equal(typeof moonshine({ arch: 'small' }).create().start, 'function');
    assert.equal(typeof vosk().create().start, 'function');
    for (const fn of [createMicrophoneSession, createMicrophoneStream, createCameraStream, useMicrophone, useMicrophoneLevel, useTranscriber])
      assert.equal(typeof fn, 'function');
  `
  );
  execFileSync(process.execPath, ['--conditions=source', 'smoke.mjs'], options);
  await writeFile(
    join(fixture, 'base.ts'),
    `
    import type { TranscriberAdapter, TranscriberEvents } from '@katakit/transcription';
    declare const adapter: TranscriberAdapter<TranscriberEvents>;
    await adapter.create().start(new AbortController().signal);
  `
  );
  await writeFile(
    join(fixture, 'browser.ts'),
    `
    import { createMicrophoneSession, createMicrophoneStream, createCameraStream } from '@katakit/transcription/browser';
    import {
      faceDetector, gestureRecognizer, poseLandmarker,
      type FaceDetectorEvents, type GestureRecognizerEvents, type PoseLandmarkerEvents,
    } from '@katakit/transcription/adapters/mediapipe';
    import { moonshine } from '@katakit/transcription/adapters/moonshine';
    import { vosk } from '@katakit/transcription/adapters/vosk';
    import { useProcessedAudio, useTranscriber } from '@katakit/transcription/react';
    import { processAudio, rnnoise, type AudioProcessor, type AudioSource } from '@katakit/transcription/audio';
    const processors: AudioProcessor[] = [rnnoise()];
    const source: AudioSource = await createMicrophoneStream({ noiseSuppression: false });
    const clean = await processAudio(source, processors);
    const branch = useProcessedAudio(source, processors);
    useTranscriber({ adapter: vosk(), input: branch, sampleRate: branch.sampleRate });
    await clean.stop();
    const camera = await createCameraStream();
    const frames: ReadableStream<VideoFrame> = camera.getStream();
    const gestures = gestureRecognizer().create();
    gestures.emitter.on('result', (result: GestureRecognizerEvents['result']) => {
      result.gestures[0]?.[0]?.categoryName.toUpperCase();
      result.landmarks[0]?.[0]?.x.toFixed();
      result.timestampMs.toFixed();
    });
    const controller = new AbortController();
    const recognizer = await gestures.start(controller.signal);
    const frame = await frames.getReader().read();
    if (!frame.done) await recognizer.addVideoFrame(frame.value);
    // @ts-expect-error Camera input requires a VideoFrame.
    await recognizer.addVideoFrame(new Float32Array(10));
    const faces = faceDetector().create();
    faces.emitter.on('result', (result: FaceDetectorEvents['result']) => {
      result.detections[0]?.boundingBox?.originX.toFixed();
      result.detections[0]?.categories[0]?.score.toFixed();
      result.detections[0]?.keypoints[0]?.y.toFixed();
      result.timestampMs.toFixed();
      // @ts-expect-error A face detection result has no hand gestures.
      result.gestures;
    });
    const detector = await faces.start(controller.signal);
    const next = await camera.getStream().getReader().read();
    if (!next.done) await detector.addVideoFrame(next.value);
    const poses = poseLandmarker().create();
    poses.emitter.on('result', (result: PoseLandmarkerEvents['result']) => {
      result.timestampMs.toFixed();
      result.landmarks[0]?.[15]?.visibility.toFixed();
      result.landmarks[0]?.[15]?.presence?.toFixed();
      result.worldLandmarks[0]?.[15]?.z.toFixed();
      // @ts-expect-error Pose results contain landmarks only.
      result.segmentationMasks;
    });
    const landmarker = await poses.start(controller.signal);
    const poseFrame = await camera.getStream().getReader().read();
    if (!poseFrame.done) await landmarker.addVideoFrame(poseFrame.value);
    controller.abort();
    camera.stop();
    const session = createMicrophoneSession(createMicrophoneStream);
    const input = await session.enable();
    if (!input) throw new Error('Capture cancelled');
    await session.disable();
    const { emitter } = useTranscriber({ adapter: moonshine({ arch: 'small', turnSilenceMs: 500 }), input, sampleRate: input.sampleRate });
    emitter?.on('segment', ({ text }) => text.toUpperCase());
    emitter?.on('turnEnd', () => {});
    const speech = useTranscriber({ adapter: vosk({ turnSilenceMs: 500 }), input, sampleRate: input.sampleRate });
    speech.emitter?.on('turnEnd', () => {});
    speech.emitter?.on('segment', ({ text, startMs, endMs }) => [text.toUpperCase(), endMs - startMs]);
    // @ts-expect-error The model is fixed.
    vosk({ modelUrl: 'other.tar.gz' });
  `
  );
  const tsc = join(dirname(require.resolve('typescript/package.json')), 'bin/tsc');
  for (const [file, libs, types] of [
    ['base.ts', 'es2022', 'node'],
    ['browser.ts', 'es2022,dom', 'react'],
  ]) {
    for (const [resolution, module] of [
      ['bundler', 'esnext'],
      ['nodenext', 'nodenext'],
    ]) {
      execFileSync(
        process.execPath,
        [
          tsc,
          '--ignoreConfig',
          '--noEmit',
          '--strict',
          '--target',
          'es2022',
          '--lib',
          libs,
          '--types',
          types,
          '--moduleResolution',
          resolution,
          '--module',
          module,
          file,
        ],
        options
      );
    }
  }
  console.log('Verified packed entry points and their consumer types.');
} finally {
  await rm(fixture, { recursive: true, force: true });
}

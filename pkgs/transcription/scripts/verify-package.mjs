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
    './adapters/moonshine',
    './browser',
    './react',
  ]);
  for (const entry of Object.values(packed.exports)) assert.ok(!('source' in entry));

  // Model a TypeScript consumer with the runtime dependencies, React peer, and React types.
  await mkdir(join(modules, '@types'));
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
    import { createMicrophoneStream } from '@katakit/transcription/browser';
    import { moonshine } from '@katakit/transcription/adapters/moonshine';
    import { useMicrophone, useMicrophoneLevel, useTranscriber } from '@katakit/transcription/react';
    assert.equal(typeof moonshine({ arch: 'small' }).create().start, 'function');
    for (const fn of [createMicrophoneStream, useMicrophone, useMicrophoneLevel, useTranscriber])
      assert.equal(typeof fn, 'function');
  `
  );
  execFileSync(process.execPath, ['--conditions=source', 'smoke.mjs'], options);
  await writeFile(
    join(fixture, 'base.ts'),
    `
    import type { TranscriberAdapter, TranscriberEvents } from '@katakit/transcription';
    export type Adapter = TranscriberAdapter<TranscriberEvents>;
  `
  );
  await writeFile(
    join(fixture, 'browser.ts'),
    `
    import { createMicrophoneStream } from '@katakit/transcription/browser';
    import { moonshine } from '@katakit/transcription/adapters/moonshine';
    import { useTranscriber } from '@katakit/transcription/react';
    const input = await createMicrophoneStream();
    const { emitter } = useTranscriber({ adapter: moonshine({ arch: 'small' }), input, sampleRate: input.sampleRate });
    emitter?.on('segment', ({ text }) => text.toUpperCase());
  `
  );
  const require = createRequire(import.meta.url);
  const tsc = join(dirname(require.resolve('typescript/package.json')), 'bin/tsc');
  for (const [file, libs] of [
    ['base.ts', 'es2022'],
    ['browser.ts', 'es2022,dom'],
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
  console.log('Verified all four packed entry points and their consumer types.');
} finally {
  await rm(fixture, { recursive: true, force: true });
}

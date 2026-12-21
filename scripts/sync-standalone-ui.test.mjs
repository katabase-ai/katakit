import assert from 'node:assert/strict';
import {
  mkdtempSync,
  readFileSync,
  readlinkSync,
  rmSync,
  writeFileSync,
  mkdirSync,
  lstatSync,
  symlinkSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, normalize } from 'node:path';
import { test } from 'node:test';
import { syncStandaloneUi } from './sync-standalone-ui.mjs';

test('shared standalone styles retain Word Rush round controls', () => {
  const app = readFileSync(
    new URL('../internal/examples/demos/word-rush/src/App.tsx', import.meta.url),
    'utf8'
  );
  const css = readFileSync(
    new URL('../internal/examples/shared/standalone.css', import.meta.url),
    'utf8'
  );
  for (const className of ['standalone-capture', 'standalone-capture-button']) {
    assert.match(app, new RegExp(`\\b${className}\\b`));
    assert.match(css, new RegExp(`\\.${className}\\s*\\{`));
  }
});

test('links shared files without overwriting locally edited files', () => {
  const root = mkdtempSync(join(tmpdir(), 'katakit-standalone-ui-'));
  try {
    const canonical = join(root, 'internal/examples/shared');
    mkdirSync(canonical, { recursive: true });
    for (const file of [
      'DemoPageWrapper.tsx',
      'AudioCaptureControls.tsx',
      'TranscriptionModel.tsx',
      'standalone.css',
      'TranscriptTurns.tsx',
      'transcript-turns.css',
      'TranscriptColumn.tsx',
      'transcript-column.css',
    ])
      writeFileSync(join(canonical, file), `local ${file}`);
    const missing = syncStandaloneUi(root, true);
    assert.equal(missing.length, 38);
    assert.ok(
      missing.includes(
        'internal/examples/demos/side-by-side-transcription/src/ui/TranscriptionModel.tsx'
      )
    );
    assert.deepEqual(syncStandaloneUi(root), missing);
    assert.equal(
      lstatSync(join(root, 'internal/examples/demos/word-rush/src/ui/AudioCaptureControls.tsx'), {
        throwIfNoEntry: false,
      }),
      undefined
    );
    assert.deepEqual(syncStandaloneUi(root, true), []);
    const target = join(root, 'internal/examples/demos/bingo/src/ui/AudioCaptureControls.tsx');
    assert.ok(lstatSync(target).isSymbolicLink());
    assert.equal(readlinkSync(target), normalize('../../../../shared/AudioCaptureControls.tsx'));
    assert.equal(
      readlinkSync(join(root, 'internal/examples/demos/notes/src/ui/TranscriptColumnFrame.tsx')),
      normalize('../../../../shared/TranscriptColumn.tsx')
    );
    writeFileSync(join(canonical, 'AudioCaptureControls.tsx'), 'updated shared file');
    assert.equal(readFileSync(target, 'utf8'), 'updated shared file');
    rmSync(target);
    writeFileSync(target, 'edited copy');
    assert.deepEqual(syncStandaloneUi(root, true), [
      'internal/examples/demos/bingo/src/ui/AudioCaptureControls.tsx',
    ]);
    assert.equal(readFileSync(target, 'utf8'), 'edited copy');
    assert.throws(() => syncStandaloneUi(root), /Refusing to replace changed demo file/);
    assert.equal(readFileSync(target, 'utf8'), 'edited copy');
    rmSync(target);
    assert.equal(syncStandaloneUi(root).length, 1);
    const transcriptCss = join(root, 'examples/demos/notes/src/ui/transcript-turns.css');
    writeFileSync(transcriptCss, 'edited styles');
    assert.deepEqual(syncStandaloneUi(root, true), [
      'examples/demos/notes/src/ui/transcript-turns.css',
    ]);
    assert.equal(readFileSync(transcriptCss, 'utf8'), 'edited styles');
    assert.equal(syncStandaloneUi(root).length, 1);
    assert.equal(readFileSync(transcriptCss, 'utf8'), 'local transcript-turns.css');
    rmSync(transcriptCss);
    const outside = join(root, 'outside.css');
    writeFileSync(outside, 'do not edit');
    symlinkSync(outside, transcriptCss);
    assert.deepEqual(syncStandaloneUi(root, true), [
      'examples/demos/notes/src/ui/transcript-turns.css',
    ]);
    assert.throws(() => syncStandaloneUi(root), /Not a regular public demo file/);
    assert.equal(readFileSync(outside, 'utf8'), 'do not edit');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

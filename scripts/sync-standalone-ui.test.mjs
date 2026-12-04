import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { syncStandaloneUi } from './sync-standalone-ui.mjs';

test('copies whole local files and catches missing or changed copies without editing them', () => {
  const root = mkdtempSync(join(tmpdir(), 'katakit-standalone-ui-'));
  try {
    const canonical = join(root, 'scripts/standalone-ui');
    mkdirSync(canonical, { recursive: true });
    for (const file of [
      'DemoPageWrapper.tsx',
      'AudioCaptureControls.tsx',
      'standalone.css',
      'TranscriptTurns.tsx',
      'transcript-turns.css',
    ])
      writeFileSync(join(canonical, file), `local ${file}`);
    assert.equal(syncStandaloneUi(root, true).length, 25);
    assert.equal(syncStandaloneUi(root).length, 25);
    assert.deepEqual(syncStandaloneUi(root, true), []);
    const target = join(root, 'internal/examples/demos/bingo/src/ui/AudioCaptureControls.tsx');
    writeFileSync(target, 'edited copy');
    assert.deepEqual(syncStandaloneUi(root, true), [
      'internal/examples/demos/bingo/src/ui/AudioCaptureControls.tsx',
    ]);
    assert.equal(readFileSync(target, 'utf8'), 'edited copy');
    assert.equal(syncStandaloneUi(root).length, 1);
    assert.equal(readFileSync(target, 'utf8'), 'local AudioCaptureControls.tsx');
    const transcriptCss = join(root, 'internal/examples/demos/notes/src/ui/transcript-turns.css');
    writeFileSync(transcriptCss, 'edited styles');
    assert.deepEqual(syncStandaloneUi(root, true), [
      'internal/examples/demos/notes/src/ui/transcript-turns.css',
    ]);
    assert.equal(readFileSync(transcriptCss, 'utf8'), 'edited styles');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

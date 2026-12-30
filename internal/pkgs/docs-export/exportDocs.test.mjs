import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { exportDocs, guideSlug, rewriteLinks } from './exportDocs.mjs';

test('landing-page normalization preserves nested guide links and anchors', () => {
  assert.equal(guideSlug('reference/plugins/README.md'), 'reference/plugins');
  const markdown = rewriteLinks({
    markdown: '[Guide](../../concepts/README.md#lifecycle)\n',
    file: 'reference/plugins/transcription.md',
    destinations: {
      'reference/plugins/transcription.md': 'reference/plugins/transcription.md',
      'concepts/README.md': 'concepts.md',
    },
  });
  assert.match(markdown, /\(\.\.\/\.\.\/concepts\.md#lifecycle\)/);
});

test('missing local content fails instead of becoming an external or default-page link', () => {
  assert.throws(
    () =>
      rewriteLinks({
        markdown: '[Missing](lost.md)',
        file: 'guide.md',
        destinations: { 'guide.md': 'guide.md' },
      }),
    /unresolved documentation link/
  );
});

test('authored front matter survives link rewriting as front matter', () => {
  const yaml = '---\ndocumentationMaturity:\n  level: reviewed\n  note: Review in progress.\n---\n';
  const markdown = rewriteLinks({
    markdown: `${yaml}\n# Example\n\n[Guide](next.md)`,
    file: 'example.md',
    destinations: { 'example.md': 'example.md', 'next.md': 'next.md' },
  });
  assert.ok(markdown.startsWith(yaml));
  assert.match(markdown, /\[Guide\]\(next\.md\)/);
});

test('export contains authored pages but no generated API pages or files', async () => {
  const output = await mkdtemp(join(tmpdir(), 'katakit-docs-export-'));
  try {
    const manifest = await exportDocs({ output });
    assert.deepEqual(manifest.tools, {
      typescript: '6.0.3',
      typedoc: '0.28.20',
      remark: '15.0.1',
    });
    assert.ok(manifest.pages.length > 0);
    assert.ok(manifest.pages.every(page => page.kind === 'guide'));
    assert.ok(manifest.pages.every(page => page.sourcePath.startsWith('docs/pages/')));
    assert.ok(manifest.pages.every(page => !page.slug.startsWith('api/')));
    assert.equal(existsSync(join(output, 'content/api')), false);
    assert.equal(existsSync(join(output, '.reference')), false);
    const core = manifest.pages.find(page => page.sourcePath === 'docs/pages/reference/core.md');
    const widgets = manifest.pages.find(
      page => page.sourcePath === 'docs/pages/developer-widgets.md'
    );
    const starter = manifest.pages.find(
      page => page.sourcePath === 'docs/pages/starters/mcp-app.md'
    );
    const starterCatalog = manifest.pages.find(
      page => page.sourcePath === 'docs/pages/starters/README.md'
    );
    const hook = manifest.pages.find(
      page => page.sourcePath === 'docs/pages/reference/react/use-observable.md'
    );
    const reactWidget = manifest.pages.find(
      page => page.sourcePath === 'docs/pages/reference/react/audio-capture-controls.md'
    );
    const coreTopic = manifest.pages.find(page => page.slug === 'reference/core/make-katakit');
    assert.ok(core);
    assert.ok(widgets);
    assert.ok(starter);
    assert.ok(starterCatalog);
    assert.ok(hook);
    assert.ok(reactWidget);
    assert.ok(coreTopic);
    assert.ok(
      manifest.pages.every(
        page => page.slug !== 'reference/core/runtime' && page.slug !== 'reference/core/event-log'
      )
    );
    assert.ok(manifest.pages.some(page => page.slug === 'reference/transcription'));
    assert.deepEqual(
      manifest.pages
        .filter(page => page.slug.startsWith('reference/transcription/'))
        .map(page => page.sourcePath)
        .toSorted(),
      [
        'docs/pages/reference/transcription/create-camera-stream.md',
        'docs/pages/reference/transcription/create-microphone-stream.md',
        'docs/pages/reference/transcription/face-detector.md',
        'docs/pages/reference/transcription/gesture-recognizer.md',
        'docs/pages/reference/transcription/moonshine.md',
        'docs/pages/reference/transcription/pose-landmarker.md',
        'docs/pages/reference/transcription/process-audio.md',
        'docs/pages/reference/transcription/transcriber-adapter.md',
        'docs/pages/reference/transcription/use-microphone.md',
        'docs/pages/reference/transcription/use-transcriber-listeners.md',
        'docs/pages/reference/transcription/use-transcriber.md',
        'docs/pages/reference/transcription/vosk.md',
      ]
    );
    assert.ok(manifest.pages.some(page => page.slug === 'reference/plugins/transcript-ingestion'));
    assert.deepEqual(
      manifest.pages
        .filter(page => page.slug.startsWith('reference/plugins/transcript-ingestion/'))
        .map(page => page.sourcePath)
        .toSorted(),
      [
        'docs/pages/reference/plugins/transcript-ingestion/chunkify-transcript.md',
        'docs/pages/reference/plugins/transcript-ingestion/conversation-turn.md',
        'docs/pages/reference/plugins/transcript-ingestion/extract-words-from-segment.md',
        'docs/pages/reference/plugins/transcript-ingestion/make-transcript-ingestion-plugin.md',
        'docs/pages/reference/plugins/transcript-ingestion/transcription-segment.md',
      ]
    );
    assert.match(
      await readFile(join(output, core.file), 'utf8'),
      /^---\ndocumentationMaturity:\n  level: reviewed\nfeatureMaturity:\n  level: beta\n---\n/
    );
    assert.match(
      await readFile(join(output, widgets.file), 'utf8'),
      /^---\ndocumentationMaturity:\n  level: carefully edited\n---\n/
    );
    assert.match(
      await readFile(join(output, starter.file), 'utf8'),
      /^---\nfeatureMaturity:\n  level: experimental\n  note: A real chat host has not yet rendered this card\.\n---\n/
    );
    assert.match(
      await readFile(join(output, starterCatalog.file), 'utf8'),
      /^---\nfeatureMaturity:\n  level: experimental\n---\n/
    );
    assert.match(
      await readFile(join(output, hook.file), 'utf8'),
      /^---\ndocumentationMaturity:\n  level: reviewed\nfeatureMaturity:\n  level: beta\n---\n/
    );
    assert.match(
      await readFile(join(output, reactWidget.file), 'utf8'),
      /^---\ndocumentationMaturity:\n  level: reviewed\nfeatureMaturity:\n  level: experimental\n---\n/
    );
    assert.match(
      await readFile(join(output, coreTopic.file), 'utf8'),
      /^---\ndocumentationMaturity:\n  level: reviewed\nfeatureMaturity:\n  level: beta\n---\n/
    );
    assert.match(await readFile(join(output, core.file), 'utf8'), /## Built-in event log/);
    assert.match(await readFile(join(output, core.file), 'utf8'), /## Ownership and shutdown/);
    assert.match(await readFile(join(output, core.file), 'utf8'), /<a id="makekatakit"><\/a>/);
    assert.ok(
      manifest.packages
        .find(entry => entry.package === '@katakit/core')
        ?.symbols.includes('KatakitConfig')
    );
    const browser = manifest.packages.find(
      entry => entry.package === '@katakit/transcription' && entry.subpath === './browser'
    );
    assert.ok(browser?.symbols.includes('createMicrophoneStream'));
    assert.ok(browser?.symbols.includes('createCameraStream'));
    const audio = manifest.packages.find(
      entry => entry.package === '@katakit/transcription' && entry.subpath === './audio'
    );
    assert.ok(audio?.symbols.includes('processAudio'));
    assert.ok(audio?.symbols.includes('rnnoise'));
    const mediapipe = manifest.packages.find(
      entry =>
        entry.package === '@katakit/transcription' && entry.subpath === './adapters/mediapipe'
    );
    assert.ok(mediapipe?.symbols.includes('gestureRecognizer'));
    assert.ok(mediapipe?.symbols.includes('GestureRecognizerEvents'));
    assert.ok(mediapipe?.symbols.includes('faceDetector'));
    assert.ok(mediapipe?.symbols.includes('FaceDetectorEvents'));
    assert.ok(mediapipe?.symbols.includes('poseLandmarker'));
    assert.ok(mediapipe?.symbols.includes('PoseLandmarkerEvents'));
    assert.ok(
      manifest.packages
        .find(
          entry =>
            entry.package === '@katakit/transcription' && entry.subpath === './adapters/moonshine'
        )
        ?.symbols.includes('moonshine')
    );
    assert.ok(
      manifest.packages
        .find(
          entry => entry.package === '@katakit/transcription' && entry.subpath === './adapters/vosk'
        )
        ?.symbols.includes('vosk')
    );
  } finally {
    await rm(output, { recursive: true, force: true });
  }
});

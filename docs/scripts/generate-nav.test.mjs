import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildNav, generateNav } from './generate-nav.mjs';

test('navigation follows the section order and uses directory READMEs as landing pages', () => {
  assert.deepEqual(buildNav(), [
    { label: 'Why Katakit?', slug: 'why-katakit' },
    { label: 'Quickstart', slug: 'getting-started', children: [] },
    {
      label: 'Tutorial',
      slug: 'concepts',
      children: [
        { label: 'Anatomy of a Katakit App', slug: 'concepts/anatomy-of-a-katakit-app' },
        { label: 'Start a runtime', slug: 'concepts/runtime' },
        { label: 'Derive state from events', slug: 'concepts/event-history' },
        { label: 'Add a plugin and an effect', slug: 'concepts/plugins' },
        { label: 'Restore and save history', slug: 'concepts/persistence' },
        { label: 'Connect an input and a view', slug: 'concepts/templates' },
      ],
    },
    {
      label: 'Event Sourcing',
      slug: 'event-sourcing',
      children: [
        { label: 'Designing event-sourced applications', slug: 'event-sourcing/designing' },
        {
          label: 'Event-sourcing implementation standards',
          slug: 'event-sourcing/implementation-standards',
        },
        { label: 'Migrate an existing application', slug: 'event-sourcing/migration' },
      ],
    },
    { label: 'Developer widgets', slug: 'developer-widgets' },
    {
      label: 'Application starters',
      slug: 'starters',
      children: [
        { label: 'React', slug: 'starters/react-web' },
        { label: 'Chrome extension', slug: 'starters/chrome-extension' },
        { label: 'Electron', slug: 'starters/electron' },
        { label: 'Obsidian', slug: 'starters/obsidian' },
      ],
    },
    {
      label: 'Sample data',
      slug: 'sample-data',
      children: [
        { label: 'Using sample data', slug: 'sample-data/using-samples' },
        { label: 'Recordings', slug: 'sample-data/recordings' },
        { label: 'Video links', slug: 'sample-data/video-links' },
        { label: 'Research collections', slug: 'sample-data/research-collections' },
      ],
    },
    {
      label: 'Contributing',
      slug: 'contributing',
      children: [
        { label: 'How to get started', slug: 'contributing/how-to-get-started' },
        {
          label: 'How we design features and changes',
          slug: 'contributing/how-we-design-features-and-changes',
        },
        { label: 'How we review PRs', slug: 'contributing/how-we-review-prs' },
        {
          label: 'How we document this project',
          slug: 'contributing/how-we-document-this-project',
        },
        {
          label: 'How we track maturity levels',
          slug: 'contributing/how-we-track-maturity-levels',
        },
        {
          label: 'Development',
          slug: 'contributing/development',
          children: [
            { label: 'Agent skills', slug: 'contributing/development/agent-skills' },
            { label: 'Code organization', slug: 'contributing/development/code-organization' },
            { label: 'React package styling', slug: 'contributing/development/react-styling' },
            {
              label: 'Scripts and Commands',
              slug: 'contributing/development/scripts-and-commands',
            },
            { label: 'Style guide', slug: 'contributing/development/style-guide' },
            {
              label: 'Transcription adapters',
              slug: 'contributing/development/transcription-adapters',
            },
          ],
        },
        { label: 'Example demos', slug: 'contributing/example-demos' },
        { label: 'Gallery', slug: 'contributing/gallery' },
        { label: 'Preparing samples', slug: 'contributing/samples' },
        {
          label: 'Packaging and environments',
          slug: 'contributing/packaging-and-environments',
        },
      ],
    },
    {
      label: 'Reference',
      slug: 'reference',
      children: [
        {
          label: '@katakit/core',
          slug: 'reference/core',
          children: [
            { label: 'makeKatakit', slug: 'reference/core/make-katakit' },
            { label: 'makeKatakitPlugin', slug: 'reference/core/plugins' },
            { label: 'makeEffect', slug: 'reference/core/effects' },
            { label: 'Reactive helpers', slug: 'reference/core/reactive-helpers' },
          ],
        },
        { label: '@katakit/persistence', slug: 'reference/plugins/persistence' },
        {
          label: '@katakit/react',
          slug: 'reference/react',
          children: [
            { label: 'useKatakit', slug: 'reference/react/use-katakit' },
            { label: 'useKatakitInit', slug: 'reference/react/use-katakit-init' },
            { label: 'useObservable', slug: 'reference/react/use-observable' },
            { label: 'useObservableLatest', slug: 'reference/react/use-observable-latest' },
            { label: 'KatakitDevTools', slug: 'reference/react/katakit-dev-tools' },
            { label: 'AudioCaptureControls', slug: 'reference/react/audio-capture-controls' },
            { label: 'MicrophoneIndicator', slug: 'reference/react/microphone-indicator' },
            { label: 'TranscriptTurns', slug: 'reference/react/transcript-turns' },
          ],
        },
        {
          label: '@katakit/transcript-ingestion',
          slug: 'reference/plugins/transcript-ingestion',
          children: [
            {
              label: 'makeTranscriptIngestionPlugin',
              slug: 'reference/plugins/transcript-ingestion/make-transcript-ingestion-plugin',
            },
            {
              label: 'TranscriptionSegment',
              slug: 'reference/plugins/transcript-ingestion/transcription-segment',
            },
            {
              label: 'ConversationTurn',
              slug: 'reference/plugins/transcript-ingestion/conversation-turn',
            },
            {
              label: 'extractWordsFromSegment',
              slug: 'reference/plugins/transcript-ingestion/extract-words-from-segment',
            },
            {
              label: 'chunkifyTranscript',
              slug: 'reference/plugins/transcript-ingestion/chunkify-transcript',
            },
          ],
        },
        {
          label: '@katakit/transcription',
          slug: 'reference/transcription',
          children: [
            {
              label: 'createMicrophoneStream',
              slug: 'reference/transcription/create-microphone-stream',
            },
            { label: 'useMicrophone', slug: 'reference/transcription/use-microphone' },
            { label: 'processAudio', slug: 'reference/transcription/process-audio' },
            { label: 'TranscriberAdapter', slug: 'reference/transcription/transcriber-adapter' },
            { label: 'useTranscriber', slug: 'reference/transcription/use-transcriber' },
            {
              label: 'useTranscriberListeners',
              slug: 'reference/transcription/use-transcriber-listeners',
            },
            { label: 'moonshine', slug: 'reference/transcription/moonshine' },
            { label: 'vosk', slug: 'reference/transcription/vosk' },
            { label: 'createCameraStream', slug: 'reference/transcription/create-camera-stream' },
            { label: 'gestureRecognizer', slug: 'reference/transcription/gesture-recognizer' },
            { label: 'faceDetector', slug: 'reference/transcription/face-detector' },
            { label: 'poseLandmarker', slug: 'reference/transcription/pose-landmarker' },
          ],
        },
      ],
    },
  ]);
});

test('checked-in navigation is current', () => {
  assert.doesNotThrow(() => generateNav({ check: true }));
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildNav, generateNav } from './generate-nav.mjs';

test('navigation follows the section order and uses directory READMEs as landing pages', () => {
  assert.deepEqual(buildNav(), [
    { label: 'Why Katakit?', slug: 'why-katakit' },
    { label: 'Quickstart', slug: 'getting-started', children: [] },
    {
      label: 'Tutorial',
      slug: 'tutorial',
      children: [
        { label: 'Start a runtime', slug: 'tutorial/runtime' },
        { label: 'Derive state from events', slug: 'tutorial/event-history' },
        { label: 'Add a plugin and an effect', slug: 'tutorial/plugins' },
        { label: 'Restore and save history', slug: 'tutorial/persistence' },
        { label: 'Connect an input and a view', slug: 'tutorial/templates' },
      ],
    },
    {
      label: 'Concepts',
      slug: 'concepts',
      children: [
        { label: 'Conversations and transcripts', slug: 'concepts/conversations-and-transcripts' },
        { label: 'Speech recognition', slug: 'concepts/speech-recognition' },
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
      label: 'Contributing',
      slug: 'contributing',
      children: [{ label: 'Authoring and hosting gallery demos', slug: 'contributing/gallery' }],
    },
    {
      label: 'Reference',
      slug: 'reference',
      children: [
        { label: '@katakit/core', slug: 'reference/core' },
        { label: '@katakit/persistence', slug: 'reference/plugins/persistence' },
        { label: '@katakit/react', slug: 'reference/react' },
        { label: '@katakit/transcript-ingestion', slug: 'reference/plugins/transcript-ingestion' },
        { label: '@katakit/transcription', slug: 'reference/transcription' },
      ],
    },
  ]);
});

test('checked-in navigation is current', () => {
  assert.doesNotThrow(() => generateNav({ check: true }));
});

import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pages = join(root, 'pages');
const output = join(root, 'src', 'nav.json');
const sectionOrder = [
  'why-katakit.md',
  'getting-started',
  'concepts',
  'event-sourcing',
  'developer-widgets.md',
  'starters',
  'sample-data',
  'contributing',
  'reference',
];
const conceptOrder = [
  'anatomy-of-a-katakit-app.md',
  'runtime.md',
  'event-history.md',
  'plugins.md',
  'persistence.md',
  'templates.md',
];
const eventSourcingOrder = ['designing.md', 'implementation-standards.md', 'migration.md'];
const sampleDataOrder = [
  'using-samples.md',
  'recordings.md',
  'video-links.md',
  'research-collections.md',
];
const contributingOrder = [
  'how-to-get-started.md',
  'how-we-design-features-and-changes.md',
  'how-we-review-prs.md',
  'how-we-document-this-project.md',
  'how-we-track-maturity-levels.md',
  'development',
  'example-demos.md',
  'gallery.md',
  'samples.md',
];
const clientStarters = [
  { label: 'React', slug: 'starters/react-web' },
  { label: 'Chrome extension', slug: 'starters/chrome-extension' },
  { label: 'Electron', slug: 'starters/electron' },
  { label: 'Obsidian', slug: 'starters/obsidian' },
];
// These package overviews retain their existing .md URLs while their reference
// details live in a same-named directory. Order the details by learning path.
const referenceDetailsOrder = {
  transcription: [
    'create-microphone-stream.md',
    'use-microphone.md',
    'process-audio.md',
    'transcriber-adapter.md',
    'use-transcriber.md',
    'use-transcriber-listeners.md',
    'moonshine.md',
    'vosk.md',
    'create-camera-stream.md',
    'gesture-recognizer.md',
    'face-detector.md',
    'pose-landmarker.md',
  ],
  'transcript-ingestion': [
    'make-transcript-ingestion-plugin.md',
    'transcription-segment.md',
    'conversation-turn.md',
    'extract-words-from-segment.md',
    'chunkify-transcript.md',
  ],
};
const hasReferenceDetails = (directory, name) =>
  (directory === join(pages, 'reference') && name === 'transcription') ||
  (directory === join(pages, 'reference/plugins') && name === 'transcript-ingestion');

const titleOf = path => {
  const title = readFileSync(path, 'utf8').match(/^# (.+)$/m)?.[1];
  if (!title) throw new Error(`${relative(root, path)} needs a level-one heading`);
  return title;
};

// Each directory is a section; its README is the landing page, not a duplicate child.
export const buildNav = (directory = pages) => {
  const isRoot = directory === pages;
  const items = readdirSync(directory, { withFileTypes: true })
    .filter(entry => {
      // Catalogue details are reached from the tables. The exporter discovers all pages.
      if (
        directory === join(pages, 'sample-data') &&
        entry.isDirectory() &&
        sampleDataOrder.includes(`${entry.name}.md`)
      )
        return false;
      if (entry.isDirectory()) return !hasReferenceDetails(directory, entry.name);
      if (!entry.isFile() || !entry.name.endsWith('.md') || entry.name === 'README.md')
        return false;
      return true;
    })
    .toSorted((a, b) => {
      if (isRoot) {
        const left = sectionOrder.indexOf(a.name);
        const right = sectionOrder.indexOf(b.name);
        if (left !== right) return (left < 0 ? Infinity : left) - (right < 0 ? Infinity : right);
      }
      // The tutorial's learning sequence is independent of its existing URL names.
      if (directory === join(pages, 'concepts'))
        return conceptOrder.indexOf(a.name) - conceptOrder.indexOf(b.name);
      if (directory === join(pages, 'event-sourcing'))
        return eventSourcingOrder.indexOf(a.name) - eventSourcingOrder.indexOf(b.name);
      if (directory === join(pages, 'sample-data'))
        return sampleDataOrder.indexOf(a.name) - sampleDataOrder.indexOf(b.name);
      if (directory === join(pages, 'contributing')) {
        const left = contributingOrder.indexOf(a.name);
        const right = contributingOrder.indexOf(b.name);
        if (left !== right) return (left < 0 ? Infinity : left) - (right < 0 ? Infinity : right);
      }
      const detailOrder = referenceDetailsOrder[directory.split(sep).at(-1)];
      if (detailOrder) {
        const left = detailOrder.indexOf(a.name);
        const right = detailOrder.indexOf(b.name);
        if (left !== right) return (left < 0 ? Infinity : left) - (right < 0 ? Infinity : right);
      }
      return (
        Number(a.isDirectory()) - Number(b.isDirectory()) || a.name.localeCompare(b.name, 'en')
      );
    })
    .map(entry => {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) {
        const landing = join(path, 'README.md');
        return {
          label: existsSync(landing) ? titleOf(landing) : entry.name.replaceAll('-', ' '),
          ...(existsSync(landing) ? { slug: relative(pages, path).split(sep).join('/') } : {}),
          children: buildNav(path),
        };
      }
      const childDirectory = join(directory, entry.name.replace(/\.md$/, ''));
      const details = hasReferenceDetails(directory, entry.name.replace(/\.md$/, ''))
        ? buildNav(childDirectory)
        : [];
      return {
        label: titleOf(path),
        slug: relative(pages, path).split(sep).join('/').replace(/\.md$/, ''),
        ...(details.length ? { children: details } : {}),
      };
    })
    .filter(item => item.slug || item.children.length);

  // Order application starters without changing their published page URLs or titles.
  if (directory === join(pages, 'starters')) {
    const clients = clientStarters.map(starter => {
      const item = items.find(item => item.slug === starter.slug);
      if (!item) throw new Error(`Missing client starter page: ${starter.slug}`);
      return { ...item, label: starter.label };
    });
    return [
      ...clients,
      // The experimental MCP App has a direct URL but no navigation entry.
      ...items.filter(
        item =>
          item.slug !== 'starters/mcp-app' &&
          !clientStarters.some(starter => starter.slug === item.slug)
      ),
    ];
  }

  // Put React integration and diagnostics first, then widgets by public name.
  if (directory === join(pages, 'reference/react')) {
    const first = [
      'reference/react/use-katakit',
      'reference/react/use-katakit-init',
      'reference/react/use-observable',
      'reference/react/use-observable-latest',
      'reference/react/katakit-dev-tools',
    ];
    return items.toSorted((a, b) => {
      const left = first.indexOf(a.slug);
      const right = first.indexOf(b.slug);
      if (left !== right) return (left < 0 ? Infinity : left) - (right < 0 ? Infinity : right);
      return a.label.localeCompare(b.label, 'en');
    });
  }

  // Keep the Core overview URL while nesting authored API pages below it.
  if (directory === join(pages, 'reference')) {
    const core = items.find(item => item.label === 'core' && !item.slug);
    if (!core) throw new Error('Missing core reference topics');
    return items
      .filter(item => item !== core)
      .flatMap(item => (item.slug === 'reference/plugins' ? item.children : [item]))
      .map(item => (item.slug === 'reference/core' ? { ...item, children: core.children } : item))
      .toSorted((a, b) => a.label.localeCompare(b.label, 'en'));
  }
  if (directory === join(pages, 'reference/core')) {
    const order = ['make-katakit', 'plugins', 'effects', 'reactive-helpers'];
    return items.toSorted(
      (a, b) => order.indexOf(a.slug.split('/').at(-1)) - order.indexOf(b.slug.split('/').at(-1))
    );
  }
  return items;
};

export const generateNav = ({ check = false } = {}) => {
  const content = `${JSON.stringify(buildNav(), null, 2)}\n`;
  if (check) {
    if (readFileSync(output, 'utf8').replaceAll('\r\n', '\n') !== content) {
      throw new Error(
        'docs/src/nav.json is stale; run pnpm -F @katakit/docs dev or pnpm --filter @katakit/docs exec node scripts/generate-nav.mjs'
      );
    }
  } else {
    writeFileSync(output, content);
  }
};

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  generateNav({ check: process.argv.includes('--check') });
}

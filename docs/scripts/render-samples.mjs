import GithubSlugger from 'github-slugger';

const page = (...blocks) => `---
documentationMaturity:
  level: reviewed
---

${blocks.filter(Boolean).join('\n\n')}
`;

// Keep Markdown source aligned so the checked-in indexes also pass formatting checks.
const table = (headings, rows) => {
  const cells = [headings, ...rows].map(row =>
    row.map(value => value.replaceAll('|', String.raw`\|`))
  );
  const widths = headings.map((_, i) => Math.max(3, ...cells.map(row => row[i].length)));
  cells.splice(
    1,
    0,
    widths.map(width => '-'.repeat(width))
  );
  return cells
    .map(row => `| ${row.map((value, i) => value.padEnd(widths[i])).join(' | ')} |`)
    .join('\n');
};

// Keep former item-heading fragments beside their replacement links.
const itemLink = (directory, entry, slugger) =>
  `<a id="${slugger.slug(entry.originalTitle ?? entry.title)}"></a>[${entry.title}](${directory}/${entry.id}.md)`;

const duration = ms => {
  if (ms === undefined) return '—';
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

const downloadLabels = {
  'audio/mpeg': 'audio (MP3)',
  'video/mp4': 'video (MP4)',
  'text/plain': 'transcript (TXT)',
  'application/json': 'timed transcript (JSON)',
  'text/vtt': 'captions (WebVTT)',
  'application/zip': 'complete bundle (ZIP)',
};

const recording = (sample, source) => {
  const files = sample.readiness === 'published' ? (sample.artifacts ?? []) : [];
  const media = files.filter(file => ['audio', 'video'].includes(file.kind));
  const reference = files.find(file => file.mimeType === 'text/plain');
  const length = sample.durationMs === undefined ? '' : ` · ${sample.durationMs / 1000} s`;
  const speakers =
    sample.activeSpeakers === undefined ? '' : ` · Active speakers: ${sample.activeSpeakers}`;
  return page(
    `# ${sample.title}`,
    '[All recordings](../recordings.md)',
    sample.description,
    `\`${sample.id}\` · Revision ${sample.revision}${length}${speakers}`,
    media.map(file => `[Play ${file.kind}](${file.url})`).join(' · '),
    reference && `[Read the reference transcript](${reference.url})`,
    files.length && '## Downloads',
    files
      .map(
        file =>
          `- [Download ${downloadLabels[file.mimeType] ?? file.kind}](${file.url}?download=1) · ${file.bytes.toLocaleString('en-US')} bytes`
      )
      .join('\n'),
    '## Source and attribution',
    `[${source.title}](${source.sourceUrl})`,
    sample.credit || source.credit,
    sample.licenseEvidence && `[Rights information](${sample.licenseEvidence})`,
    source.collectionId === 'icsi' &&
      'The distributor’s licence page was unavailable during preparation. Indexed distributor terms and the [pinned mirror](https://huggingface.co/datasets/aaronyee/icsi-meeting-corpus/tree/ea358f7db63cd68c59b22d7990918f326480215f) support [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).',
    sample.sourceStartMs !== undefined &&
      `Source interval: ${sample.sourceStartMs / 1000}–${sample.sourceEndMs / 1000} s on ${source.clock}.`,
    sample.review,
    sample.alignment,
    sample.referenceEvidence && `[Source text](${sample.referenceEvidence})`,
    files.length && sample.manifestUrl && `[File details and provenance](${sample.manifestUrl})`,
    '[Using sample data](../using-samples.md)'
  );
};

const recordings = (pages, { sources, samples }) => {
  const slugger = new GithubSlugger();
  const blocks = [
    '# Recordings',
    'Choose a passage to play in your browser or download with its reference transcript. Each excerpt comes from one continuous stretch of the original recording.',
    `**${samples.length} recordings** · Lengths are rounded to the nearest second.`,
  ];
  for (const source of sources) {
    const excerpts = samples.filter(sample => sample.sourceId === source.id);
    if (!excerpts.length) continue;
    const rows = excerpts.map(sample => {
      pages[`recordings/${sample.id}.md`] = recording(sample, source);
      return [
        itemLink('recordings', sample, slugger),
        duration(sample.durationMs),
        String(sample.activeSpeakers ?? '—'),
      ];
    });
    blocks.push(
      `## ${source.title}`,
      source.description,
      excerpts.every(sample => sample.audioOnly) && 'Audio only.',
      table(['Excerpt', 'Length', 'Active speakers'], rows)
    );
  }
  pages['recordings.md'] = page(...blocks);
};

const videos = (pages, { clips, showDescriptions }) => {
  const slugger = new GithubSlugger();
  const blocks = [
    '# Video links',
    'Choose a scene by listening task. Each title links to details and the official publisher’s player.',
    'The speaker counts use captions and scripts for the scenes in each linked video. They include brief exchanges and exclude narration, singing, cheers and audience reactions.',
  ];
  for (const [show, entries] of Object.entries(Object.groupBy(clips, clip => clip.show))) {
    const rows = entries.map(entry => {
      const count = String(entry.activeSpeakers ?? 'Unknown');
      pages[`video-links/${entry.id}.md`] = page(
        `# ${entry.title}`,
        '[Video links](../video-links.md)',
        `**${show}** · Active speakers: ${count}`,
        entry.description,
        `[Watch at source](${entry.sourceUrl})`,
        `**${entry.publisher}** · ${entry.publisherTitle}`,
        'The video stays on the publisher’s site. Katakit supplies no copy or transcript, and the watch URL cannot feed audio directly to a recognizer.',
        '[Using sample data](../using-samples.md)'
      );
      return [itemLink('video-links', entry, slugger), entry.focus, count];
    });
    blocks.push(
      `## ${show}`,
      showDescriptions[show],
      table(['Video', 'Listen for', 'Active speakers'], rows)
    );
  }
  pages['video-links.md'] = page(...blocks);
};

const research = (pages, { collections, sources, samples }) => {
  const slugger = new GithubSlugger();
  const rows = collections.map(entry => {
    const excerpts = samples.filter(sample =>
      sources.some(source => source.id === sample.sourceId && source.collectionId === entry.id)
    );
    pages[`research-collections/${entry.id}.md`] = page(
      `# ${entry.title}`,
      '[Research collections](../research-collections.md)',
      entry.description,
      `[Visit dataset](${entry.sourceUrl})`,
      excerpts.length && '## Selected excerpts',
      excerpts.map(sample => `- [${sample.title}](../recordings/${sample.id}.md)`).join('\n'),
      'Check the maintainer’s access and reuse terms before downloading. Recordings and annotations can have separate licences.',
      '[Using sample data](../using-samples.md)'
    );
    return [itemLink('research-collections', entry, slugger), entry.focus];
  });
  pages['research-collections.md'] = page(
    '# Research collections',
    'Compare larger datasets by language and material. Open a collection for its scale, available formats and access terms.',
    table(['Collection', 'Material'], rows)
  );
};

/** Ordinary linked Markdown pages, keyed by path beneath docs/pages/sample-data/. */
export const renderSamplePages = catalog => {
  const pages = {};
  const available = {
    ...catalog,
    samples: catalog.samples.filter(sample => sample.readiness === 'published'),
  };
  recordings(pages, available);
  videos(pages, catalog);
  research(pages, available);
  // Preserve withdrawn permalinks without listing them as available recordings.
  for (const sample of catalog.samples.filter(item => item.readiness === 'retired')) {
    pages[`recordings/${sample.id}.md`] = page(
      `# ${sample.title}`,
      '[All recordings](../recordings.md)',
      'This recording has been withdrawn.'
    );
  }
  return pages;
};

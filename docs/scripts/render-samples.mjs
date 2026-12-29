// Input is the same public snapshot consumed by the gallery.
const renderRecordings = ({ sources, samples }) => {
  const blocks = [
    '# Recordings',
    'Explore short passages from speeches and conversations, grouped by their original recording. Each excerpt covers one uninterrupted passage; its published files identify the matching audio, video and reference text available for that revision.',
    'Choose a passage by what you want to test: following a single speaker, recognizing overlapping voices, or capturing decisions in a discussion. Each description explains the intended use and listening difficulties.',
    'Only published excerpts offer downloads. See [Using sample data](using-samples.md) to preview a recording, supply its audio to an application and compare the recognized text with the reference.',
  ];
  if (!samples.some(sample => sample.readiness === 'published')) {
    blocks.push(
      '**Availability:** These recordings are still being prepared. No excerpts are published yet.'
    );
  }
  for (const source of sources) {
    const excerpts = samples.filter(sample => sample.sourceId === source.id);
    if (!excerpts.length) continue;
    blocks.push(`## ${source.title}`, `${source.credit} [View original](${source.sourceUrl})`);
    for (const sample of excerpts) {
      const duration = sample.durationMs === undefined ? '' : ` · ${sample.durationMs / 1000} s`;
      blocks.push(
        `### ${sample.title}`,
        `**${sample.readiness}** · \`${sample.id}\` · Revision ${sample.revision}${duration}`,
        sample.description
      );
      if (sample.readiness === 'published' && sample.artifacts?.length) {
        blocks.push(
          sample.artifacts
            .map(
              file =>
                `- [Download ${file.kind}](${file.url}) (${file.mimeType}, ${file.bytes.toLocaleString('en-US')} bytes)`
            )
            .join('\n')
        );
      }
    }
  }
  return `${blocks.join('\n\n')}\n`;
};

const renderVideoLinks = ({ clips }) => {
  const blocks = [
    '# Video links',
    'Explore familiar conversations and scenes on official publisher channels. These clips offer examples of rapid exchanges, interruptions, laughter and overlapping voices to consider when choosing a recognition test.',
    "Each link opens the publisher's video player. Katakit does not supply copies of these videos or transcripts, and a watch-page URL cannot be used directly as audio input in a demo.",
    'For media and reference text supplied by Katakit, see [Recordings](recordings.md). [Using sample data](using-samples.md) explains how to supply a recording to your application.',
  ];
  for (const clip of clips) {
    blocks.push(`## ${clip.title}`, clip.description, `[Open video](${clip.sourceUrl})`);
  }
  return `${blocks.join('\n\n')}\n`;
};

const renderResearchCollections = ({ collections }) => {
  const blocks = [
    '# Research collections',
    'Find larger datasets for testing across more speakers and conversations. These collections are useful when a single short recording cannot cover the range of language, speaking styles or meeting conditions you need.',
    'Compare the language, meeting style and available audio, video or text before downloading. Role-played meetings provide structured scenarios; naturally occurring meetings capture less predictable discussion. Follow each collection’s access and reuse terms, including any separate terms for recordings and annotations.',
    'The links below lead to the collection maintainers. For a smaller selection already chosen for Katakit, see [Recordings](recordings.md).',
  ];
  for (const collection of collections) {
    blocks.push(
      `## ${collection.title}`,
      collection.description,
      `[Visit dataset](${collection.sourceUrl})`
    );
  }
  return `${blocks.join('\n\n')}\n`;
};

/** Complete generated pages, keyed by filename beneath docs/pages/sample-data/. */
export const renderSamplePages = catalog => ({
  'recordings.md': renderRecordings(catalog),
  'video-links.md': renderVideoLinks(catalog),
  'research-collections.md': renderResearchCollections(catalog),
});

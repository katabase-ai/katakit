// Input is the same validated, public snapshot consumed by the gallery.
export const renderSamples = ({ sources, samples, clips, collections }) => {
  const blocks = [
    '# Sample catalogue',
    'See [Using samples](using-samples.md) for availability, recognition and attribution. Only published excerpts offer downloads.',
    '## Excerpts by recording',
  ];
  for (const source of sources) {
    const excerpts = samples.filter(sample => sample.sourceId === source.id);
    if (!excerpts.length) continue;
    blocks.push(`### ${source.title}`, `${source.credit} [View original](${source.sourceUrl})`);
    for (const sample of excerpts) {
      const duration = sample.durationMs === undefined ? '' : ` · ${sample.durationMs / 1000} s`;
      blocks.push(
        `#### ${sample.title}`,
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
  blocks.push(
    '## Watch at source',
    'These links open official clips on YouTube. The gallery cannot use a watch link as recognition input.'
  );
  for (const clip of clips) blocks.push(`[${clip.title}](${clip.sourceUrl}) — ${clip.description}`);
  blocks.push('## Research collections');
  for (const collection of collections) {
    blocks.push(
      `### ${collection.title}`,
      collection.description,
      `[Visit dataset](${collection.sourceUrl})`
    );
  }
  return `${blocks.join('\n\n')}\n`;
};

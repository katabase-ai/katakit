export type DocumentationMaturityLevel = 'pure vibes' | 'reviewed' | 'carefully edited';
export type DocumentationMaturity = { level: DocumentationMaturityLevel; note?: string };
export type FeatureMaturity = {
  level: 'experimental' | 'beta' | 'stable' | 'unknown';
  note?: string;
};

/** Read the supported maturity fields without rendering front matter as page content. */
export const parseMaturity = (
  source: string
): {
  markdown: string;
  documentationMaturity: DocumentationMaturity;
  featureMaturity?: FeatureMaturity;
} => {
  const match = source.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
  if (!match) return { markdown: source, documentationMaturity: { level: 'pure vibes' } };

  type Section = 'documentationMaturity' | 'featureMaturity';
  const fields: Record<Section, Partial<Record<'level' | 'note', string>>> = {
    documentationMaturity: {},
    featureMaturity: {},
  };
  const seen = new Set<Section>();
  let section: Section | undefined;
  for (const line of match[1].split(/\r?\n/)) {
    const header = line.match(/^(documentationMaturity|featureMaturity):\s*$/);
    if (header) {
      section = header[1] as Section;
      if (seen.has(section)) throw new Error(`Duplicate ${section} field`);
      seen.add(section);
    } else if (/^(?:documentationMaturity|featureMaturity):/.test(line)) {
      throw new Error('Maturity must be an object with a level');
    } else if (/^(?:maturity|subjectMaturity):/.test(line)) {
      throw new Error(`Unsupported maturity field: ${line}`);
    } else if (/^\S/.test(line)) {
      section = undefined;
    } else if (section && line.trim()) {
      const field = line.match(/^  (level|note):\s*(.*?)\s*$/);
      if (!field) throw new Error(`Unsupported ${section} field: ${line.trim()}`);
      const name = field[1] as 'level' | 'note';
      if (fields[section][name] !== undefined) throw new Error(`Duplicate ${section} ${name}`);
      fields[section][name] = field[2];
    }
  }
  const { level, note } = fields.documentationMaturity;
  if (
    seen.has('documentationMaturity') &&
    level !== 'pure vibes' &&
    level !== 'reviewed' &&
    level !== 'carefully edited'
  )
    throw new Error(`Invalid documentation maturity level: ${level ?? '(missing)'}`);

  const feature = fields.featureMaturity;
  if (seen.has('featureMaturity')) {
    if (!['experimental', 'beta', 'stable', 'unknown'].includes(feature.level ?? ''))
      throw new Error(`Invalid feature maturity level: ${feature.level ?? '(missing)'}`);
  }
  return {
    markdown: source.slice(match[0].length),
    documentationMaturity: {
      level: (level as DocumentationMaturityLevel | undefined) ?? 'pure vibes',
      ...(note ? { note } : {}),
    },
    ...(seen.has('featureMaturity') ? { featureMaturity: feature as FeatureMaturity } : {}),
  };
};

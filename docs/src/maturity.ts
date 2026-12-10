export type MaturityLevel = 'pure vibes' | 'reviewed' | 'carefully edited';
export type Maturity = { level: MaturityLevel; notes?: string };
export type SubjectMaturity = {
  kind: 'feature' | 'starter';
  level: 'experimental' | 'beta' | 'stable' | 'unknown';
  notes?: string;
};

/** Read the supported maturity fields without rendering front matter as page content. */
export const parseMaturity = (
  source: string
): { markdown: string; maturity: Maturity; subjectMaturity?: SubjectMaturity } => {
  const match = source.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
  if (!match) return { markdown: source, maturity: { level: 'pure vibes' } };

  type Section = 'maturity' | 'subjectMaturity';
  const fields: Record<Section, Partial<Record<'kind' | 'level' | 'notes', string>>> = {
    maturity: {},
    subjectMaturity: {},
  };
  const seen = new Set<Section>();
  let section: Section | undefined;
  for (const line of match[1].split(/\r?\n/)) {
    const header = line.match(/^(maturity|subjectMaturity):\s*$/);
    if (header) {
      section = header[1] as Section;
      if (seen.has(section)) throw new Error(`Duplicate ${section} field`);
      seen.add(section);
    } else if (/^(?:maturity|subjectMaturity):/.test(line)) {
      throw new Error('Maturity must be an object with a level');
    } else if (/^\S/.test(line)) {
      section = undefined;
    } else if (section && line.trim()) {
      const field = line.match(/^  (kind|level|notes):\s*(.*?)\s*$/);
      if (!field || (section === 'maturity' && field[1] === 'kind'))
        throw new Error(`Unsupported ${section} field: ${line.trim()}`);
      const name = field[1] as 'kind' | 'level' | 'notes';
      if (fields[section][name] !== undefined) throw new Error(`Duplicate ${section} ${name}`);
      fields[section][name] = field[2];
    }
  }
  const { level, notes } = fields.maturity;
  if (
    seen.has('maturity') &&
    level !== 'pure vibes' &&
    level !== 'reviewed' &&
    level !== 'carefully edited'
  )
    throw new Error(`Invalid maturity level: ${level ?? '(missing)'}`);

  const subject = fields.subjectMaturity;
  if (seen.has('subjectMaturity')) {
    if (subject.kind !== 'feature' && subject.kind !== 'starter')
      throw new Error(`Invalid subject maturity kind: ${subject.kind ?? '(missing)'}`);
    if (!['experimental', 'beta', 'stable', 'unknown'].includes(subject.level ?? ''))
      throw new Error(`Invalid subject maturity level: ${subject.level ?? '(missing)'}`);
  }
  return {
    markdown: source.slice(match[0].length),
    maturity: {
      level: (level as MaturityLevel | undefined) ?? 'pure vibes',
      ...(notes ? { notes } : {}),
    },
    ...(seen.has('subjectMaturity') ? { subjectMaturity: subject as SubjectMaturity } : {}),
  };
};

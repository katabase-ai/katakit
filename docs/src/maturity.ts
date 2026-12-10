export type MaturityLevel = 'pure vibes' | 'reviewed' | 'carefully edited';
export type Maturity = { level: MaturityLevel; notes?: string };

/** Read the supported maturity fields without rendering front matter as page content. */
export const parseMaturity = (source: string): { markdown: string; maturity: Maturity } => {
  const match = source.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
  if (!match) return { markdown: source, maturity: { level: 'pure vibes' } };

  let inMaturity = false;
  let seenMaturity = false;
  let level: string | undefined;
  let notes: string | undefined;
  for (const line of match[1].split(/\r?\n/)) {
    if (/^maturity:\s*$/.test(line)) {
      if (seenMaturity) throw new Error('Duplicate maturity field');
      seenMaturity = true;
      inMaturity = true;
    } else if (line.startsWith('maturity:')) {
      throw new Error('Maturity must contain a level and optional notes');
    } else if (/^\S/.test(line)) {
      inMaturity = false;
    } else if (inMaturity && line.trim()) {
      const field = line.match(/^  (level|notes):\s*(.*?)\s*$/);
      if (!field) throw new Error(`Unsupported maturity field: ${line.trim()}`);
      const value = field[2];
      if (field[1] === 'level') {
        if (level !== undefined) throw new Error('Duplicate maturity level');
        level = value;
      } else {
        if (notes !== undefined) throw new Error('Duplicate maturity notes');
        notes = value;
      }
    }
  }
  if (seenMaturity) {
    if (level !== 'pure vibes' && level !== 'reviewed' && level !== 'carefully edited')
      throw new Error(`Invalid maturity level: ${level ?? '(missing)'}`);
  }
  return {
    markdown: source.slice(match[0].length),
    maturity: {
      level: (level as MaturityLevel | undefined) ?? 'pure vibes',
      ...(notes ? { notes } : {}),
    },
  };
};

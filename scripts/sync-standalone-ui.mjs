import {
  lstatSync,
  mkdirSync,
  readFileSync,
  readlinkSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative, resolve } from 'node:path';

const repository = fileURLToPath(new URL('../', import.meta.url));
const demos = [
  'bingo',
  'transcription',
  'side-by-side-transcription',
  'color-clash',
  'notes',
  'list-extraction',
  'word-rush',
];
const sharedFiles = [
  'DemoPageWrapper.tsx',
  'AudioCaptureControls.tsx',
  'TranscriptionModel.tsx',
  'standalone.css',
];
const transcriptColumns = [
  ['bingo', 'TranscriptColumn.tsx', 'TranscriptColumn.tsx'],
  ['bingo', 'transcript-column.css', 'transcript-column.css'],
  ['notes', 'TranscriptColumn.tsx', 'TranscriptColumnFrame.tsx'],
  ['notes', 'transcript-column.css', 'transcript-column.css'],
];
// Public snapshots still pin a version of @katakit/react without TranscriptTurns.
const publicFiles = ['TranscriptTurns.tsx', 'transcript-turns.css'];
export const syncStandaloneUi = (root = repository, check = false) => {
  const differences = [];
  const syncLink = (sourceFile, relativePath) => {
    const sourcePath = join(root, 'internal/examples/shared', sourceFile);
    const target = join(root, relativePath);
    const existing = lstatSync(target, { throwIfNoEntry: false });
    const link = relative(dirname(target), sourcePath);
    if (existing?.isSymbolicLink() && readlinkSync(target) === link) return;
    differences.push(relativePath);
    if (!check) {
      if (existing?.isFile() && !readFileSync(target).equals(readFileSync(sourcePath)))
        throw new Error(`Refusing to replace changed demo file: ${relativePath}`);
      if (existing && !existing.isFile() && !existing.isSymbolicLink())
        throw new Error(`Not a regular demo file: ${relativePath}`);
      mkdirSync(dirname(target), { recursive: true });
      if (existing) unlinkSync(target);
      symlinkSync(link, target);
    }
  };
  for (const [name, sourceFile, targetFile] of transcriptColumns)
    syncLink(sourceFile, `internal/examples/demos/${name}/src/ui/${targetFile}`);
  for (const name of demos) {
    for (const file of sharedFiles) {
      // Games own their capture action; Word Rush also owns a passive indicator.
      if (['color-clash', 'word-rush'].includes(name) && file === 'AudioCaptureControls.tsx')
        continue;
      const relativePath = `internal/examples/demos/${name}/src/${file === 'standalone.css' ? '' : 'ui/'}${file}`;
      syncLink(file, relativePath);
    }
  }
  for (const name of ['bingo', 'transcription', 'notes', 'list-extraction']) {
    for (const file of publicFiles) {
      const source = readFileSync(join(root, 'internal/examples/shared', file));
      const relativePath = `examples/demos/${name}/src/ui/${file}`;
      const target = join(root, relativePath);
      const existing = lstatSync(target, { throwIfNoEntry: false });
      if (existing?.isFile() && readFileSync(target).equals(source)) continue;
      differences.push(relativePath);
      if (!check) {
        if (existing && !existing.isFile())
          throw new Error(`Not a regular public demo file: ${relativePath}`);
        mkdirSync(dirname(target), { recursive: true });
        writeFileSync(target, source);
      }
    }
  }
  return differences;
};

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check');
  const differences = syncStandaloneUi(repository, check);
  if (check && differences.length) {
    console.error(differences.map(path => `Standalone UI differs: ${path}`).join('\n'));
    process.exitCode = 1;
  } else console.log(check ? 'Standalone UI matches.' : 'Standalone UI refreshed.');
}

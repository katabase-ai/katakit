import { lstatSync, mkdirSync, readFileSync, readlinkSync, symlinkSync, unlinkSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative, resolve } from 'node:path';

const repository = fileURLToPath(new URL('../', import.meta.url));
const demos = ['bingo', 'transcription', 'color-clash', 'notes', 'list-extraction', 'word-rush'];
const files = [
  'DemoPageWrapper.tsx',
  'AudioCaptureControls.tsx',
  'standalone.css',
  'TranscriptTurns.tsx',
  'transcript-turns.css',
];
export const syncStandaloneUi = (root = repository, check = false) => {
  const differences = [];
  for (const name of demos) {
    for (const file of files) {
      // Color Clash's only capture action is Play inside the game; it needs no generic control.
      if (name === 'color-clash' && file === 'AudioCaptureControls.tsx') continue;
      if (file === 'TranscriptTurns.tsx' || file === 'transcript-turns.css') {
        if (name === 'color-clash' || name === 'word-rush') continue;
      }
      const sourcePath = join(root, 'internal/examples/shared', file);
      const source = readFileSync(sourcePath);
      const relativePath = `internal/examples/demos/${name}/src/${file === 'standalone.css' ? '' : 'ui/'}${file}`;
      const target = join(root, relativePath);
      const existing = lstatSync(target, { throwIfNoEntry: false });
      const link = relative(dirname(target), sourcePath);
      if (existing?.isSymbolicLink() && readlinkSync(target) === link) continue;
      differences.push(relativePath);
      if (!check) {
        if (existing?.isFile() && !readFileSync(target).equals(source))
          throw new Error(`Refusing to replace changed demo file: ${relativePath}`);
        if (existing && !existing.isFile() && !existing.isSymbolicLink())
          throw new Error(`Not a regular demo file: ${relativePath}`);
        mkdirSync(dirname(target), { recursive: true });
        if (existing) unlinkSync(target);
        symlinkSync(link, target);
      }
    }
  }
  return differences;
};

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check');
  const differences = syncStandaloneUi(repository, check);
  if (check && differences.length) {
    console.error(differences.map(path => `Standalone UI link differs: ${path}`).join('\n'));
    process.exitCode = 1;
  } else console.log(check ? 'Standalone UI links match.' : 'Standalone UI links refreshed.');
}

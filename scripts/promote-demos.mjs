import { execFileSync } from 'node:child_process';
import {
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmdirSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sharedDemoFile, sharedDemoTarget } from './shared-demo-link.mjs';

const repository = fileURLToPath(new URL('../', import.meta.url));
const excluded = new Set([
  'node_modules',
  'dist',
  'build',
  'coverage',
  'vendor',
  '.git',
  '.wrangler',
  '.tanstack',
]);
const files = (directory, root, sharedLinks = false, sharedTargets) => {
  const result = new Map();
  const stat = lstatSync(directory, { throwIfNoEntry: false });
  if (!stat) return result;
  if (!stat.isDirectory())
    throw new Error(`Demo directory must be a regular directory: ${directory}`);
  const visit = (path, prefix = '') => {
    for (const entry of readdirSync(path, { withFileTypes: true })) {
      const name = prefix ? `${prefix}/${entry.name}` : entry.name;
      const absolute = join(path, entry.name);
      if (entry.isSymbolicLink()) {
        if (!sharedLinks) throw new Error(`Demo contains a symlink: ${absolute}`);
        sharedTargets?.add(relative(root, sharedDemoTarget(root, absolute)));
        result.set(name, sharedDemoFile(root, absolute));
        continue;
      }
      if (
        excluded.has(entry.name) ||
        (entry.name.startsWith('.env') && entry.name !== '.env.example')
      )
        continue;
      if (entry.isDirectory()) visit(absolute, name);
      else if (entry.isFile()) result.set(name, readFileSync(absolute));
      else throw new Error(`Unsupported demo file: ${absolute}`);
    }
  };
  visit(directory);
  return result;
};

/** Preview or apply one complete development-demo snapshot to its public directory. */
export const promoteDemo = (root, name, write = false) => {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name)) throw new Error(`Invalid demo name: ${name}`);
  const source = join(root, 'internal/examples/demos', name);
  const target = join(root, 'examples/demos', name);
  const sourceManifest = join(source, 'package.json');
  if (
    !lstatSync(source, { throwIfNoEntry: false })?.isDirectory() ||
    !lstatSync(sourceManifest, { throwIfNoEntry: false })?.isFile()
  )
    throw new Error(`Unknown development demo: ${name}`);
  const targetStat = lstatSync(target, { throwIfNoEntry: false });
  if (targetStat && !targetStat.isDirectory())
    throw new Error(`Public demo must be a regular directory: ${target}`);
  const next = files(source, root, true);
  const old = files(target, root);
  // Public and editable demos are distinct private workspace packages.
  const manifest = JSON.parse(next.get('package.json').toString());
  manifest.name = `@katakit/public-demo-${name}`;
  next.set('package.json', Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`));
  const changes = [
    ...[...next]
      .filter(([path, content]) => !old.get(path)?.equals(content))
      .map(([path]) => `${old.has(path) ? 'update' : 'add'} ${path}`),
    ...[...old.keys()].filter(path => !next.has(path)).map(path => `remove ${path}`),
  ].toSorted();
  if (write) {
    mkdirSync(target, { recursive: true });
    for (const [path, content] of next) {
      const destination = join(target, path);
      mkdirSync(dirname(destination), { recursive: true });
      if (!old.get(path)?.equals(content)) writeFileSync(destination, content);
    }
    for (const path of old.keys()) {
      if (next.has(path)) continue;
      unlinkSync(join(target, path));
      let directory = dirname(join(target, path));
      while (directory !== target && !readdirSync(directory).length) {
        rmdirSync(directory);
        directory = dirname(directory);
      }
    }
  }
  return changes;
};

/** Keep ignored local files out of a promotion, and preserve ignored public files. */
export const untrackedPromotionFiles = (root, name) => {
  const directories = [`internal/examples/demos/${name}`, `examples/demos/${name}`];
  const sharedTargets = new Set();
  const tracked = new Set(
    execFileSync(
      'git',
      ['ls-files', '--cached', '-z', '--', ...directories, 'internal/examples/shared'],
      {
        cwd: root,
        encoding: 'utf8',
      }
    )
      .split('\0')
      .filter(Boolean)
  );
  const untracked = directories.flatMap(directory =>
    [...files(join(root, directory), root, directory.startsWith('internal/'), sharedTargets).keys()]
      .map(path => `${directory}/${path}`)
      .filter(path => !tracked.has(path))
  );
  return [...untracked, ...[...sharedTargets].filter(path => !tracked.has(path))];
};

export const validatePromotion = (root, name) => {
  const status = execFileSync(
    'git',
    [
      'status',
      '--porcelain',
      '--',
      `internal/examples/demos/${name}`,
      `examples/demos/${name}`,
      'internal/examples/shared',
    ],
    { cwd: root, encoding: 'utf8' }
  );
  if (status.trim())
    throw new Error(
      'Commit development and shared changes and resolve public edits before promotion'
    );
  const untracked = untrackedPromotionFiles(root, name);
  if (untracked.length)
    throw new Error(`Demo contains files not committed to git: ${untracked.join(', ')}`);
};

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [name, flag] = process.argv.slice(2);
  if (!name || (flag && flag !== '--write') || process.argv.length > 4)
    throw new Error('Usage: pnpm demos:promote <name> [--write]');
  if (flag === '--write') validatePromotion(repository, name);
  const changes = promoteDemo(repository, name, flag === '--write');
  console.log(
    changes.length ? changes.map(change => `${name}: ${change}`).join('\n') : `${name}: unchanged`
  );
  if (!flag && changes.length) console.log('Review the changes, then pass --write to copy them.');
}

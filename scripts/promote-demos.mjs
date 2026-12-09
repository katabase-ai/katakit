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
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runPnpm } from './example-test-packages.mjs';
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
        sharedTargets?.add(relative(root, sharedDemoTarget(root, absolute)).split(sep).join('/'));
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

const latestPublishedVersion = async name => {
  const response = await fetch(`https://registry.npmjs.org/${encodeURIComponent(name)}/latest`, {
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok)
    throw new Error(`Cannot resolve ${name}@latest on npm: HTTP ${response.status}`);
  const metadata = await response.json();
  if (metadata.name !== name || typeof metadata.version !== 'string' || !metadata.version)
    throw new Error(`npm returned no published version for ${name}`);
  return metadata.version;
};

// Promotion and packed-package checks must materialize the same standalone files.
export const demoSnapshotFiles = async (root, name, resolveVersion) => {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name)) throw new Error(`Invalid demo name: ${name}`);
  const source = join(root, 'internal/examples/demos', name);
  const sourceManifest = join(source, 'package.json');
  if (
    !lstatSync(source, { throwIfNoEntry: false })?.isDirectory() ||
    !lstatSync(sourceManifest, { throwIfNoEntry: false })?.isFile()
  )
    throw new Error(`Unknown development demo: ${name}`);
  const next = files(source, root, true);
  // Public and editable demos are distinct private workspace packages.
  const manifest = JSON.parse(next.get('package.json').toString());
  manifest.name = `@katakit/public-demo-${name}`;
  for (const field of [
    'dependencies',
    'devDependencies',
    'optionalDependencies',
    'peerDependencies',
  ]) {
    for (const [dependency, spec] of Object.entries(manifest[field] ?? {})) {
      if (dependency.startsWith('@katakit/')) {
        if (spec !== 'workspace:*') throw new Error(`${name}: ${dependency} must use workspace:*`);
        manifest[field][dependency] = await resolveVersion(dependency);
      } else if (spec.startsWith('workspace:')) {
        throw new Error(`${name}: cannot promote workspace dependency ${dependency}`);
      }
    }
  }
  next.set('package.json', Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`));
  return next;
};

const planDemo = async (root, name, resolveVersion) => {
  const next = await demoSnapshotFiles(root, name, resolveVersion);
  const target = join(root, 'examples/demos', name);
  const targetStat = lstatSync(target, { throwIfNoEntry: false });
  if (targetStat && !targetStat.isDirectory())
    throw new Error(`Public demo must be a regular directory: ${target}`);
  const old = files(target, root);
  const changes = [
    ...[...next]
      .filter(([path, content]) => !old.get(path)?.equals(content))
      .map(([path]) => `${old.has(path) ? 'update' : 'add'} ${path}`),
    ...[...old.keys()].filter(path => !next.has(path)).map(path => `remove ${path}`),
  ].toSorted();
  const copy = (from, to) => {
    mkdirSync(target, { recursive: true });
    for (const [path, content] of to) {
      const destination = join(target, path);
      mkdirSync(dirname(destination), { recursive: true });
      if (!from.get(path)?.equals(content)) writeFileSync(destination, content);
    }
    for (const path of from.keys()) {
      if (to.has(path)) continue;
      unlinkSync(join(target, path));
      let directory = dirname(join(target, path));
      while (directory !== target && !readdirSync(directory).length) {
        rmdirSync(directory);
        directory = dirname(directory);
      }
    }
  };
  return {
    name,
    changes,
    manifestChanged: !old.get('package.json')?.equals(next.get('package.json')),
    apply: () => copy(old, next),
    undo: () => {
      copy(next, old);
      if (!targetStat && !readdirSync(target).length) rmdirSync(target);
    },
  };
};

/** Resolve every snapshot before writing any public files; share one npm result per package. */
export const promoteDemos = async (
  root,
  names,
  { write = false, lookup = latestPublishedVersion, refreshLockfile = runPnpm } = {}
) => {
  const versions = new Map();
  const resolveVersion = name => {
    if (!versions.has(name)) versions.set(name, lookup(name));
    return versions.get(name);
  };
  const plans = await Promise.all(names.map(name => planDemo(root, name, resolveVersion)));
  if (write) {
    for (const plan of plans) plan.apply();
    if (plans.some(plan => plan.manifestChanged)) {
      try {
        refreshLockfile(root, ['install', '--lockfile-only', '--no-frozen-lockfile']);
      } catch (error) {
        for (const plan of plans) plan.undo();
        throw error;
      }
    }
  }
  return plans.map(({ name, changes }) => ({ name, changes }));
};

/** Keep ignored local files out of a promotion, and preserve ignored public files. */
export const untrackedPromotionFiles = (root, name) => {
  const directories = [`internal/examples/demos/${name}`, `examples/demos/${name}`];
  const sharedTargets = new Set();
  const tracked = new Set();
  const index = execFileSync(
    'git',
    ['ls-files', '--stage', '-z', '--', ...directories, 'internal/examples/shared'],
    {
      cwd: root,
      encoding: 'utf8',
    }
  );
  for (const entry of index.split('\0').filter(Boolean)) {
    const path = entry.slice(entry.indexOf('\t') + 1);
    if (entry.startsWith('120000 ') && !lstatSync(join(root, path)).isSymbolicLink())
      throw new Error(`Promotion requires a checkout with real symlinks: ${path}`);
    tracked.add(path);
  }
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
    throw new Error('Usage: pnpm demos:promote <name>|--all [--write]');
  const names =
    name === '--all'
      ? readdirSync(join(repository, 'internal/examples/demos'), { withFileTypes: true })
          .filter(entry => entry.isDirectory())
          .map(entry => entry.name)
      : [name];
  const write = flag === '--write';
  if (write) for (const demo of names) validatePromotion(repository, demo);
  const results = await promoteDemos(repository, names, { write });
  for (const { name, changes } of results) {
    console.log(
      changes.length ? changes.map(change => `${name}: ${change}`).join('\n') : `${name}: unchanged`
    );
  }
  if (!write && results.some(({ changes }) => changes.length))
    console.log('Review the changes, then pass --write to copy them.');
}

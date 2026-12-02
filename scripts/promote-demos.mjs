import { execFileSync } from 'node:child_process';
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmdirSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repository = fileURLToPath(new URL('../', import.meta.url));
const excluded = new Set([
  'node_modules',
  'dist',
  'build',
  'coverage',
  '.git',
  '.wrangler',
  '.tanstack',
]);
const files = directory => {
  const result = new Map();
  if (!existsSync(directory)) return result;
  const visit = (path, prefix = '') => {
    for (const entry of readdirSync(path, { withFileTypes: true })) {
      if (
        excluded.has(entry.name) ||
        (entry.name.startsWith('.env') && entry.name !== '.env.example')
      )
        continue;
      const name = prefix ? `${prefix}/${entry.name}` : entry.name;
      const absolute = join(path, entry.name);
      if (entry.isSymbolicLink()) throw new Error(`Demo contains a symlink: ${absolute}`);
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
  if (
    !lstatSync(source, { throwIfNoEntry: false })?.isDirectory() ||
    !lstatSync(join(source, 'package.json'), { throwIfNoEntry: false })?.isFile()
  )
    throw new Error(`Unknown development demo: ${name}`);
  if (lstatSync(target, { throwIfNoEntry: false })?.isSymbolicLink())
    throw new Error(`Public demo is a symlink: ${target}`);
  const next = files(source);
  const old = files(target);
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

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [name, flag] = process.argv.slice(2);
  if (!name || (flag && flag !== '--write') || process.argv.length > 4)
    throw new Error('Usage: pnpm demos:promote <name> [--write]');
  if (flag === '--write') {
    const status = execFileSync(
      'git',
      ['status', '--porcelain', '--', `internal/examples/demos/${name}`, `examples/demos/${name}`],
      { cwd: repository, encoding: 'utf8' }
    );
    if (status.trim())
      throw new Error('Commit development changes and resolve public edits before promotion');
  }
  const changes = promoteDemo(repository, name, flag === '--write');
  console.log(
    changes.length ? changes.map(change => `${name}: ${change}`).join('\n') : `${name}: unchanged`
  );
  if (!flag && changes.length) console.log('Review the changes, then pass --write to copy them.');
}

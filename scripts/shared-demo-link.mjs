import { lstatSync, readFileSync, readlinkSync, realpathSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

/** Resolve only file links into the internal shared-source directory, never external paths. */
export const sharedDemoTarget = (root, link) => {
  const shared = join(root, 'internal/examples/shared');
  const destination = readlinkSync(link);
  if (isAbsolute(destination)) throw new Error(`Shared demo link must be relative: ${link}`);
  const target = resolve(dirname(link), destination);
  const path = relative(shared, target);
  if (!path || path === '..' || path.startsWith(`..${sep}`) || isAbsolute(path))
    throw new Error(`Shared demo link escapes internal/examples/shared: ${link}`);
  if (path.split(sep).some(part => part.startsWith('.env')))
    throw new Error(`Shared demo link cannot target credentials: ${link}`);
  if (!lstatSync(target, { throwIfNoEntry: false })?.isFile())
    throw new Error(`Shared demo link must target a regular file: ${link}`);
  if (realpathSync(target) !== join(realpathSync(shared), path))
    throw new Error(`Shared demo link cannot traverse another symlink: ${link}`);
  return target;
};

export const sharedDemoFile = (root, link) => readFileSync(sharedDemoTarget(root, link));

import { globSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderSamplePages } from '../docs/scripts/render-samples.mjs';
import { buildSampleCatalog } from './sample-catalog.mjs';

const repository = fileURLToPath(new URL('../', import.meta.url));

export const generateSampleCatalogues = (root = repository, check = false) => {
  const source = readFileSync(resolve(root, 'resources/samples/catalog.json'), 'utf8');
  const catalog = buildSampleCatalog(JSON.parse(source));
  const outputs = [
    ['internal/gallery/shared/resources/catalog.generated.json', `${JSON.stringify(catalog, null, 2)}\n`],
    ...Object.entries(renderSamplePages(catalog)).map(([filename, content]) => [
      `docs/pages/sample-data/${filename}`,
      content,
    ]),
  ];
  const differences = [];
  // Unreferenced details would still be exported as public routes. Never delete authored files.
  const expected = new Set(outputs.map(([path]) => path));
  const stale = globSync(
    'docs/pages/sample-data/{recordings,video-links,research-collections}/**/*.md',
    { cwd: root }
  ).filter(path => !expected.has(path.replaceAll('\\', '/')));
  if (stale.length)
    throw new Error(
      `Unlisted sample pages: ${stale.join(', ')}. Restore entries or remove obsolete pages.`
    );
  for (const [relativePath, content] of outputs) {
    const target = resolve(root, relativePath);
    let existing;
    try {
      existing = readFileSync(target, 'utf8');
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    if (existing === content) continue;
    differences.push(relativePath);
    if (!check) {
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, content);
    }
  }
  return differences;
};

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.some(arg => arg !== '--check')) {
    console.error('Usage: node scripts/generate-sample-catalogues.mjs [--check]');
    process.exitCode = 1;
  } else {
    const check = args.includes('--check');
    const differences = generateSampleCatalogues(repository, check);
    if (check && differences.length) {
      console.error(differences.map(path => `Sample catalogue differs: ${path}`).join('\n'));
      process.exitCode = 1;
    } else {
      console.log(check ? 'Sample catalogues match.' : 'Sample catalogues refreshed.');
    }
  }
}

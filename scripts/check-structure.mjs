import { existsSync, lstatSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkTemplateManifests } from './check-template-manifests.mjs';
import { galleryDemoSources } from './gallery-demo-sources.mjs';
import { sharedDemoFile } from './shared-demo-link.mjs';

const repository = fileURLToPath(new URL('../', import.meta.url));
const ignored = new Set([
  'node_modules',
  'dist',
  'build',
  'coverage',
  '.git',
  '.wrangler',
  '.tanstack',
]);
const dependencyFields = [
  'dependencies',
  'devDependencies',
  'optionalDependencies',
  'peerDependencies',
];
const runtimeFields = ['dependencies', 'optionalDependencies', 'peerDependencies'];
const inside = (parent, target) => {
  const path = relative(parent, target);
  return path === '' || (!path.startsWith(`..${sep}`) && path !== '..' && !isAbsolute(path));
};
const entries = directory =>
  existsSync(directory)
    ? readdirSync(directory, { withFileTypes: true }).filter(
        entry => !ignored.has(entry.name) && !entry.name.startsWith('.env')
      )
    : [];
const imports =
  /(?:\b(?:import|export)\s+(?:[^`'";]*?\bfrom\s*)?|\bimport\s*\(\s*|\brequire\s*\(\s*|@import\s+(?:url\(\s*)?)([`'"])([^`'"]+)\1/g;

/** Small filesystem checks; builds and independent-copy checks remain the portability proof. */
export const checkStructure = (root = repository) => {
  const problems = [];
  const report = (path, message) => problems.push(`${relative(root, path)}: ${message}`);
  const walk = (directory, visit) => {
    for (const entry of entries(directory)) {
      const path = join(directory, entry.name);
      if (entry.isSymbolicLink()) {
        if (inside(join(root, 'internal/examples/demos'), path)) {
          try {
            sharedDemoFile(root, path);
            visit(path);
          } catch (error) {
            report(path, error.message);
          }
        } else report(path, 'source and assets must be regular files, not symlinks');
      } else if (entry.isDirectory()) walk(path, visit);
      else visit(path);
    }
  };
  const readPackage = (path, kind) => {
    if (lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink()) {
      report(path, 'package directories must not be symlinks');
      return [];
    }
    try {
      return [
        { path, kind, manifest: JSON.parse(readFileSync(join(path, 'package.json'), 'utf8')) },
      ];
    } catch {
      report(path, 'requires a valid package.json');
      return [];
    }
  };
  const packages = (directory, kind) =>
    entries(join(root, directory))
      .filter(entry => entry.isDirectory() && entries(join(root, directory, entry.name)).length)
      .flatMap(entry => readPackage(join(root, directory, entry.name), kind));
  for (const legacy of ['demos', 'templates']) {
    if (entries(join(root, legacy)).length)
      report(join(root, legacy), 'examples belong under examples/demos or examples/starters');
  }
  const workspace = join(root, 'pnpm-workspace.yaml');
  const yaml = existsSync(workspace) ? readFileSync(workspace, 'utf8') : '';
  const section = yaml.match(/^packages:\s*\n((?:[ \t]+[^\n]*\n|\n)*)/m)?.[1] ?? '';
  const patterns = [...section.matchAll(/^\s*-\s*['"]?([^'"\s#]+)['"]?\s*$/gm)]
    .map(match => match[1])
    .toSorted();
  const expected = [
    'pkgs/*',
    'internal/pkgs/*',
    'internal/examples/demos/*',
    'internal/examples/shared',
    'examples/demos/*',
    'docs',
    'internal/gallery',
    'gallery',
  ].toSorted();
  if (JSON.stringify(patterns) !== JSON.stringify(expected))
    report(
      workspace,
      `workspace packages must be ${expected.join(', ')}; starters and plain assets stay outside`
    );

  for (const directory of [
    'pkgs',
    'internal/pkgs',
    'internal/examples/demos',
    'examples/demos',
    'examples/starters',
  ]) {
    for (const entry of entries(join(root, directory))) {
      if (entry.isSymbolicLink())
        report(join(root, directory, entry.name), 'package directories must not be symlinks');
    }
  }
  const libraries = packages('pkgs', 'library');
  const tools = packages('internal/pkgs', 'tool');
  const demos = packages('internal/examples/demos', 'demo');
  const publicDemos = packages('examples/demos', 'demo');
  const starters = packages('examples/starters', 'starter');
  const shared = readPackage(join(root, 'internal/examples/shared'), 'shared');
  const gallery = [
    ...readPackage(join(root, 'gallery'), 'gallery'),
    ...readPackage(join(root, 'internal/gallery'), 'gallery'),
  ];
  const privatePackages = [...tools, ...shared, ...demos, ...publicDemos, ...starters, ...gallery];
  const all = [...libraries, ...privatePackages];
  const publicNames = new Set(libraries.map(pkg => pkg.manifest.name));
  const demosWithSharedFiles = new Set(
    demos
      .filter(demo => {
        let linked = false;
        walk(join(demo.path, 'src'), file => {
          if (lstatSync(file).isSymbolicLink()) linked = true;
        });
        return linked;
      })
      .map(demo => demo.path)
  );
  const privateNames = new Set(
    privatePackages.map(pkg => pkg.manifest.name).concat('@katakit/docs')
  );
  for (const { path, kind, manifest } of all) {
    if (kind === 'library') {
      if (
        manifest.private === true ||
        !/^@katakit\/[a-z0-9-]+$/.test(manifest.name ?? '') ||
        !manifest.version ||
        manifest.publishConfig?.access !== 'public'
      ) {
        report(
          path,
          'pkgs/ requires a versioned, public @katakit library; move private tools to internal/pkgs/'
        );
      }
      for (const field of runtimeFields) {
        for (const [name, version] of Object.entries(manifest[field] ?? {})) {
          if (
            typeof version !== 'string' ||
            privateNames.has(name) ||
            (name.startsWith('@katakit/') && !publicNames.has(name)) ||
            /^(?:file:|link:|portal:)/.test(version) ||
            (version.startsWith('workspace:') && !publicNames.has(name))
          ) {
            report(
              path,
              `${field}.${name} cannot distribute a private tool, application, or local path`
            );
          }
        }
      }
    } else if (manifest.private !== true)
      report(path, `${kind} packages must declare private: true`);
    if (kind === 'demo' || kind === 'starter' || kind === 'gallery' || kind === 'shared') {
      for (const field of dependencyFields) {
        for (const name of Object.keys(manifest[field] ?? {})) {
          if (privateNames.has(name) || (name.startsWith('@katakit/') && !publicNames.has(name)))
            report(path, `${field}.${name} cannot depend on a private workspace package`);
          if (kind === 'shared') {
            for (const demo of demos) {
              const fields = field === 'devDependencies' ? dependencyFields : runtimeFields;
              if (
                demosWithSharedFiles.has(demo.path) &&
                !fields.some(key => Object.hasOwn(demo.manifest[key] ?? {}, name))
              )
                report(demo.path, `must declare ${name} to use inlined shared files`);
            }
          }
        }
      }
    }
    if (kind === 'tool') continue;
    // Only the gallery composes sibling demos and plain CSS. Other examples own every input.
    const scope = kind === 'library' ? join(path, 'src') : path;
    walk(scope, file => {
      if (!/\.(?:[cm]?[jt]sx?|css)$/.test(file)) return;
      for (const match of readFileSync(file, 'utf8').matchAll(imports)) {
        const specifier = match[2];
        if (specifier.includes('${')) continue;
        if (
          [...privateNames].some(name => specifier === name || specifier.startsWith(`${name}/`))
        ) {
          report(file, `cannot import private workspace package ${specifier}`);
        }
        if (!specifier.startsWith('.')) continue;
        const target = resolve(dirname(file), specifier.split(/[?#]/)[0]);
        const gallerySource =
          kind === 'gallery' &&
          path === join(root, 'internal/gallery') &&
          manifest.name === '@katakit/gallery-dev' &&
          (galleryDemoSources.some(name =>
            inside(join(root, 'internal/examples/demos', name, 'src'), target)
          ) ||
            (file.endsWith('.css') &&
              target.endsWith('.css') &&
              inside(join(root, 'internal/site-ui'), target)));
        if (!inside(path, target) && !gallerySource)
          report(file, `import ${specifier} escapes its ${kind} directory`);
      }
    });
  }
  for (const directory of ['internal/examples/demos', 'examples/demos', 'examples/starters']) {
    if (existsSync(join(root, directory))) {
      problems.push(
        ...checkTemplateManifests(join(root, directory), undefined, {
          editableDemo: directory === 'internal/examples/demos',
        }).map(problem => `${directory}/${problem}`)
      );
    }
  }
  problems.push(...checkTemplateManifests(root, ['gallery']));
  problems.push(
    ...checkTemplateManifests(join(root, 'internal'), ['gallery'], { editableDemo: true })
  );
  walk(join(root, 'internal'), file => {
    if (
      file.endsWith(`${sep}package.json`) &&
      ![...tools, ...shared, ...demos, ...gallery].some(
        pkg => file === join(pkg.path, 'package.json')
      )
    ) {
      report(
        file,
        'internal workspace manifests belong directly in a tool, editable demo, internal/gallery or internal/examples/shared'
      );
    }
  });
  walk(join(root, 'internal/site-ui'), file => {
    if (!file.endsWith('.css'))
      report(file, 'internal/site-ui is CSS-only; markup and behavior belong to consumers');
    else {
      for (const match of readFileSync(file, 'utf8').matchAll(imports)) {
        if (
          match[2].startsWith('.') &&
          !inside(join(root, 'internal/site-ui'), resolve(dirname(file), match[2]))
        )
          report(file, 'shared CSS imports must stay inside internal/site-ui');
      }
    }
  });
  return [...new Set(problems)].toSorted();
};

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const problems = checkStructure();
  if (problems.length) {
    console.error(problems.join('\n'));
    process.exitCode = 1;
  } else
    console.log(
      'Package placement, dependency boundaries, CSS-only assets, and example manifests OK.'
    );
}

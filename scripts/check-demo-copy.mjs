import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runPnpm as run, withExamplePackages } from './example-test-packages.mjs';
import { demoSnapshotFiles } from './promote-demos.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const args = process.argv.slice(2);
const selected = args.find(arg => arg !== '--registry');
// The gallery copy contains public snapshots and their matching published host.
const registry = args.includes('--registry') || selected === 'gallery';
const editable = !registry && selected !== 'gallery';
if (args.some(arg => arg.startsWith('--') && arg !== '--registry'))
  throw new Error('Usage: pnpm demos:copy-check [name] [--registry]');
const names = selected
  ? [selected]
  : readdirSync(join(root, editable ? 'internal/examples/demos' : 'examples/demos'), {
      withFileTypes: true,
    })
      .filter(entry => entry.isDirectory())
      .map(entry => entry.name);
const checkServer = async (cwd, gallery, assets) => {
  const port = gallery ? '14348' : '14347';
  const server = spawn(
    process.execPath,
    [
      `${cwd}/node_modules/vite/bin/vite.js`,
      ...(assets ? ['preview'] : []),
      '--host',
      '127.0.0.1',
      '--port',
      port,
      '--strictPort',
    ],
    { cwd, stdio: ['ignore', 'pipe', 'pipe'] }
  );
  let output = '';
  server.stdout.on('data', data => (output += data));
  server.stderr.on('data', data => (output += data));
  try {
    let response;
    for (let i = 0; i < 300; i++) {
      if (server.exitCode !== null) throw new Error(output);
      try {
        response = await fetch(
          `http://127.0.0.1:${port}` + (gallery ? '/demos/transcription' : '/')
        );
        if (response.ok) break;
      } catch {}
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    if (!response?.ok) throw new Error(output);
    if (
      response.headers.get('cross-origin-opener-policy') !== 'same-origin' ||
      response.headers.get('cross-origin-embedder-policy') !== 'require-corp'
    )
      throw new Error('Missing isolation headers');
    if (assets) {
      for (const [file, marker] of assets) {
        const asset = await fetch(new URL(`/assets/${file}`, response.url));
        if (
          !asset.ok ||
          !asset.headers.get('content-type')?.includes('javascript') ||
          !(await asset.text()).includes(marker)
        )
          throw new Error(`Invalid speech asset: ${asset.url}`);
      }
    } else if (gallery) {
      // SSR can render the demo title even when the browser cannot load the app.
      const html = await response.text();
      const entryPath = html.match(/import\(["']([^"']+)["']\)/)?.[1];
      if (!entryPath) throw new Error('Missing gallery dev client entry in demo HTML');
      const entry = await fetch(new URL(entryPath, response.url));
      if (!entry.ok || !entry.headers.get('content-type')?.includes('javascript'))
        throw new Error(`Invalid gallery dev client entry: ${entry.status} ${entry.url}`);

      // The default skin must work in a copied host, including locally served fonts/licenses.
      for (const file of [
        'inter.woff2',
        'plus-jakarta-sans.woff2',
        'jetbrains-0.ttf',
        'inter-OFL.txt',
        'plus-jakarta-sans-OFL.txt',
        'jetbrains-OFL.txt',
      ]) {
        const font = await fetch(new URL(`/fonts/${file}`, response.url));
        if (
          !font.ok ||
          font.headers.get('content-type')?.includes('text/html') ||
          (await font.arrayBuffer()).byteLength < 1000
        )
          throw new Error(`Missing gallery font asset: ${file}`);
      }
    }
    console.log(
      `HTTP smoke passed: ${cwd}, document, COOP/COEP, ${assets ? assets.map(([, , label]) => label).join(', ') : 'dev client entry, fonts/licenses'}`
    );
  } finally {
    if (server.exitCode === null) {
      const stopped = new Promise(resolve => server.once('exit', resolve));
      server.kill('SIGTERM');
      await stopped;
    }
  }
};

await withExamplePackages(
  async (useLocalPackages, archives) => {
    for (const name of names) {
      const temporary = mkdtempSync(join(tmpdir(), 'katakit-demo-copy-'));
      const target = join(temporary, name);
      try {
        if (editable) {
          const files = await demoSnapshotFiles(root, name, dependency => {
            if (!archives[dependency]) throw new Error(`Missing packed dependency: ${dependency}`);
            return archives[dependency];
          });
          for (const [path, content] of files) {
            const destination = join(target, path);
            mkdirSync(dirname(destination), { recursive: true });
            writeFileSync(destination, content);
          }
        } else {
          run(root, ['examples:copy', name === 'gallery' ? 'gallery' : `demos/${name}`, target]);
        }
        useLocalPackages(target);
        run(target, ['install', '--no-frozen-lockfile']);
        run(target, ['build']);
        const manifest = JSON.parse(readFileSync(join(target, 'package.json'), 'utf8'));
        if (manifest.scripts.tsc) run(target, ['tsc']);
        run(target, manifest.scripts['test:ci'] ? ['test:ci'] : ['test']);
        const gallery = name === 'gallery';
        const assets = readdirSync(join(target, gallery ? 'dist/client/assets' : 'dist/assets'));
        if (name === 'noise-suppression') {
          const entry = assets.find(file => /^index-.*\.js$/.test(file));
          if (!entry) throw new Error('Missing noise suppression entry');
          await checkServer(target, false, [[entry, '@shiguredo/rnnoise-wasm', 'RNNoise']]);
          continue;
        }
        const worker = assets.find(file => /^moonshine\.worker-.*\.js$/.test(file));
        const vosk = assets.find(file => /^vosk-.*\.js$/.test(file));
        const usesVosk =
          gallery ||
          readdirSync(join(target, 'src'), { recursive: true }).some(
            path =>
              /\.tsx?$/.test(path) &&
              readFileSync(join(target, 'src', path), 'utf8').includes(
                '@katakit/transcription/adapters/vosk'
              )
          );
        if (!worker) throw new Error('Missing bundled Moonshine worker');
        if (usesVosk && !vosk) throw new Error('Missing bundled Vosk SDK');
        const speechAssets = [[worker, 'addAudioChunk', 'Moonshine worker']];
        if (usesVosk) speechAssets.push([vosk, 'KaldiRecognizer', 'Vosk SDK']);
        await checkServer(target, gallery, speechAssets);
        if (gallery) await checkServer(target, true);
        console.log(`Standalone ${name}: install, build, types, tests, and runtime assets passed.`);
      } finally {
        rmSync(temporary, { recursive: true, force: true });
      }
    }
  },
  { registry }
);

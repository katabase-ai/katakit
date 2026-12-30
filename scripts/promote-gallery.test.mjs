import assert from 'node:assert/strict';
import test from 'node:test';
import { galleryDemoSources } from './gallery-demo-sources.mjs';
import { changedFiles, snapshot, verify } from './promote-gallery.mjs';

test('preview reports removed and added paths without touching unchanged files', () => {
  const data = Buffer.from('unchanged');
  const before = new Map([
    ['removed', data],
    ['same', data],
  ]);
  const after = new Map([
    ['added', data],
    ['same', data],
  ]);
  assert.deepEqual(changedFiles(before, after), ['removed', 'added']);
});

const revision = 'a'.repeat(40);
const fixture = () =>
  new Map([
    ['scripts/gallery-pins.json', Buffer.from('{"@katakit/core":"1.2.3"}')],
    [
      'internal/gallery/package.json',
      Buffer.from('{"dependencies":{"@katakit/core":"workspace:*"}}'),
    ],
    [
      'internal/gallery/shared/view.ts',
      Buffer.from("import '../../examples/demos/bingo/src/view'"),
    ],
    ['internal/gallery/src/style.css', Buffer.from("@import '../../site-ui/theme.css'")],
    ['internal/site-ui/theme.css', Buffer.from('body {}')],
    ...galleryDemoSources.map(name => [`examples/demos/${name}/src/view.ts`, Buffer.from(name)]),
  ]);

test('promotion freezes source, styles and exact pins independently of later edits', () => {
  const inputs = fixture();
  const output = snapshot(inputs, revision);
  assert.deepEqual(snapshot(inputs, revision), output);
  assert.equal(JSON.parse(output.get('package.json')).dependencies['@katakit/core'], '1.2.3');
  assert.equal(output.get('shared/view.ts').toString(), "import '../sources/bingo/src/view'");
  assert.equal(output.get('src/style.css').toString(), "@import '../styles/theme.css'");
  assert.ok(output.has('styles/theme.css'));
  inputs.set('examples/demos/bingo/src/view.ts', Buffer.from('new standalone'));
  inputs.set('internal/gallery/shared/view.ts', Buffer.from('new host'));
  assert.equal(verify(output).revision, revision);
  assert.equal(output.get('sources/bingo/src/view.ts').toString(), 'bingo');
  assert.notDeepEqual(snapshot(inputs, revision), output);
});

test('integrity covers additions, removals, edits and provenance', () => {
  for (const change of [
    tree => tree.set('extra', Buffer.alloc(0)),
    tree => tree.delete('styles/theme.css'),
    tree => tree.set('package.json', Buffer.from('{}')),
    tree =>
      tree.set(
        'promotion.json',
        Buffer.from(tree.get('promotion.json').toString().replace(revision, 'b'.repeat(40)))
      ),
  ]) {
    const tree = snapshot(fixture(), revision);
    change(tree);
    assert.throws(() => verify(tree), /changed outside promotion/);
  }
});

test('refuse an unpinned dependency or missing selected demo', () => {
  const inputs = fixture();
  inputs.set('scripts/gallery-pins.json', Buffer.from('{"@katakit/core":"^1.0.0"}'));
  assert.throws(() => snapshot(inputs, revision), /Missing exact/);
  const incomplete = fixture();
  incomplete.delete('examples/demos/bingo/src/view.ts');
  assert.throws(() => snapshot(incomplete, revision), /Missing public demo/);
});

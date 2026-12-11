import assert from 'node:assert/strict';
import test from 'node:test';
import { highlightCode } from '../src/syntax-highlight.ts';

test('highlights supported fences in both themes without changing copyable text', async () => {
  const code = 'const answer = "<safe>";\n';
  const tokens = await highlightCode(code, 'ts');
  assert.ok(tokens);
  assert.equal(tokens.map(line => line.map(token => token.content).join('')).join('\n'), code);
  const keyword = tokens[0].find(token => token.content === 'const');
  assert.ok(keyword?.variants.light?.color);
  assert.ok(keyword?.variants.dark?.color);
  assert.notEqual(keyword.variants.light.color, keyword.variants.dark.color);
});

test('leaves unknown code fences plain instead of failing the page', async () => {
  assert.equal(await highlightCode('plain', 'not-a-language'), null);
});

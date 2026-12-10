import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import Markdown from 'react-markdown';
import rehypeSlug from 'rehype-slug';
import remarkGfm from 'remark-gfm';
import { rehypePageLayout } from '../src/page-layout.ts';

const render = source =>
  renderToStaticMarkup(
    createElement(
      Markdown,
      {
        remarkPlugins: [remarkGfm],
        rehypePlugins: [
          rehypeSlug,
          [
            rehypePageLayout,
            {
              sourceHref: 'https://github.com/katabase-ai/katakit/blob/main/docs/pages/example.md',
              markdownHref: '/assets/example.md',
            },
          ],
        ],
      },
      source
    )
  );

test('page contents link to actual rendered IDs, including inline formatting and duplicates', () => {
  const html = render('# Example\n\nIntro.\n\n## Use `foo`\n\n### **Nested**\n\n## Use `foo`');
  assert.match(html, /<h1 id="example">Example<\/h1><aside/);
  assert.equal((html.match(/<h1 /g) ?? []).length, 1);
  assert.match(html, /href="#use-foo">Use foo<\/a>/);
  assert.match(html, /href="#use-foo-1">Use foo<\/a>/);
  assert.match(html, /<h2 id="use-foo-1">/);
  assert.match(html, /aria-label="Toggle subsections of Use foo"/);
  assert.match(html, /<details><summary[^>]*>.*?<\/summary><ul><li><a href="#nested">Nested/);
  assert.match(html, /<\/aside><div class="docs-body">\s*<p>Intro\.<\/p>/);
  assert.match(
    html,
    /href="https:\/\/github\.com\/katabase-ai\/katakit\/blob\/main\/docs\/pages\/example.md"/
  );
  assert.match(html, /href="\/assets\/example.md">View Markdown/);
});

test('skipped heading levels nest beneath their closest preceding parent', () => {
  const html = render('# Example\n\n## Parent\n\n#### Deep\n\n## Sibling');
  assert.match(html, /<details><summary[^>]*>.*?<\/summary><ul><li><a href="#deep">Deep/);
  assert.match(html, /<\/details><\/div><\/li><li><a href="#sibling">Sibling/);
});

test('short pages retain their body and source links without an empty contents menu', () => {
  const html = render('# Short page\n\nOnly a paragraph.');
  assert.doesNotMatch(html, /<nav|<details/);
  assert.match(html, /Authored-page preview/);
  assert.match(html, /<div class="docs-body">\s*<p>Only a paragraph\.<\/p>/);
});

test('code fences do not become headings and Markdown behavior survives the layout', () => {
  const html = render(
    '# Example\n\n```md\n## Not a heading\n```\n\n## Real heading\n\n| A | B |\n| - | - |\n| One | Two |\n\n[Elsewhere](other.md#part)'
  );
  assert.doesNotMatch(html, /href="#not-a-heading"/);
  assert.match(html, /<code class="language-md">## Not a heading/);
  assert.match(html, /href="#real-heading"/);
  assert.match(html, /<table>/);
  assert.match(html, /href="other.md#part"/);
});

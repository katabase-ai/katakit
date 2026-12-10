import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import Markdown from 'react-markdown';
import rehypeSlug from 'rehype-slug';
import remarkGfm from 'remark-gfm';
import { rehypePageLayout } from '../src/page-layout.ts';

const render = (source, subjectMaturity, maturity = { level: 'pure vibes' }) =>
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
              maturity,
              subjectMaturity,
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
  assert.match(
    html,
    /docs-maturity-badge--pure-vibes[^>]*><button[^>]*popoverTarget="docs-maturity-card"[^>]*><svg[^>]*aria-hidden="true"[^>]*><path[^>]*><\/path><\/svg>Pure vibes<\/button><\/span>/
  );
  assert.match(html, /id="docs-maturity-card" popover="auto" role="dialog"/);
  assert.match(html, /Documentation maturity: Pure vibes/);
  assert.match(html, /No review is claimed for this page/);
  assert.doesNotMatch(html, /<a[^>]*>Docs:|<a[^>]*>Feature:|docs-maturity-popover-note/);
  assert.match(
    html,
    /Authored-page preview[\s\S]*View Markdown<\/a><\/div><div class="docs-maturity">/
  );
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

test('empty fragment aliases remain navigable without cluttering contents or enabling raw HTML', () => {
  const html = render(
    '# Core\n\n## API reference\n\n- <a id="makekatakit"></a>[`makeKatakit`](core/make-katakit.md)\n\n<script>alert(1)</script>'
  );
  assert.match(
    html,
    /<span id="makekatakit" class="docs-fragment-alias"><\/span><a href="core\/make-katakit.md">/
  );
  assert.match(html, /href="#api-reference">API reference<\/a>/);
  assert.doesNotMatch(html, /href="#makekatakit"|<script>/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
});

test('a canonical feature page shows a separate unknown rating without rating symbol pages', () => {
  const html = render('# Core', { level: 'unknown' });
  assert.match(html, /popoverTarget="docs-maturity-card"/);
  assert.match(
    html,
    /popoverTarget="subject-maturity-card"[^>]*><svg[^>]*>.*?<\/svg>Unknown<\/button>/
  );
  assert.match(html, /Feature maturity: Unknown/);
  assert.match(html, /No feature-maturity assessment has been made/);
  assert.match(
    html,
    /href="\/contributing\/how-we-track-maturity-levels#feature-maturity">How we track maturity levels<\/a>/
  );
  assert.doesNotMatch(html, /Starter maturity|subject-maturity-note/);
});

test('starter guides use the same feature card and icon, with optional notes at the bottom', () => {
  const html = render('# Starter', {
    level: 'experimental',
    notes: 'Not tested in <a host>.',
  });
  const featureHtml = render('# Core', { level: 'experimental' });
  const featureIcon = featureHtml.match(
    /popoverTarget="subject-maturity-card"[^>]*>(<svg[\s\S]*?<\/svg>)/
  )?.[1];
  assert.ok(featureIcon);
  assert.ok(
    html.includes(
      `popoverTarget="subject-maturity-card" aria-label="About feature maturity: Experimental">${featureIcon}`
    )
  );
  assert.match(html, /<svg[^>]*>.*?<\/svg>Experimental<\/button>/);
  assert.match(html, /popoverTarget="subject-maturity-card"/);
  assert.match(html, /aria-label="About feature maturity: Experimental"/);
  assert.match(html, /id="subject-maturity-card" popover="auto" role="dialog"/);
  assert.match(html, /Feature maturity: Experimental/);
  assert.match(html, /Expect significant changes or unverified paths/);
  assert.match(html, /how-we-track-maturity-levels#feature-maturity/);
  assert.match(
    html,
    /How we track maturity levels<\/a><section class="docs-maturity-popover-note"><strong>Note<\/strong><p>Not tested in &lt;a host&gt;\.<\/p><\/section>/
  );
  assert.doesNotMatch(html, /id="docs-maturity-note"/);
});

test('documentation and subject notes retain separate cards and explanations', () => {
  const html = render(
    '# Starter',
    { level: 'beta', notes: 'Host pending.' },
    {
      level: 'reviewed',
      notes: 'Docs reviewed.',
    }
  );
  assert.match(html, /popoverTarget="docs-maturity-card"/);
  assert.match(html, /popoverTarget="subject-maturity-card"/);
  assert.match(
    html,
    /id="docs-maturity-card" popover="auto"[^>]*>[\s\S]*?Documentation maturity: Reviewed[\s\S]*?Docs reviewed\./
  );
  assert.match(
    html,
    /id="subject-maturity-card" popover="auto"[^>]*>[\s\S]*?Feature maturity: Beta[\s\S]*?Host pending\./
  );
  assert.equal((html.match(/class="docs-maturity-popover-note"/g) ?? []).length, 2);
});

test('documentation levels open a card with the guide link and optional note', () => {
  const html = render('# Title', undefined, {
    level: 'carefully edited',
    notes: 'Review is ongoing.',
  });
  assert.match(
    html,
    /popoverTarget="docs-maturity-card"[^>]*><svg[^>]*>.*?<\/svg>Carefully edited<\/button><\/span><div id="docs-maturity-card" popover="auto"/
  );
  assert.match(html, /The page was reviewed for accuracy and edited for clarity/);
  assert.match(
    html,
    /href="\/contributing\/how-we-track-maturity-levels">How we track maturity levels<\/a>/
  );
  assert.match(
    html,
    /<section class="docs-maturity-popover-note"><strong>Note<\/strong><p>Review is ongoing\.<\/p><\/section>/
  );
  assert.doesNotMatch(html, /<a[^>]*>Docs:|<a[^>]*>Feature:/);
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

import type { Maturity, SubjectMaturity } from './maturity';

// The small HTML-tree shape we inspect and create; no dependency on a renderer's private types.
type HtmlNode = {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HtmlNode[];
};

type Heading = { title: string; id: string; depth: number; children: Heading[] };

const text = (value: string): HtmlNode => ({ type: 'text', value });
const element = (
  tagName: string,
  properties: Record<string, unknown>,
  children: HtmlNode[]
): HtmlNode => ({ type: 'element', tagName, properties, children });
const content = (node: HtmlNode): string =>
  node.type === 'text'
    ? (node.value ?? '')
    : node.tagName === 'img'
      ? String(node.properties?.alt ?? '')
      : (node.children?.map(content).join('') ?? '');

const headingTree = (nodes: HtmlNode[]) => {
  const roots: Heading[] = [];
  const parents: Heading[] = [];
  const visit = (node: HtmlNode) => {
    if (/^h[2-6]$/.test(node.tagName ?? '') && typeof node.properties?.id === 'string') {
      const heading: Heading = {
        title: content(node),
        id: node.properties.id,
        depth: Number(node.tagName![1]),
        children: [],
      };
      while (parents.length && parents.at(-1)!.depth >= heading.depth) parents.pop();
      (parents.at(-1)?.children ?? roots).push(heading);
      parents.push(heading);
    }
    node.children?.forEach(visit);
  };
  nodes.forEach(visit);
  return roots;
};

const tocList = (headings: Heading[]): HtmlNode =>
  element(
    'ul',
    {},
    headings.map(heading => {
      const link = element('a', { href: `#${heading.id}` }, [text(heading.title)]);
      return element('li', {}, [
        heading.children.length
          ? element('div', { className: ['toc-section'] }, [
              link,
              element('details', {}, [
                element('summary', { ariaLabel: `Toggle subsections of ${heading.title}` }, [
                  element('span', { className: ['chevron'], ariaHidden: 'true' }, []),
                ]),
                tocList(heading.children),
              ]),
            ])
          : link,
      ]);
    })
  );

// Lucide icons inlined here so the local viewer does not need an icon dependency.
const maturityIcon = (name: 'book-open' | 'box' | 'rocket' | 'info'): HtmlNode => {
  const path = (d: string) => element('path', { d }, []);
  const icons: Record<typeof name, HtmlNode[]> = {
    'book-open': [
      path(
        'M12 5v16m8.001-2A2 2 0 0 0 22 17V5a2 2 0 0 0-1.999-2L16 3.002A5 5 0 0 0 12 5a5 5 0 0 0-4-2H4a2 2 0 0 0-2 2v12a2 2 0 0 0 1.999 2H8a5 5 0 0 1 4 2a5 5 0 0 1 4-2z'
      ),
    ],
    box: [
      path(
        'M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z'
      ),
      path('m3.3 7 8.7 5 8.7-5M12 22V12'),
    ],
    rocket: [
      path(
        'M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09'
      ),
      path(
        'M9 12a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.4 22.4 0 0 1-4 2z'
      ),
      path('M9 12H4s.55-3.03 2-4c1.62-1.08 5 .05 5 .05'),
    ],
    info: [element('circle', { cx: 12, cy: 12, r: 10 }, []), path('M12 16v-4m0-4h.01')],
  };
  return element(
    'svg',
    {
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: 2,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      ariaHidden: 'true',
    },
    icons[name]
  );
};

const maturityBadge = ({
  label,
  description,
  icon,
  level,
  notes,
  id,
  href,
}: {
  label: string;
  description: string;
  icon: 'book-open' | 'box' | 'rocket';
  level: string;
  notes?: string;
  id: string;
  href: string;
}): HtmlNode[] => [
  element(
    'span',
    { className: ['docs-maturity-badge', `docs-maturity-badge--${level.replaceAll(' ', '-')}`] },
    [
      element('a', { href }, [
        maturityIcon(icon),
        text(`${label}: ${level[0].toUpperCase()}${level.slice(1)}`),
      ]),
      ...(notes
        ? [
            element(
              'button',
              {
                type: 'button',
                className: [
                  'docs-maturity-info',
                  ...(id === 'subject-maturity-note' ? ['docs-maturity-info--subject'] : []),
                ],
                popoverTarget: id,
                ariaLabel: `Show ${description} maturity note`,
              },
              [maturityIcon('info')]
            ),
          ]
        : []),
    ]
  ),
  ...(notes
    ? [
        element(
          'div',
          {
            id,
            popover: 'auto',
            className: [
              'docs-maturity-popover',
              ...(id === 'subject-maturity-note' ? ['docs-maturity-popover--subject'] : []),
            ],
          },
          [text(notes)]
        ),
      ]
    : []),
];

/**
 * Run after rehype-slug: the contents links use the exact IDs of the rendered headings,
 * including duplicate titles and inline Markdown. Keep title/sidebar/body in reading order;
 * CSS moves the sidebar into the right-hand column only when there is room.
 */
export const rehypePageLayout =
  ({
    sourceHref,
    markdownHref,
    maturity,
    subjectMaturity,
  }: {
    sourceHref: string;
    markdownHref: string;
    maturity: Maturity;
    subjectMaturity?: SubjectMaturity;
  }) =>
  (tree: HtmlNode) => {
    const nodes = tree.children ?? [];
    const title = nodes.find(node => node.tagName === 'h1');
    const headings = headingTree(nodes);
    const sidebar = element('aside', { className: ['docs-page-sidebar'] }, [
      ...(headings.length
        ? [
            element('nav', { className: ['docs-toc'], ariaLabel: 'On this page' }, [
              element('p', { className: ['docs-toc-title'] }, [text('On this page')]),
              tocList(headings),
            ]),
          ]
        : []),
      element('div', { className: ['docs-provenance'] }, [
        element('span', {}, [text('Authored-page preview')]),
        element('a', { href: sourceHref }, [text('Source on GitHub')]),
        element('a', { href: markdownHref }, [text('View Markdown')]),
      ]),
      element('div', { className: ['docs-maturity'] }, [
        ...maturityBadge({
          label: 'Docs',
          description: 'documentation',
          icon: 'book-open',
          ...maturity,
          id: 'docs-maturity-note',
          href: '/contributing/how-we-track-maturity-levels',
        }),
        ...(subjectMaturity
          ? maturityBadge({
              label: subjectMaturity.kind === 'feature' ? 'Feature' : 'Starter',
              description: subjectMaturity.kind,
              icon: subjectMaturity.kind === 'feature' ? 'box' : 'rocket',
              ...subjectMaturity,
              id: 'subject-maturity-note',
              href: '/contributing/how-we-track-maturity-levels#feature-and-starter-maturity',
            })
          : []),
      ]),
    ]);
    tree.children = [
      ...(title ? [title] : []),
      sidebar,
      element(
        'div',
        { className: ['docs-body'] },
        nodes.filter(node => node !== title)
      ),
    ];
  };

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

const maturityBadge = ({
  label,
  description,
  level,
  notes,
  id,
  href,
}: {
  label: string;
  description: string;
  level: string;
  notes?: string;
  id: string;
  href: string;
}): HtmlNode[] => [
  element(
    'span',
    { className: ['docs-maturity-badge', `docs-maturity-badge--${level.replaceAll(' ', '-')}`] },
    [
      element('a', { href }, [text(`${label}: ${level[0].toUpperCase()}${level.slice(1)}`)]),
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
              [text('ⓘ')]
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
          ...maturity,
          id: 'docs-maturity-note',
          href: '/contributing/how-we-track-maturity-levels',
        }),
        ...(subjectMaturity
          ? maturityBadge({
              label: subjectMaturity.kind === 'feature' ? 'Feature' : 'Starter',
              description: subjectMaturity.kind,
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

import {
  Fragment,
  StrictMode,
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
} from 'react';
import { createRoot } from 'react-dom/client';
import {
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  Outlet,
  RouterProvider,
  redirect,
  useLocation,
} from '@tanstack/react-router';
import Markdown from 'react-markdown';
import rehypeSlug from 'rehype-slug';
import remarkGfm from 'remark-gfm';
import { rehypePageLayout } from './page-layout';
import { cachedHighlight, highlightCode } from './syntax-highlight';
import { parseMaturity } from './maturity';
import nav from './nav.json';
import { WidgetPreviewImage } from './widget-previews';
import './style.css';

type NavItem = { label: string; slug?: string; children?: NavItem[] };
const tree: NavItem[] = nav;
const sources = import.meta.glob('../pages/**/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;
const markdownUrls = import.meta.glob('../pages/**/*.md', {
  query: '?url&no-inline',
  import: 'default',
  eager: true,
}) as Record<string, string>;
const pages = Object.fromEntries(
  Object.entries(sources).map(([path, text]) => [
    path
      .replace('../pages/', '')
      .replace(/\/README\.md$/, '')
      .replace(/\.md$/, ''),
    parseMaturity(text),
  ])
);
const landingPages = new Set(
  Object.keys(sources)
    .filter(path => path.endsWith('/README.md'))
    .map(path => path.replace('../pages/', '').replace(/\/README\.md$/, ''))
);

const firstPage = (items: NavItem[]): string => {
  for (const item of items) {
    if (item.slug) return item.slug;
    const first = firstPage(item.children ?? []);
    if (first) return first;
  }
  return '';
};

const NavLabel = ({ item }: { item: NavItem }) =>
  item.slug ? (
    <Link
      to="/$"
      params={{ _splat: item.slug }}
      activeOptions={{ exact: true }}
      activeProps={{ 'aria-current': 'page' }}
    >
      {item.label}
    </Link>
  ) : (
    <span className="nav-group">{item.label}</span>
  );

// A navigation parent can contain pages whose URL belongs to another directory.
const containsPath = (item: NavItem, pathname: string): boolean =>
  pathname === `/${item.slug}` ||
  (item.children ?? []).some(child => containsPath(child, pathname));

const NavBranch = ({ item, idPrefix }: { item: NavItem; idPrefix: string }) => {
  const pathname = useLocation({ select: location => location.pathname });
  const inSection = containsPath(item, pathname);
  const [expanded, setExpanded] = useState(inSection);
  useEffect(() => {
    if (inSection) setExpanded(true);
  }, [inSection]);
  const childrenId = `${idPrefix}-${(item.slug ?? item.label).replace(/[^a-z\d-]/gi, '-')}`;
  return (
    <>
      <div className="nav-row">
        <NavLabel item={item} />
        <button
          type="button"
          className="site-button site-button--ghost site-button--icon nav-toggle"
          aria-label={`${expanded ? 'Collapse' : 'Expand'} ${item.label}`}
          aria-expanded={expanded}
          aria-controls={childrenId}
          onClick={() => setExpanded(value => !value)}
        >
          <span className="chevron" aria-hidden="true" />
        </button>
      </div>
      <div id={childrenId} hidden={!expanded}>
        <NavItems items={item.children ?? []} idPrefix={idPrefix} />
      </div>
    </>
  );
};

const NavItems = ({ items, idPrefix }: { items: NavItem[]; idPrefix: string }) => {
  return (
    <ul>
      {items.map(item => (
        <li key={item.slug ?? item.label}>
          {item.children?.length ? (
            <NavBranch item={item} idPrefix={idPrefix} />
          ) : (
            <NavLabel item={item} />
          )}
        </li>
      ))}
    </ul>
  );
};

const ThemeToggle = () => {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const selected = document.documentElement.dataset.theme;
    return selected === 'light' || selected === 'dark'
      ? selected
      : window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light';
  });

  useEffect(() => {
    const preference = window.matchMedia('(prefers-color-scheme: dark)');
    const followSystem = () => {
      if (!document.documentElement.hasAttribute('data-theme')) {
        setTheme(preference.matches ? 'dark' : 'light');
      }
    };
    preference.addEventListener('change', followSystem);
    return () => preference.removeEventListener('change', followSystem);
  }, []);

  const toggle = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    setTheme(next);
    try {
      localStorage.setItem('katakit-docs-theme', next);
    } catch {
      /* Keep the choice for this page. */
    }
  };

  return (
    <span className="theme-control">
      <button
        type="button"
        className="site-button site-button--border site-button--icon theme-toggle"
        aria-label="Toggle color theme"
        aria-describedby="theme-tooltip"
        onClick={toggle}
      >
        {theme === 'dark' ? (
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" />
          </svg>
        ) : (
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M20.3 15.6A8.5 8.5 0 0 1 8.4 3.7a8.5 8.5 0 1 0 11.9 11.9Z" />
          </svg>
        )}
      </button>
      <span className="theme-tooltip" id="theme-tooltip" role="tooltip">
        Switch to {theme === 'dark' ? 'light' : 'dark'} mode
      </span>
    </span>
  );
};

const Layout = () => {
  const pathname = useLocation({ select: location => location.pathname });
  return (
    <div className="site">
      <a className="skip-link" href="#content">
        Skip to content
      </a>
      <header className="site-header">
        <Link to="/" className="brand">
          Katakit <span>Documentation</span>
        </Link>
        <div className="header-actions">
          <ThemeToggle />
          <a href="https://github.com/katabase-ai/katakit">Source on GitHub</a>
        </div>
      </header>
      <div className="site-body">
        <nav className="site-nav" aria-label="Documentation">
          <div className="desktop-nav">
            <NavItems items={tree} idPrefix="desktop" />
          </div>
          <details className="mobile-nav" key={pathname}>
            <summary>Katakit documentation: Table of contents.</summary>
            <NavItems items={tree} idPrefix="mobile" />
          </details>
        </nav>
        <main id="content" tabIndex={-1}>
          <Outlet />
        </main>
      </div>
    </div>
  );
};

// Convert Markdown's relative .md targets into URLs independent of the renderer.
const pageHref = (href: string, slug: string) => {
  if (/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(href) || href.startsWith('/')) return href;
  const sourcePath = landingPages.has(slug) ? `${slug}/README.md` : `${slug}.md`;
  const url = new URL(href, `https://docs.local/${sourcePath}`);
  const pathname = url.pathname
    .replace(/\/README\.md$/, '')
    .replace(/\.md$/, '')
    .replace(/\/$/, '');
  return `${pathname}${url.search}${url.hash}`;
};

const CopyableCodeBlock = ({
  children,
  label = 'Copy code',
}: ComponentProps<'pre'> & { label?: string }) => {
  const ref = useRef<HTMLPreElement>(null);
  const tooltipId = useId();
  const [status, setStatus] = useState<'idle' | 'copied' | 'error'>('idle');

  useEffect(() => {
    if (status !== 'copied') return;
    const timeout = window.setTimeout(() => setStatus('idle'), 2000);
    return () => window.clearTimeout(timeout);
  }, [status]);

  const feedback =
    status === 'copied'
      ? 'Copied!'
      : status === 'error'
        ? 'Could not copy. Select the text and copy it manually.'
        : '';

  const copy = async () => {
    if (!ref.current) return;
    setStatus('idle');
    try {
      await navigator.clipboard.writeText(ref.current.textContent ?? '');
      setStatus('copied');
    } catch {
      setStatus('error');
    }
  };

  return (
    <div className="copyable-code">
      <div className="copyable-code-controls" data-status={status}>
        <button
          type="button"
          className="copyable-code-button"
          aria-label={label}
          aria-describedby={tooltipId}
          onClick={copy}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            {status === 'copied' ? (
              <path d="m5 12 4 4L19 6" />
            ) : status === 'error' ? (
              <>
                <circle cx="12" cy="12" r="9" />
                <path d="M12 7v6m0 4h.01" />
              </>
            ) : (
              <>
                <rect x="8" y="8" width="12" height="12" rx="2" />
                <path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" />
              </>
            )}
          </svg>
        </button>
        <span className="copyable-code-tooltip" id={tooltipId} role="tooltip">
          {feedback || label}
        </span>
        <span className="copyable-code-status" role="status">
          {feedback}
        </span>
      </div>
      <pre ref={ref}>{children}</pre>
    </div>
  );
};

const PromptCodeBlock = ({ children }: ComponentProps<'pre'>) => (
  <CopyableCodeBlock label="Copy prompt">{children}</CopyableCodeBlock>
);

const HighlightedCode = ({ code, language }: { code: string; language: string }) => {
  const [tokens, setTokens] = useState(() => cachedHighlight(code, language));

  useEffect(() => {
    let active = true;
    void (async () => {
      const value = await highlightCode(code, language);
      if (active) setTokens(value);
    })();
    return () => {
      active = false;
    };
  }, [code, language]);

  if (!tokens) return <code className={`language-${language}`}>{code}</code>;
  return (
    <code className={`language-${language}`}>
      {tokens.map((line, index) => (
        <Fragment key={index}>
          {index > 0 && '\n'}
          {line.map((token, offset) => (
            <span
              key={offset}
              className="syntax-token"
              style={
                {
                  '--shiki-light': token.variants.light?.color,
                  '--shiki-dark': token.variants.dark?.color,
                  fontStyle:
                    token.variants.light?.fontStyle && token.variants.light.fontStyle & 1
                      ? 'italic'
                      : undefined,
                  fontWeight:
                    token.variants.light?.fontStyle && token.variants.light.fontStyle & 2
                      ? 'bold'
                      : undefined,
                  textDecoration:
                    token.variants.light?.fontStyle && token.variants.light.fontStyle & 4
                      ? 'underline'
                      : undefined,
                } as CSSProperties
              }
            >
              {token.content}
            </span>
          ))}
        </Fragment>
      ))}
    </code>
  );
};

const Page = () => {
  const { _splat: slug = '' } = pageRoute.useParams();
  const source = pages[slug];
  const sourcePath = landingPages.has(slug) ? `${slug}/README.md` : `${slug}.md`;
  useEffect(() => {
    let frame = 0;
    let hideTimer = 0;
    let pinnedCard: HTMLElement | null = null;
    const cardFor = (trigger: HTMLElement) =>
      document.getElementById(trigger.getAttribute('popovertarget') ?? '');
    const triggerFor = (card: HTMLElement) =>
      card.previousElementSibling?.querySelector<HTMLElement>('.docs-maturity-trigger');
    const cancelHide = () => {
      window.clearTimeout(hideTimer);
      hideTimer = 0;
    };
    const hoveredPart = (target: EventTarget | null) => {
      if (!(target instanceof Element)) return null;
      const trigger = target.closest<HTMLElement>('.docs-maturity-trigger');
      const card = trigger
        ? cardFor(trigger)
        : target.closest<HTMLElement>('.docs-maturity-popover');
      return card ? { card, trigger: trigger ?? triggerFor(card) } : null;
    };
    const onPointerOver = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') return;
      const part = hoveredPart(event.target);
      if (!part) return;
      cancelHide();
      if (part.trigger?.contains(event.target as Node) && !part.card.matches(':popover-open'))
        part.card.showPopover();
    };
    const onPointerOut = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') return;
      const part = hoveredPart(event.target);
      if (!part || !part.card.matches(':popover-open')) return;
      if (
        event.relatedTarget instanceof Node &&
        (part.card.contains(event.relatedTarget) || part.trigger?.contains(event.relatedTarget))
      )
        return;
      cancelHide();
      // The caret sits in a small gap between the pill and card; allow crossing it.
      hideTimer = window.setTimeout(() => {
        if (part.card.isConnected && part.card !== pinnedCard) part.card.hidePopover();
      }, 180);
    };
    const onClick = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return;
      const trigger = event.target.closest<HTMLElement>('.docs-maturity-trigger');
      const card = trigger && cardFor(trigger);
      if (!card) return;
      cancelHide();
      if (card.matches(':popover-open') && pinnedCard !== card) {
        // Clicking a hover-open card pins it instead of toggling it shut.
        event.preventDefault();
        pinnedCard = card;
      } else {
        pinnedCard = pinnedCard === card ? null : card;
      }
    };
    const onToggle = (event: Event) => {
      if (event.target === pinnedCard && (event as ToggleEvent).newState === 'closed')
        pinnedCard = null;
      positionCarets();
    };
    const positionCarets = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        for (const card of document.querySelectorAll<HTMLElement>(
          '.docs-maturity-popover:popover-open'
        )) {
          const trigger =
            card.previousElementSibling?.querySelector<HTMLElement>('.docs-maturity-trigger');
          if (!trigger) continue;
          const popoverBounds = card.getBoundingClientRect();
          const triggerBounds = trigger.getBoundingClientRect();
          card.dataset.side = popoverBounds.bottom <= triggerBounds.top ? 'top' : 'bottom';
          const caretX = triggerBounds.left + triggerBounds.width / 2 - popoverBounds.left;
          card.style.setProperty(
            '--maturity-caret-x',
            `${Math.max(12, Math.min(popoverBounds.width - 12, caretX))}px`
          );
        }
      });
    };
    document.addEventListener('pointerover', onPointerOver);
    document.addEventListener('pointerout', onPointerOut);
    document.addEventListener('click', onClick);
    document.addEventListener('toggle', onToggle, true);
    window.addEventListener('resize', positionCarets);
    window.addEventListener('scroll', positionCarets, true);
    return () => {
      cancelAnimationFrame(frame);
      cancelHide();
      document.removeEventListener('pointerover', onPointerOver);
      document.removeEventListener('pointerout', onPointerOut);
      document.removeEventListener('click', onClick);
      document.removeEventListener('toggle', onToggle, true);
      window.removeEventListener('resize', positionCarets);
      window.removeEventListener('scroll', positionCarets, true);
    };
  }, [slug]);
  if (!source)
    return (
      <article className="prose">
        <h1>Page not found</h1>
        <p>Choose a page from the navigation.</p>
      </article>
    );
  return (
    <article className="prose" key={slug}>
      <Markdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[
          rehypeSlug,
          [
            rehypePageLayout,
            {
              sourceHref: `https://github.com/katabase-ai/katakit/blob/main/docs/pages/${sourcePath}`,
              markdownHref: markdownUrls[`../pages/${sourcePath}`],
              documentationMaturity: source.documentationMaturity,
              featureMaturity: source.featureMaturity,
            },
          ],
        ]}
        components={{
          pre: slug === 'getting-started' ? PromptCodeBlock : CopyableCodeBlock,
          code: ({ className, children }) => {
            const language = /^language-([\w-]+)$/.exec(className ?? '')?.[1];
            return language && typeof children === 'string' ? (
              <HighlightedCode code={children} language={language} />
            ) : (
              <code className={className}>{children}</code>
            );
          },
          a: ({ href = '', ...props }) => <a {...props} href={pageHref(href, slug)} />,
          img: ({ node: _node, ...props }) => <WidgetPreviewImage {...props} />,
          p: ({ node, children, ...props }) =>
            node?.children.some(child => child.type === 'element' && child.tagName === 'img') ? (
              <div {...props}>{children}</div>
            ) : (
              <p {...props}>{children}</p>
            ),
          input: props => <input {...props} aria-hidden="true" tabIndex={-1} />,
        }}
      >
        {source.markdown}
      </Markdown>
    </article>
  );
};

const rootRoute = createRootRoute({ component: Layout });
const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  beforeLoad: () => {
    throw redirect({ to: '/$', params: { _splat: firstPage(tree) } });
  },
});
const pageRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '$',
  beforeLoad: ({ params, location }) => {
    if (params._splat === 'getting-started/react')
      throw redirect({ href: `/reference/react${location.hash ? `#${location.hash}` : ''}` });
  },
  component: Page,
});
const routeTree = rootRoute.addChildren([indexRoute, pageRoute]);
const router = createRouter({ routeTree });
declare module '@tanstack/react-router' {
  // TanStack Router merges this interface to register route types globally.
  // oxlint-disable-next-line typescript/consistent-type-definitions
  interface Register {
    router: typeof router;
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>
);

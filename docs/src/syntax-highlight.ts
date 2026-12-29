import type { BundledLanguage } from 'shiki/bundle/web';

type Tokens = Awaited<ReturnType<(typeof import('shiki/bundle/web'))['codeToTokensWithThemes']>>;

const results = new Map<string, Tokens>();
const pending = new Map<string, Promise<Tokens | null>>();

/** Share Shiki's language/theme loading across blocks and page visits. Unknown fences stay plain. */
export const highlightCode = (code: string, language: string): Promise<Tokens | null> => {
  const key = `${language}\0${code}`;
  const cached = results.get(key);
  if (cached) return Promise.resolve(cached);
  const inFlight = pending.get(key);
  if (inFlight) return inFlight;

  const task = (async () => {
    try {
      const { bundledLanguages, codeToTokensWithThemes } = await import('shiki/bundle/web');
      if (!(language in bundledLanguages)) return null;
      const tokens = await codeToTokensWithThemes(code, {
        lang: language as BundledLanguage,
        themes: { light: 'github-light', dark: 'github-dark' },
      });
      results.set(key, tokens);
      return tokens;
    } catch {
      return null;
    } finally {
      pending.delete(key);
    }
  })();
  pending.set(key, task);
  return task;
};

export const cachedHighlight = (code: string, language: string): Tokens | null =>
  results.get(`${language}\0${code}`) ?? null;

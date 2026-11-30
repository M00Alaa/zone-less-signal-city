/** Supported UI languages. English is the default and lives at the site root; Arabic lives under /ar. */
export type Lang = 'en' | 'ar';

/** A value that exists in both languages (string by default, any shape allowed). */
export type L<T = string> = Readonly<Record<Lang, T>>;

export const LANGS: readonly Lang[] = ['en', 'ar'];
export const DEFAULT_LANG: Lang = 'en';
export const AR_PREFIX = '/ar';

/** Language encoded in a URL path: anything under /ar is Arabic, everything else English. */
export function langFromPath(path: string): Lang {
  return path === AR_PREFIX || path.startsWith(AR_PREFIX + '/') || path.startsWith(AR_PREFIX + '?') || path.startsWith(AR_PREFIX + '#') ? 'ar' : 'en';
}

/** Strips the /ar prefix: "/ar/work/vult" -> "/work/vult", "/ar" -> "/". */
export function neutralPath(path: string): string {
  if (langFromPath(path) !== 'ar') return path || '/';
  const rest = path.slice(AR_PREFIX.length);
  return rest === '' || rest.startsWith('?') || rest.startsWith('#') ? '/' + rest : rest;
}

/** Adds the language prefix to a language-neutral path. */
export function localizedPath(path: string, lang: Lang): string {
  const p = path.startsWith('/') ? path : '/' + path;
  if (lang === 'en') return p;
  return p === '/' ? AR_PREFIX : AR_PREFIX + p;
}

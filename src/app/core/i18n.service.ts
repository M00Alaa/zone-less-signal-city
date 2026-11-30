import { DOCUMENT, Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { L, Lang, localizedPath } from './lang';
import { UI, fill } from '../data/ui';

const ARABIC_FONT = '/fonts/plex-arabic-400.woff2';

/**
 * Current language. Driven by the URL (/ar/... = Arabic), set by the route guard in app.routes.ts
 * before any page renders, so prerendered HTML already ships with the right lang/dir.
 */
@Injectable({ providedIn: 'root' })
export class I18n {
  private readonly doc = inject(DOCUMENT);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  readonly lang = signal<Lang>('en');
  readonly dir = computed(() => (this.lang() === 'ar' ? 'rtl' : 'ltr'));
  /** Interface strings for the current language. */
  readonly ui = computed(() => UI[this.lang()]);

  setLang(lang: Lang): void {
    this.lang.set(lang);
    const html = this.doc.documentElement;
    html.setAttribute('lang', lang);
    html.setAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');
    this.syncFontPreload(lang);
  }

  /** Picks the current-language side of a bilingual value. */
  t<T>(value: L<T>): T {
    return value[this.lang()];
  }

  /** Language-prefixed router path ("/work" -> "/ar/work" in Arabic). */
  link(path: string): string {
    return localizedPath(path, this.lang());
  }

  fill(template: string, values: Record<string, string>): string {
    return fill(template, values);
  }

  /** Remembers an explicit language choice (read by the inline script in index.html). */
  remember(lang: Lang): void {
    if (!this.browser) return;
    try {
      localStorage.setItem('zl:lang', lang);
    } catch {
      /* storage disabled */
    }
  }

  private syncFontPreload(lang: Lang): void {
    const head = this.doc.head;
    let link = head.querySelector<HTMLLinkElement>('link[data-font="ar"]');
    if (lang !== 'ar') {
      link?.remove();
      return;
    }
    if (link) return;
    link = this.doc.createElement('link');
    link.rel = 'preload';
    link.as = 'font';
    link.type = 'font/woff2';
    link.href = ARABIC_FONT;
    link.crossOrigin = 'anonymous';
    link.setAttribute('data-font', 'ar');
    head.appendChild(link);
  }
}

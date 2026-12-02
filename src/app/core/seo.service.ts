import { DOCUMENT, Injectable, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { PROFILE, SITE } from '../data/profile';
import { I18n } from './i18n.service';
import { localizedPath } from './lang';

export interface SeoData {
  title: string;
  description: string;
  /** Language-neutral path, e.g. "/work". */
  path: string;
}

@Injectable({ providedIn: 'root' })
export class SeoService {
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly doc = inject(DOCUMENT);
  private readonly i18n = inject(I18n);

  set({ title, description, path }: SeoData): void {
    const lang = this.i18n.lang();
    const ui = this.i18n.ui();
    const fullTitle = path === '/' ? title : `${title} · ${this.i18n.t(PROFILE.name)}`;
    const abs = (p: string) => `${SITE.url}${p === '/' ? '/' : p}`;
    const url = abs(localizedPath(path, lang));
    const image = `${SITE.url}/og-image-v4.jpg`;

    this.title.setTitle(fullTitle);
    const tags: Record<string, string> = {
      description,
      'og:title': fullTitle,
      'og:description': description,
      'og:url': url,
      'og:image': image,
      'og:image:alt': 'Mohamed Alaa, Angular Frontend Developer',
      'og:type': path === '/' ? 'profile' : 'website',
      'og:locale': ui.seo.ogLocale,
      'og:locale:alternate': lang === 'ar' ? 'en_US' : 'ar_EG',
      'twitter:title': fullTitle,
      'twitter:description': description,
      'twitter:image': image,
    };
    for (const [key, content] of Object.entries(tags)) {
      const attr = key.startsWith('og:') ? 'property' : 'name';
      this.meta.updateTag({ [attr]: key, content }, `${attr}="${key}"`);
    }
    this.meta.removeTag('name="robots"');

    this.link('canonical', url);
    this.link('alternate', abs(localizedPath(path, 'en')), 'en');
    this.link('alternate', abs(localizedPath(path, 'ar')), 'ar');
    this.link('alternate', abs(localizedPath(path, 'en')), 'x-default');
  }

  private link(rel: string, href: string, hreflang?: string): void {
    const sel = hreflang ? `link[rel="${rel}"][hreflang="${hreflang}"]` : `link[rel="${rel}"]:not([hreflang])`;
    let el = this.doc.head.querySelector<HTMLLinkElement>(sel);
    if (!el) {
      el = this.doc.createElement('link');
      el.rel = rel;
      if (hreflang) el.hreflang = hreflang;
      this.doc.head.appendChild(el);
    }
    el.href = href;
  }
}

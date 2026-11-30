import { DOCUMENT, Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

export type Theme = 'dark' | 'light';
const THEME_COLOR: Record<Theme, string> = { dark: '#060b18', light: '#f5f7fb' };

/**
 * Dark (default) / light theme. The inline script in index.html applies the saved theme
 * to <html data-theme> before first paint, so there is never a flash; this service only
 * reads it back and handles the toggle (with a View Transition where supported).
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly doc = inject(DOCUMENT);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  readonly theme = signal<Theme>(
    this.browser && this.doc.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark',
  );

  toggle(origin?: { x: number; y: number }): void {
    if (!this.browser) return;
    const next: Theme = this.theme() === 'dark' ? 'light' : 'dark';
    const html = this.doc.documentElement;
    const apply = () => {
      this.theme.set(next);
      html.setAttribute('data-theme', next);
      html.style.colorScheme = next;
      this.doc.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[next]);
    };
    try {
      localStorage.setItem('zl:theme', next);
    } catch {
      /* storage disabled */
    }

    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const doc = this.doc as Document & { startViewTransition?: (cb: () => void) => { finished: Promise<void> } };
    if (reduce || typeof doc.startViewTransition !== 'function') {
      apply();
      return;
    }
    // Circular reveal from the toggle button.
    const x = origin?.x ?? innerWidth / 2;
    const y = origin?.y ?? 0;
    html.style.setProperty('--vt-x', `${x}px`);
    html.style.setProperty('--vt-y', `${y}px`);
    html.style.setProperty('--vt-r', `${Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))}px`);
    html.classList.add('theme-vt');
    const t = doc.startViewTransition(apply);
    t.finished.finally(() => html.classList.remove('theme-vt'));
  }
}

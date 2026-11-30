import { Directive, ElementRef, Renderer2, afterNextRender, inject, input } from '@angular/core';
import { motionAllowed } from '../core/motion';

const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<>/{}[]#$%&*+=';
/** Arabic text scrambles with Arabic letters so the letters keep joining naturally (RTL). */
const GLYPHS_AR = 'ابتثجحخدذرزسشصضطظعغفقكلمنهوي';
const ARABIC = /[\u0600-\u06FF]/;

/**
 * "Decrypt" reveal: random glyphs settle into the real text.
 * The real text stays in the DOM (SEO, screen readers, LCP); the scramble is an
 * aria-hidden overlay positioned on top, so nothing reflows (no layout shift).
 */
@Directive({ selector: '[appDecrypt]', host: { class: 'decrypt' } })
export class Decrypt {
  readonly appDecrypt = input<number, unknown>(700, {
    transform: (v: unknown) => (v === '' || v == null ? 700 : Number(v)),
  });
  readonly decryptDelay = input(0);

  constructor() {
    const host = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;
    const r = inject(Renderer2);
    const allowed = motionAllowed();

    afterNextRender(() => {
      if (!allowed) return;
      const text = (host.textContent ?? '').trim();
      const glyphs = ARABIC.test(text) ? GLYPHS_AR : GLYPHS;
      const overlay = r.createElement('span') as HTMLSpanElement;
      overlay.className = 'decrypt__overlay';
      overlay.setAttribute('aria-hidden', 'true');
      host.appendChild(overlay);
      host.classList.add('is-decrypting');

      const duration = this.appDecrypt();
      // If the first-visit intro is playing, start right as it hands over to the hero.
      const root = document.documentElement;
      const introWait = root.classList.contains('intro') && !root.classList.contains('intro-done') ? Math.max(0, 800 - performance.now()) : 0;
      const start = performance.now() + this.decryptDelay() + introWait;
      const frame = (now: number) => {
        const p = Math.min(1, Math.max(0, (now - start) / duration));
        const settled = Math.floor(p * text.length);
        let out = '';
        for (let i = 0; i < text.length; i++) {
          const ch = text[i];
          out += i < settled || ch === ' ' ? ch : glyphs[(Math.random() * glyphs.length) | 0];
        }
        overlay.textContent = out;
        if (p < 1) requestAnimationFrame(frame);
        else {
          host.classList.remove('is-decrypting');
          overlay.remove();
        }
      };
      requestAnimationFrame(frame);
    });
  }
}

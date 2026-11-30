import { DestroyRef, Directive, ElementRef, afterNextRender, inject } from '@angular/core';
import { motionAllowed } from '../core/motion';

/**
 * Scroll reveal. Content is fully visible in the prerendered HTML; only once the
 * app is running in a motion-friendly browser do below-the-fold elements get
 * hidden and then revealed as they enter the viewport (opacity + transform only).
 */
@Directive({ selector: '[appReveal]', host: { class: 'reveal' } })
export class Reveal {
  constructor() {
    const el = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;
    const destroyRef = inject(DestroyRef);
    const allowed = motionAllowed();

    afterNextRender(() => {
      if (!allowed || !('IntersectionObserver' in window)) return;
      const r = el.getBoundingClientRect();
      if (r.top < window.innerHeight * 0.95) return; // already on screen: never hide it
      el.classList.add('reveal--armed');
      const io = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              el.classList.add('reveal--in');
              io.disconnect();
            }
          }
        },
        { rootMargin: '0px 0px -8% 0px', threshold: 0.05 },
      );
      io.observe(el);
      destroyRef.onDestroy(() => io.disconnect());
    });
  }
}

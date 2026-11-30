import { DestroyRef, Directive, ElementRef, afterNextRender, inject } from '@angular/core';
import { finePointer, motionAllowed } from '../core/motion';

/**
 * 3D tilt + moving spotlight. Writes CSS custom properties only (transform and a
 * radial gradient), so it stays on the compositor and never triggers layout.
 * Desktop pointers only; disabled under prefers-reduced-motion.
 */
@Directive({ selector: '[appTilt]', host: { class: 'tilt' } })
export class Tilt {
  constructor() {
    const el = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;
    const destroyRef = inject(DestroyRef);
    const allowed = motionAllowed();

    afterNextRender(() => {
      if (!allowed || !finePointer()) return;
      let raf = 0;
      let rect: DOMRect | null = null;

      const move = (e: PointerEvent) => {
        rect ??= el.getBoundingClientRect();
        const x = (e.clientX - rect.left) / rect.width;
        const y = (e.clientY - rect.top) / rect.height;
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => {
          el.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
          el.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
          el.style.setProperty('--ry', `${((x - 0.5) * 10).toFixed(2)}deg`);
          el.style.setProperty('--rx', `${((0.5 - y) * 8).toFixed(2)}deg`);
        });
      };
      const enter = () => {
        rect = el.getBoundingClientRect();
        el.classList.add('is-tilting');
      };
      const leave = () => {
        cancelAnimationFrame(raf);
        rect = null;
        el.classList.remove('is-tilting');
        el.style.setProperty('--rx', '0deg');
        el.style.setProperty('--ry', '0deg');
      };

      el.addEventListener('pointerenter', enter);
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerleave', leave);
      destroyRef.onDestroy(() => {
        cancelAnimationFrame(raf);
        el.removeEventListener('pointerenter', enter);
        el.removeEventListener('pointermove', move);
        el.removeEventListener('pointerleave', leave);
      });
    });
  }
}

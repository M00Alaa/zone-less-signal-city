import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, inject, viewChild } from '@angular/core';
import { finePointer, motionAllowed } from '../core/motion';

/**
 * Cursor-reactive grid background + custom cursor ring (desktop only).
 * One passive pointermove listener, rAF-throttled, writes transforms / CSS vars only.
 */
@Component({
  selector: 'app-ambient',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
  template: `
    <div class="ambient-grid" #grid></div>
    <div class="cursor-ring" #ring></div>
  `,
})
export class Ambient {
  private readonly grid = viewChild.required<ElementRef<HTMLDivElement>>('grid');
  private readonly ring = viewChild.required<ElementRef<HTMLDivElement>>('ring');

  constructor() {
    const destroyRef = inject(DestroyRef);
    const allowed = motionAllowed();

    afterNextRender(() => {
      if (!allowed || !finePointer()) return;
      const root = document.documentElement;
      const grid = this.grid().nativeElement;
      const ring = this.ring().nativeElement;
      root.classList.add('has-cursor');

      let tx = innerWidth / 2;
      let ty = innerHeight / 2;
      let x = tx;
      let y = ty;
      let raf = 0;
      let running = false;

      const loop = () => {
        x += (tx - x) * 0.22;
        y += (ty - y) * 0.22;
        ring.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        grid.style.setProperty('--cx', `${tx}px`);
        grid.style.setProperty('--cy', `${ty}px`);
        if (Math.abs(tx - x) > 0.3 || Math.abs(ty - y) > 0.3) raf = requestAnimationFrame(loop);
        else running = false;
      };
      const move = (e: PointerEvent) => {
        tx = e.clientX;
        ty = e.clientY;
        root.classList.add('cursor-on');
        const t = e.target as Element | null;
        ring.classList.toggle('is-hover', !!t?.closest('a, button, input, textarea, select, label, [role="button"]'));
        if (!running) {
          running = true;
          raf = requestAnimationFrame(loop);
        }
      };
      const leave = () => root.classList.remove('cursor-on');
      const down = () => ring.classList.add('is-down');
      const up = () => ring.classList.remove('is-down');

      addEventListener('pointermove', move, { passive: true });
      document.addEventListener('pointerleave', leave);
      addEventListener('pointerdown', down, { passive: true });
      addEventListener('pointerup', up, { passive: true });
      destroyRef.onDestroy(() => {
        cancelAnimationFrame(raf);
        removeEventListener('pointermove', move);
        document.removeEventListener('pointerleave', leave);
        removeEventListener('pointerdown', down);
        removeEventListener('pointerup', up);
      });
    });
  }
}

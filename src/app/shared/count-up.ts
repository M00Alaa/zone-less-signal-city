import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, inject, input, linkedSignal } from '@angular/core';
import { motionAllowed } from '../core/motion';

/**
 * Animated stat. The real number is prerendered; in the browser it counts up
 * from zero the first time it scrolls into view. tabular-nums = no width jitter.
 */
@Component({
  selector: 'app-count-up',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'count-up' },
  template: `<span class="count-up__num">{{ shown() }}{{ suffix() }}</span>`,
})
export class CountUp {
  readonly value = input.required<number>();
  readonly suffix = input('');
  protected readonly shown = linkedSignal(() => this.value());

  constructor() {
    const el = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;
    const destroyRef = inject(DestroyRef);
    const allowed = motionAllowed();

    afterNextRender(() => {
      if (!allowed || !('IntersectionObserver' in window)) return;
      const io = new IntersectionObserver(
        ([entry]) => {
          if (!entry?.isIntersecting) return;
          io.disconnect();
          const target = this.value();
          const start = performance.now();
          const dur = 900;
          const tick = (now: number) => {
            const p = Math.min(1, (now - start) / dur);
            const eased = 1 - Math.pow(1 - p, 3);
            this.shown.set(Math.round(target * eased));
            if (p < 1) requestAnimationFrame(tick);
          };
          this.shown.set(0);
          requestAnimationFrame(tick);
        },
        { threshold: 0.6 },
      );
      io.observe(el);
      destroyRef.onDestroy(() => io.disconnect());
    });
  }
}

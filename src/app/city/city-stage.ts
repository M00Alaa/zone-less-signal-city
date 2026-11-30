import { ChangeDetectionStrategy, Component, DestroyRef, afterNextRender, inject, signal } from '@angular/core';
import { CityCanvas } from './city-canvas';
import { CityState } from './city-state';

type Nav = Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number };

/**
 * Fixed backdrop behind the home page. Ships as a static poster in the prerendered HTML;
 * the WebGL city (Three.js + GSAP, ~1 lazy chunk) is only fetched after first paint:
 *  - desktop (fine pointer): when the browser is idle after load, or on first interaction;
 *  - touch devices: on the first interaction (scroll / touch), so it never competes with LCP;
 *  - never with prefers-reduced-motion, Save-Data, very low memory, or without WebGL.
 */
@Component({
  selector: 'app-city-stage',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CityCanvas],
  host: { 'aria-hidden': 'true', class: 'city-stage', '[class.is-live]': 'state.live()', '[class.is-off]': 'off()' },
  template: `
    <div class="city-sky"><i class="city-sky__stars"></i><i class="city-sky__orb"></i></div>
    <div class="city-poster"></div>
    @defer (when load()) {
      <app-city-canvas />
    }
    <div class="city-scrim"></div>
  `,
})
export class CityStage {
  protected readonly state = inject(CityState);
  protected readonly load = signal(false);
  /** No WebGL city on this device: keep the poster. */
  protected readonly off = signal(false);

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      this.state.live.set(false);
      if (!eligible()) {
        this.off.set(true);
        return;
      }
      const params = new URLSearchParams(location.search);
      if (params.has('city')) {
        this.load.set(true);
        return;
      }
      const events = ['pointerdown', 'touchstart', 'keydown', 'wheel', 'scroll'] as const;
      const fine = matchMedia('(hover: hover) and (pointer: fine)').matches && innerWidth >= 900;
      let idle = 0;
      const go = () => {
        cleanup();
        this.load.set(true);
      };
      const cleanup = () => {
        for (const e of events) removeEventListener(e, go);
        removeEventListener('pointermove', go);
        if (idle) (window.cancelIdleCallback ?? clearTimeout)(idle);
      };
      for (const e of events) addEventListener(e, go, { once: true, passive: true });
      if (fine) {
        addEventListener('pointermove', go, { once: true, passive: true });
        const whenIdle = () => {
          const ric = window.requestIdleCallback ?? ((cb: () => void) => setTimeout(cb, 1200));
          idle = ric(go, { timeout: 4000 }) as unknown as number;
        };
        if (document.readyState === 'complete') setTimeout(whenIdle, 600);
        else addEventListener('load', () => setTimeout(whenIdle, 600), { once: true });
      }
      destroyRef.onDestroy(cleanup);
    });
  }
}

function eligible(): boolean {
  try {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    const nav = navigator as Nav;
    if (nav.connection?.saveData) return false;
    if (nav.deviceMemory && nav.deviceMemory < 2) return false;
    return 'WebGLRenderingContext' in window;
  } catch {
    return false;
  }
}

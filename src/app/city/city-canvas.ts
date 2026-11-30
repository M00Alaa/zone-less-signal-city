import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, effect, inject, viewChild } from '@angular/core';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { CityEngine, Side, Tier } from './engine';
import { CityState } from './city-state';
import { I18n } from '../core/i18n.service';
import { ThemeService } from '../core/theme.service';
import { PROFILE, PROJECTS } from '../data/profile';

type Nav = Navigator & { deviceMemory?: number };

/** The lazily loaded WebGL layer. Everything it shows is decorative; the page text is the content. */
@Component({
  selector: 'app-city-canvas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<canvas #cv class="city-canvas"></canvas>`,
})
export class CityCanvas {
  private readonly cv = viewChild.required<ElementRef<HTMLCanvasElement>>('cv');
  private readonly state = inject(CityState);
  private readonly i18n = inject(I18n);
  private readonly theme = inject(ThemeService);
  private engine?: CityEngine;

  constructor() {
    const destroyRef = inject(DestroyRef);
    const host = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;

    // Read the signals first so the effects track them even before the engine exists.
    effect(() => {
      const t = this.theme.theme();
      this.engine?.setTheme(t);
    });
    effect(() => {
      const a = this.state.active();
      this.engine?.setActive(a);
    });

    afterNextRender(() => {
      let disposed = false;
      const cleanups: (() => void)[] = [];
      destroyRef.onDestroy(() => {
        disposed = true;
        cleanups.forEach((f) => f());
        this.engine?.dispose();
        this.engine = undefined;
        this.state.live.set(false);
        this.state.hover.set(-1);
        document.documentElement.classList.remove('city-pointer');
      });

      void (async () => {
        const lang = this.i18n.lang();
        // Signs are drawn on canvases: make sure the brand fonts are ready first (bounded wait).
        try {
          await Promise.race([
            Promise.all([
              document.fonts.load('700 64px "Space Grotesk"'),
              document.fonts.load('600 40px "JetBrains Mono"'),
              document.fonts.load('700 64px "IBM Plex Sans Arabic"', 'محمد علاء'),
            ]),
            new Promise((r) => setTimeout(r, 1500)),
          ]);
        } catch {
          /* fonts are a nice-to-have */
        }
        if (disposed) return;

        const nav = navigator as Nav;
        const coarse = matchMedia('(pointer: coarse)').matches;
        const lowEnd = (nav.hardwareConcurrency || 8) <= 4 || (nav.deviceMemory ?? 8) <= 4;
        const tier: Tier = coarse || innerWidth < 760 || lowEnd ? 'low' : 'high';
        const canvas = this.cv().nativeElement;
        let engine: CityEngine;
        try {
          engine = new CityEngine({
            canvas,
            lang,
            theme: this.theme.theme(),
            tier,
            projects: PROJECTS.map((p) => ({ slug: p.slug, name: p.name[lang] })),
            heroSign: [PROFILE.name.en, PROFILE.name.ar],
            // Phones show a poster first; don't make its buildings vanish and regrow.
            intro: !(innerWidth < 760),
            onHover: (i) => {
              this.state.hover.set(i);
              document.documentElement.classList.toggle('city-pointer', i >= 0);
            },
          });
        } catch {
          return; // WebGL unavailable: the poster stays.
        }
        await engine.init();
        if (disposed) {
          engine.dispose();
          return;
        }
        this.engine = engine;
        if (location.search.includes('city')) (window as unknown as { __city: CityEngine }).__city = engine;
        engine.setActive(this.state.active());

        const size = () => engine.resize(host.clientWidth, host.clientHeight);
        size();
        const ro = new ResizeObserver(size);
        ro.observe(host);
        cleanups.push(() => ro.disconnect());

        // Scroll -> camera path. Stops dwell for a moment so the card can be read.
        gsap.registerPlugin(ScrollTrigger);
        let keys: { y: number; u: number }[] = [];
        const layout = () => {
          const vh = innerHeight;
          const mobile = innerWidth < 760;
          const stops = Array.from(document.querySelectorAll<HTMLElement>('.c-stop'));
          const endEl = document.querySelector<HTMLElement>('.c-end');
          const sy = scrollY;
          const k: { y: number; u: number }[] = [{ y: 0, u: -1 }];
          const sides: Side[] = [];
          stops.forEach((el, i) => {
            const r = el.getBoundingClientRect();
            const c = r.top + sy + r.height / 2 - vh / 2;
            const dwell = Math.min(r.height * 0.18, vh * 0.16);
            k.push({ y: c - dwell, u: i }, { y: c + dwell, u: i });
            const card = el.querySelector<HTMLElement>('.c-card')?.getBoundingClientRect();
            sides.push(mobile ? 'bottom' : card && card.left + card.width / 2 < innerWidth / 2 ? 'left' : 'right');
          });
          if (endEl) k.push({ y: endEl.getBoundingClientRect().top + sy - vh * 0.35, u: stops.length });
          for (let i = 1; i < k.length; i++) k[i].y = Math.max(k[i].y, k[i - 1].y + 1);
          keys = k;
          const hero = document.querySelector<HTMLElement>('.c-hero__copy')?.getBoundingClientRect();
          const heroSide: Side = mobile ? 'top' : hero && hero.left + hero.width / 2 < innerWidth / 2 ? 'left' : 'right';
          engine.setLayout(sides, heroSide);
        };
        const map = (y: number) => {
          if (!keys.length) return -1;
          if (y <= keys[0].y) return keys[0].u;
          for (let i = 1; i < keys.length; i++) {
            if (y <= keys[i].y) {
              const a = keys[i - 1];
              const b = keys[i];
              return a.u + ((y - a.y) / (b.y - a.y)) * (b.u - a.u);
            }
          }
          return keys[keys.length - 1].u;
        };
        layout();
        engine.setProgress(map(scrollY));
        const st = ScrollTrigger.create({
          start: 0,
          end: 'max',
          onUpdate: (self) => engine.setProgress(map(self.scroll())),
          onRefresh: (self) => {
            layout();
            engine.setProgress(map(self.scroll()));
          },
        });
        cleanups.push(() => st.kill());
        ScrollTrigger.refresh();

        // Desktop: hover raises a building, click drives to its stop. Pointer also adds a little parallax.
        if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
          let pending = false;
          let lx = 0;
          let ly = 0;
          let lt: EventTarget | null = null;
          const blocked = (t: EventTarget | null) =>
            !!(t as HTMLElement | null)?.closest?.('a, button, input, textarea, label, .c-card, .c-hero__copy, .site-header, .c-hud, .site-footer, .card');
          const move = (e: PointerEvent) => {
            lx = e.clientX;
            ly = e.clientY;
            lt = e.target;
            if (pending) return;
            pending = true;
            requestAnimationFrame(() => {
              pending = false;
              const nx = (lx / innerWidth) * 2 - 1;
              const ny = -(ly / innerHeight) * 2 + 1;
              engine.setPointer(nx, ny);
              if (blocked(lt)) {
                if (this.state.hover() !== -1) engine.pick(-9, -9);
                return;
              }
              engine.pick(nx, ny);
            });
          };
          const click = (e: MouseEvent) => {
            const i = this.state.hover();
            if (i < 0 || blocked(e.target)) return;
            const el = document.getElementById(`stop-${PROJECTS[i].slug}`);
            el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          };
          addEventListener('pointermove', move, { passive: true });
          addEventListener('click', click);
          cleanups.push(() => {
            removeEventListener('pointermove', move);
            removeEventListener('click', click);
          });
        }

        // Only render while the tab is visible.
        const vis = () => (document.hidden ? engine.stop() : engine.start());
        document.addEventListener('visibilitychange', vis);
        cleanups.push(() => document.removeEventListener('visibilitychange', vis));

        engine.renderOnce();
        engine.start();
        requestAnimationFrame(() => this.state.live.set(true));
      })();
    });
  }
}

import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, effect, inject, viewChild } from '@angular/core';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { CityDebug, CityEngine, DEBUG_KEYS, Side, Tier } from './engine';
import { CityAudio } from './audio';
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
  private audio?: CityAudio;
  private lenis?: Lenis;

  constructor() {
    const destroyRef = inject(DestroyRef);
    const host = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;

    // Read the signals first so the effects track them even before the engine exists.
    effect(() => {
      const t = this.theme.theme();
      this.engine?.setTheme(t);
      this.audio?.setDay(t === 'light');
    });
    let lastActive = -1;
    effect(() => {
      const a = this.state.active();
      this.engine?.setActive(a);
      if (a >= 0 && a !== lastActive) this.audio?.ping(a);
      lastActive = a;
    });
    effect(() => {
      const on = this.state.sound();
      if (on) {
        this.audio ??= new CityAudio();
        void this.audio.start();
      } else this.audio?.stop();
    });
    effect(() => {
      const on = this.state.explore();
      this.engine?.setExplore(on);
      document.documentElement.classList.toggle('city-explore', on);
      if (on) this.lenis?.stop();
      else this.lenis?.start();
    });

    afterNextRender(() => {
      let disposed = false;
      const cleanups: (() => void)[] = [];
      destroyRef.onDestroy(() => {
        disposed = true;
        cleanups.forEach((f) => f());
        this.engine?.dispose();
        this.engine = undefined;
        this.audio?.dispose();
        this.lenis?.destroy();
        this.state.scrollTo = undefined;
        this.state.live.set(false);
        this.state.hover.set(-1);
        this.state.explore.set(false);
        this.state.sound.set(false);
        this.state.progress.set(-1);
        document.documentElement.classList.remove('city-pointer', 'city-explore', 'city-live');
      });

      void (async () => {
        const lang = this.i18n.lang();
        this.state.progress.set(0.02);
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
        const cores = nav.hardwareConcurrency || 8;
        const mem = nav.deviceMemory ?? 8;
        const gl2 = !!document.createElement('canvas').getContext('webgl2');
        const small = innerWidth < 760;
        let tier: Tier;
        if (!gl2 || cores <= 2 || mem <= 2) tier = 'lite';
        else if (coarse || small) tier = cores >= 6 && mem >= 4 ? 'low' : 'lite';
        else tier = cores <= 4 || mem <= 4 ? 'low' : 'high';
        const forced = new URLSearchParams(location.search).get('tier');
        if (forced === 'high' || forced === 'low' || forced === 'lite') tier = forced;

        const canvas = this.cv().nativeElement;
        let engine: CityEngine;
        try {
          engine = new CityEngine({
            canvas,
            lang,
            theme: this.theme.theme(),
            tier,
            projects: PROJECTS.map((p) => ({ slug: p.slug, name: p.name[lang], image: p.image })),
            heroSign: [PROFILE.name.en, PROFILE.name.ar],
            // Phones show a poster first; don't make its buildings vanish and regrow.
            intro: !small && !location.search.includes('nointro'),
            onHover: (i) => {
              this.state.hover.set(i);
              document.documentElement.classList.toggle('city-pointer', i >= 0);
            },
            onProgress: (p) => this.state.progress.set(Math.max(0.05, p)),
            onFail: () => {
              this.state.live.set(false);
              this.state.progress.set(-1);
              document.documentElement.classList.remove('city-live', 'city-pointer', 'city-explore');
            },
          });
        } catch {
          this.state.progress.set(-1);
          return; // WebGL unavailable: the poster stays.
        }
        engine.resize(host.clientWidth || innerWidth, host.clientHeight || innerHeight);
        await engine.init();
        if (disposed) {
          engine.dispose();
          return;
        }
        this.engine = engine;
        if (location.search.includes('city')) (window as unknown as { __city: CityEngine }).__city = engine;
        engine.setActive(this.state.active());
        engine.setTheme(this.theme.theme());

        const size = () => engine.resize(host.clientWidth, host.clientHeight);
        size();
        const ro = new ResizeObserver(size);
        ro.observe(host);
        cleanups.push(() => ro.disconnect());

        // Smooth, weighted scrolling (wheel / trackpad; touch stays native).
        gsap.registerPlugin(ScrollTrigger);
        // No auto-refresh on window "load": late images finishing mid-scroll made ScrollTrigger reset the page
        // to 0 to re-measure while Lenis was animating. We refresh explicitly once the city is live.
        ScrollTrigger.config({ autoRefreshEvents: 'visibilitychange,DOMContentLoaded,resize' });
        const lenis = new Lenis({ lerp: 0.055, smoothWheel: true, wheelMultiplier: 0.55, touchMultiplier: 1, syncTouch: false });
        this.lenis = lenis;
        lenis.on('scroll', ScrollTrigger.update);

        // Scroll guard: the page must never snap back to the top on its own. Anything that resets the
        // document to ~0 without the visitor asking (a stray refresh, a late router/browser restore, a
        // native smooth-scroll fighting Lenis) is undone immediately and Lenis is resynced to that spot.
        let lastY = scrollY;
        let intentAt = 0;
        let restoring = false;
        const intent = () => (intentAt = performance.now());
        const guard = () => {
          const y = scrollY;
          if (restoring) {
            restoring = false;
            lastY = y;
            return;
          }
          const yanked = y < 8 && lastY > innerHeight * 0.6 && performance.now() - intentAt > 700;
          if (yanked && !this.state.explore()) {
            restoring = true;
            lenis.scrollTo(lastY, { immediate: true, force: true });
            return;
          }
          lastY = y;
        };
        addEventListener('scroll', guard, { passive: true });
        for (const e of ['keydown', 'pointerdown', 'touchstart'] as const) addEventListener(e, intent, { passive: true });
        cleanups.push(() => {
          removeEventListener('scroll', guard);
          for (const e of ['keydown', 'pointerdown', 'touchstart'] as const) removeEventListener(e, intent);
        });
        const tick = (t: number) => lenis.raf(t * 1000);
        gsap.ticker.add(tick);
        gsap.ticker.lagSmoothing(0);
        cleanups.push(() => gsap.ticker.remove(tick));
        this.state.scrollTo = (el, block) => {
          intent();
          const offset = block === 'center' ? -(innerHeight - el.offsetHeight) / 2 : -72;
          lenis.scrollTo(el, { offset, duration: 1.9, easing: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2) });
        };
        if (this.state.explore()) lenis.stop();

        // Scroll -> camera path. Stops dwell for a moment so the card can be read.
        let keys: { y: number; u: number }[] = [];
        let centers: number[] = [];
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
            const dwell = Math.min(r.height * 0.2, vh * 0.32); // longer rest on each station
            k.push({ y: c - dwell, u: i }, { y: c + dwell, u: i });
            const card = el.querySelector<HTMLElement>('.c-card')?.getBoundingClientRect();
            sides.push(mobile ? 'bottom' : card && card.left + card.width / 2 < innerWidth / 2 ? 'left' : 'right');
          });
          if (endEl) k.push({ y: endEl.getBoundingClientRect().top + sy - vh * 0.35, u: stops.length });
          for (let i = 1; i < k.length; i++) k[i].y = Math.max(k[i].y, k[i - 1].y + 1);
          keys = k;
          centers = stops.map((_, i) => (k[1 + i * 2].y + k[2 + i * 2].y) / 2);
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

        // Soft station snapping: after a wheel/touch gesture comes to rest near a station, glide onto it.
        // Driven through Lenis itself (no ScrollTrigger snap tween fighting it); never targets the very top.
        const inOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
        let gesture = false;
        let gestureAt = 0;
        let snapping = false;
        let snapTimer = 0;
        const onGesture = () => {
          gesture = true;
          snapping = false;
          gestureAt = performance.now();
        };
        const trySnap = () => {
          if (!gesture || snapping || this.state.explore() || !centers.length) return;
          if (performance.now() - gestureAt < 150 || Math.abs(lenis.velocity) > 0.35) {
            snapTimer = window.setTimeout(trySnap, 120);
            return;
          }
          const y = lenis.scroll;
          let best = -1;
          for (const c of centers) if (best < 0 || Math.abs(c - y) < Math.abs(best - y)) best = c;
          gesture = false;
          if (best < innerHeight * 0.5 || Math.abs(best - y) < 3 || Math.abs(best - y) > innerHeight * 0.3) return;
          snapping = true;
          lenis.scrollTo(best, { duration: 1.0, easing: inOut, onComplete: () => (snapping = false) });
        };
        lenis.on('scroll', () => {
          clearTimeout(snapTimer);
          snapTimer = window.setTimeout(trySnap, 150);
        });

        // Keyboard: Page Down / Space -> next station, Page Up / Shift+Space -> previous, arrows -> small smooth step.
        const navKey = (e: KeyboardEvent) => {
          if (this.state.explore() || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
          const t = e.target as HTMLElement | null;
          if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(t.tagName))) {
            if (e.key === ' ' || t.tagName !== 'A') return;
          }
          const y = lenis.targetScroll;
          const vh = innerHeight;
          const max = lenis.limit;
          let to: number | null = null;
          let dur = 1.2;
          if (e.key === 'PageDown' || (e.key === ' ' && !e.shiftKey)) to = centers.find((c) => c > y + 8) ?? max;
          else if (e.key === 'PageUp' || (e.key === ' ' && e.shiftKey)) to = [...centers].reverse().find((c) => c < y - 8) ?? 0;
          else if (e.key === 'ArrowDown') (to = y + vh * 0.14), (dur = 0.6);
          else if (e.key === 'ArrowUp') (to = y - vh * 0.14), (dur = 0.6);
          if (to === null) return;
          e.preventDefault();
          intent();
          gesture = false;
          lenis.scrollTo(Math.max(0, Math.min(max, to)), { duration: dur, easing: inOut });
        };
        addEventListener('keydown', navKey);
        for (const ev of ['wheel', 'touchstart', 'touchmove'] as const) addEventListener(ev, onGesture, { passive: true });
        cleanups.push(() => {
          clearTimeout(snapTimer);
          removeEventListener('keydown', navKey);
          for (const ev of ['wheel', 'touchstart', 'touchmove'] as const) removeEventListener(ev, onGesture);
        });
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

        const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
        const blocked = (t: EventTarget | null) =>
          !!(t as HTMLElement | null)?.closest?.('a, button, input, textarea, label, .c-card, .c-hero__copy, .site-header, .c-hud, .c-ctrl, .site-footer, .card, .c-panel');
        const goTo = (i: number) => {
          const el = document.getElementById(`stop-${PROJECTS[i].slug}`);
          if (!el) return;
          if (this.state.scrollTo) this.state.scrollTo(el, 'center');
          else el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        };

        // Desktop: hover lights a building up, click drives to its stop; the pointer adds parallax.
        if (fine) {
          let pending = false;
          let lx = 0;
          let ly = 0;
          let lt: EventTarget | null = null;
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
              if (!this.state.explore()) engine.setPointer(nx, ny);
              if (!this.state.explore() && blocked(lt)) {
                if (this.state.hover() !== -1) engine.pick(-9, -9);
                return;
              }
              engine.pick(nx, ny);
            });
          };
          const click = (e: MouseEvent) => {
            const i = this.state.hover();
            if (i < 0 || this.state.explore() || blocked(e.target)) return;
            goTo(i);
          };
          addEventListener('pointermove', move, { passive: true });
          addEventListener('click', click);
          cleanups.push(() => {
            removeEventListener('pointermove', move);
            removeEventListener('click', click);
          });
        }

        // Explore mode: drag to orbit, wheel / pinch to zoom, arrows to pan, Esc to leave.
        const stage = host.closest<HTMLElement>('.city-stage') ?? host;
        let drag: { x: number; y: number; id: number; moved: number } | null = null;
        const touches = new Map<number, { x: number; y: number }>();
        let pinch = 0;
        const down = (e: PointerEvent) => {
          if (!this.state.explore()) return;
          touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
          drag = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: 0 };
          stage.setPointerCapture?.(e.pointerId);
        };
        const dmove = (e: PointerEvent) => {
          if (!this.state.explore() || !drag) return;
          touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (touches.size === 2) {
            const [a, b] = [...touches.values()];
            const d = Math.hypot(a.x - b.x, a.y - b.y);
            if (pinch) engine.zoomBy((pinch - d) * 4);
            pinch = d;
            return;
          }
          if (e.pointerId !== drag.id) return;
          const dx = e.clientX - drag.x;
          const dy = e.clientY - drag.y;
          drag.moved += Math.abs(dx) + Math.abs(dy);
          drag.x = e.clientX;
          drag.y = e.clientY;
          if (e.shiftKey) engine.panBy(dx, dy);
          else engine.orbitBy(dx, dy);
        };
        const up = (e: PointerEvent) => {
          touches.delete(e.pointerId);
          if (touches.size < 2) pinch = 0;
          if (drag && drag.id === e.pointerId) {
            if (drag.moved < 6 && this.state.explore()) {
              const i = engine.pick((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
              if (i >= 0) engine.focusLot(i);
            }
            drag = null;
          }
        };
        const wheel = (e: WheelEvent) => {
          if (!this.state.explore()) return;
          e.preventDefault();
          engine.zoomBy(e.deltaY);
        };
        const key = (e: KeyboardEvent) => {
          if (!this.state.explore()) return;
          const step = 40;
          if (e.key === 'Escape') this.state.explore.set(false);
          else if (e.key === 'ArrowLeft') engine.panBy(step, 0);
          else if (e.key === 'ArrowRight') engine.panBy(-step, 0);
          else if (e.key === 'ArrowUp') engine.panBy(0, step);
          else if (e.key === 'ArrowDown') engine.panBy(0, -step);
          else if (e.key === '+' || e.key === '=') engine.zoomBy(-200);
          else if (e.key === '-') engine.zoomBy(200);
          else return;
          e.preventDefault();
        };
        stage.addEventListener('pointerdown', down);
        stage.addEventListener('pointermove', dmove);
        stage.addEventListener('pointerup', up);
        stage.addEventListener('pointercancel', up);
        addEventListener('wheel', wheel, { passive: false });
        addEventListener('keydown', key);
        cleanups.push(() => {
          stage.removeEventListener('pointerdown', down);
          stage.removeEventListener('pointermove', dmove);
          stage.removeEventListener('pointerup', up);
          stage.removeEventListener('pointercancel', up);
          removeEventListener('wheel', wheel);
          removeEventListener('keydown', key);
        });

        // Only render while the tab is visible.
        const vis = () => (document.hidden ? engine.stop() : engine.start());
        document.addEventListener('visibilitychange', vis);
        cleanups.push(() => document.removeEventListener('visibilitychange', vis));

        if (new URLSearchParams(location.search).get('debug') === '1') cleanups.push(debugPanel(engine));

        engine.renderOnce();
        engine.start();
        requestAnimationFrame(() => {
          this.state.live.set(true);
          this.state.progress.set(-1);
          document.documentElement.classList.add('city-live');
        });
      })();
    });
  }
}

/** ?debug=1: live render toggles (mirrored into the URL as ?off=...) and an fps readout. */
function debugPanel(engine: CityEngine): () => void {
  const labels: Record<keyof CityDebug, string> = {
    bloom: 'Bloom',
    fxaa: 'FXAA',
    shadows: 'Shadows',
    offset: 'View-offset framing',
    atmos: 'Fog / beams / glow points',
    tilt: 'Tilt-shift blur',
    pr1: 'Pixel ratio 1 (on = forced 1)',
    raw: 'Raw render, no composer (on = raw)',
  };
  const el = document.createElement('div');
  el.setAttribute('dir', 'ltr');
  el.style.cssText =
    'position:fixed;z-index:9999;right:12px;top:84px;padding:10px 12px;background:rgba(5,6,15,.88);color:#e8ecff;' +
    'font:12px/1.5 ui-monospace,monospace;border:1px solid rgba(95,244,255,.4);border-radius:8px;pointer-events:auto;min-width:230px';
  const fps = document.createElement('div');
  fps.style.cssText = 'color:#5ff4ff;margin-bottom:6px;font-weight:700';
  el.appendChild(fps);
  const write = () => {
    const u = new URL(location.href);
    const off = DEBUG_KEYS.filter((k) => (k === 'pr1' || k === 'raw' ? engine.dbg[k] : !engine.dbg[k]));
    if (off.length) u.searchParams.set('off', off.join(','));
    else u.searchParams.delete('off');
    history.replaceState(history.state, '', u.toString());
  };
  for (const k of DEBUG_KEYS) {
    const row = document.createElement('label');
    row.style.cssText = 'display:flex;gap:8px;align-items:center;cursor:pointer';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = engine.dbg[k];
    cb.addEventListener('change', () => {
      engine.setDebug({ [k]: cb.checked });
      write();
    });
    row.append(cb, document.createTextNode(labels[k]));
    el.appendChild(row);
  }
  document.body.appendChild(el);
  const t = setInterval(() => (fps.textContent = `${engine.fps} fps · ${engine.renderInfo()}`), 500);
  return () => {
    clearInterval(t);
    el.remove();
  };
}

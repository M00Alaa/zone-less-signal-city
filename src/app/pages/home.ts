import { ChangeDetectionStrategy, Component, DestroyRef, afterNextRender, computed, inject } from '@angular/core';
import { NgOptimizedImage } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Icon } from '../shared/icon';
import { CountUp } from '../shared/count-up';
import { Reveal } from '../shared/reveal';
import { SeoService } from '../core/seo.service';
import { I18n } from '../core/i18n.service';
import { PROFILE, PROJECTS, SITE, STATS } from '../data/profile';
import { CityStage } from '../city/city-stage';
import { CityState } from '../city/city-state';

@Component({
  selector: 'app-home',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, CountUp, Reveal, NgOptimizedImage, CityStage],
  template: `
    @let ui = i.ui().home;
    @let c = i.ui().common;
    @let city = i.ui().city;
    <app-city-stage />

    <section class="c-hero" aria-labelledby="hero-title">
      <div class="container c-hero__inner">
        <div class="c-hero__copy">
          <p class="status-pill">
            <span class="status-pill__dot" aria-hidden="true"></span>
            {{ ui.status }} <span dir="ltr">({{ p.timezone }})</span>
          </p>
          <h1 id="hero-title" class="c-neon">
            <span class="c-neon__main">{{ i.t(p.name) }}</span>
            <span class="c-neon__alt" aria-hidden="true" [attr.lang]="otherLang()" [attr.dir]="otherLang() === 'ar' ? 'rtl' : 'ltr'">{{ otherName() }}</span>
          </h1>
          <p class="hero__role">{{ i.t(p.role) }}</p>
          <p class="hero__tagline">{{ i.t(p.tagline) }}</p>
          <div class="hero__cta">
            <a [routerLink]="i.link('/work')" class="btn btn--primary">{{ c.viewWork }} <app-icon name="arrow" /></a>
            <a [href]="cv" class="btn btn--ghost" download><app-icon name="download" /> {{ c.downloadCv }}</a>
            <a [routerLink]="i.link('/contact')" class="btn btn--ghost">{{ c.getInTouch }}</a>
          </div>
          <p class="hero__joke mono">// {{ i.t(p.joke) }}</p>
        </div>
      </div>
      <a class="c-cue" [href]="i.link('/') + '#city-welcome'" (click)="jump($event, 'city-welcome')">
        <span class="c-cue__mouse" aria-hidden="true"><i></i></span>
        <span>{{ city.hint }}</span>
      </a>
    </section>

    <section id="city-welcome" class="container c-welcome" aria-labelledby="welcome-title">
      <div class="c-panel" appReveal>
        <p class="eyebrow">{{ city.welcomeEyebrow }}</p>
        <h2 id="welcome-title" class="section__title">{{ city.welcomeTitle }}</h2>
        <p class="section__lead">{{ city.welcomeText }}</p>
        <a [routerLink]="i.link('/work')" class="link-arrow">{{ city.plainList }} <app-icon name="arrow" /></a>
        <ul class="c-stats" [attr.aria-label]="ui.statsAria">
          @for (s of stats; track s.value) {
            <li class="c-stat">
              <app-count-up class="stat__num" [value]="s.value" [suffix]="s.suffix" />
              <span class="stat__label">{{ i.t(s.label) }}</span>
            </li>
          }
        </ul>
      </div>
    </section>

    <ol class="c-road" [attr.aria-label]="city.roadAria">
      @for (pr of projects; track pr.slug; let k = $index) {
        <li class="c-stop" [id]="'stop-' + pr.slug" [attr.data-stop]="k" [class.c-stop--alt]="k % 2 === 1">
          <div class="container c-stop__wrap">
            <article
              class="c-card"
              appReveal
              [attr.data-num]="pad(k + 1)"
              [attr.data-accent]="pr.accent"
              [class.is-active]="state.active() === k"
              [class.is-hover]="state.hover() === k"
              [attr.aria-labelledby]="'stop-title-' + pr.slug"
            >
              <p class="c-card__stop mono">
                <span class="c-card__pin" aria-hidden="true"></span>
                {{ city.stop }} <span dir="ltr">{{ pad(k + 1) }} / {{ pad(projects.length) }}</span>
              </p>
              @if (pr.image) {
                <div class="c-card__shot window" aria-hidden="true">
                  <div class="window__bar" dir="ltr"><i></i><i></i><i></i><span>{{ pr.urlLabel ?? pr.slug }}</span></div>
                  <img class="window__img" [ngSrc]="pr.image" ngSrcset="640w, 1280w" sizes="(max-width: 760px) 92vw, 420px" width="1920" height="1072" alt="" />
                </div>
              }
              <p class="eyebrow">{{ i.t(pr.type) }}@if (pr.year) { · {{ pr.year }} }</p>
              <h2 class="c-card__title" [id]="'stop-title-' + pr.slug">{{ i.t(pr.name) }}</h2>
              <p class="c-card__text">{{ i.t(pr.summary) }}</p>
              <ul class="tags" [attr.aria-label]="c.techStack">
                @for (t of pr.stack; track t) {
                  <li>{{ t }}</li>
                }
              </ul>
              <div class="project-card__actions">
                @if (pr.caseStudy) {
                  <a class="link-arrow" [routerLink]="i.link(pr.caseStudy)">{{ c.readCaseStudy }} <app-icon name="arrow" /></a>
                }
                @if (pr.url) {
                  <a class="link-arrow link-arrow--muted" [href]="pr.url" target="_blank" rel="noopener">
                    {{ c.liveSite }}<span class="sr-only">{{ i.fill(c.liveSiteSr, { name: i.t(pr.name), type: i.t(pr.type) }) }}</span>
                    <app-icon name="external" [size]="16" />
                  </a>
                }
              </div>
            </article>
          </div>
        </li>
      }
    </ol>

    <div class="c-end" aria-hidden="true"></div>

    <section class="container section c-finale" aria-labelledby="end-title">
      <header class="section__head c-panel c-panel--head" appReveal>
        <p class="eyebrow">{{ ui.howEyebrow }}</p>
        <h2 id="end-title" class="section__title">{{ city.endTitle }}</h2>
        <p class="section__lead">{{ city.endLead }}</p>
      </header>
      <ol class="how__list">
        @for (h of ui.how; track h.slug; let idx = $index) {
          <li class="card" appReveal>
            <span class="how__idx mono">0{{ idx + 1 }}</span>
            <h3>{{ h.title }}</h3>
            <p>{{ h.text }}</p>
            <a [routerLink]="i.link('/work/' + h.slug)" class="link-arrow">{{ h.link }} <app-icon name="arrow" /></a>
          </li>
        }
      </ol>
      <a [routerLink]="i.link('/work/el-eshaam')" class="card teaser c-teaser" appReveal>
        <p class="eyebrow">{{ ui.teaserEyebrow }}</p>
        <h3 class="project-card__title">El-Eshaam</h3>
        <p class="project-card__text">{{ ui.teaserText }}</p>
        <ul class="teaser__modules" [attr.aria-label]="ui.teaserModulesAria" dir="ltr">
          <li>users-and-companies.module</li>
          <li>inspections.workflow</li>
          <li>stakeholder-filters.dashboard</li>
          <li>chat.feature</li>
        </ul>
        <span class="link-arrow">{{ c.readCaseStudy }} <app-icon name="arrow" /></span>
      </a>
      <div class="section__more" appReveal>
        <a [routerLink]="i.link('/work')" class="btn btn--ghost">{{ ui.allProjects }} <app-icon name="arrow" /></a>
      </div>
    </section>

    <nav class="c-hud" [class.is-on]="state.active() >= 0" [attr.aria-label]="city.mapAria">
      <p class="c-hud__label mono">
        <span class="c-hud__num" dir="ltr">{{ pad(hudIndex() + 1) }}/{{ pad(projects.length) }}</span>
        <span class="c-hud__name">{{ hudName() }}</span>
      </p>
      <ol class="c-hud__dots">
        @for (pr of projects; track pr.slug; let k = $index) {
          <li>
            <a
              [href]="i.link('/') + '#stop-' + pr.slug"
              [class.is-on]="state.active() === k"
              [class.is-hover]="state.hover() === k"
              [attr.aria-current]="state.active() === k ? 'location' : null"
              (click)="jump($event, 'stop-' + pr.slug)"
              ><span class="sr-only">{{ i.t(pr.name) }}</span></a
            >
          </li>
        }
      </ol>
      <span class="c-hud__bar" aria-hidden="true"><i [style.transform]="'scaleX(' + (hudIndex() + 1) / projects.length + ')'"></i></span>
    </nav>

    <div class="c-ctrl" [class.is-on]="state.live()" [class.is-explore]="state.explore()" role="group" [attr.aria-label]="city.controlsAria">
      @if (state.explore()) {
        <p class="c-ctrl__hint mono">{{ city.exploreHint }}</p>
      }
      <button type="button" class="c-ctrl__btn" [attr.aria-pressed]="state.sound()" (click)="state.sound.set(!state.sound())">
        <span class="c-eq" [class.is-on]="state.sound()" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
        <span class="c-ctrl__label">{{ city.sound }}</span>
      </button>
      <button type="button" class="c-ctrl__btn c-ctrl__btn--explore" [attr.aria-pressed]="state.explore()" (click)="state.explore.set(!state.explore())">
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm3.5 5.5-2 5-5 2 2-5 5-2Z" /></svg>
        <span class="c-ctrl__label">{{ state.explore() ? city.exploreExit : city.explore }}</span>
      </button>
    </div>
  `,
})
export class HomePage {
  protected readonly i = inject(I18n);
  protected readonly state = inject(CityState);
  protected readonly p = PROFILE;
  protected readonly cv = SITE.cvPath;
  protected readonly stats = STATS;
  protected readonly projects = PROJECTS;
  protected readonly otherLang = computed(() => (this.i.lang() === 'ar' ? 'en' : 'ar'));
  protected readonly otherName = computed(() => PROFILE.name[this.otherLang()]);
  protected readonly hudIndex = computed(() => {
    const h = this.state.hover();
    return h >= 0 ? h : Math.max(0, this.state.active());
  });
  protected readonly hudName = computed(() => this.i.t(PROJECTS[this.hudIndex()].name));

  constructor() {
    const seo = this.i.ui().seo.home;
    inject(SeoService).set({ title: seo.title, description: seo.description, path: '/' });

    // Which stop is in the middle of the viewport (drives the HUD and the 3D highlight; works without WebGL).
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      if (!('IntersectionObserver' in window)) return;
      const seen = new Set<number>();
      const io = new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            const k = Number((e.target as HTMLElement).dataset['stop']);
            if (e.isIntersecting) seen.add(k);
            else seen.delete(k);
          }
          this.state.active.set(seen.size ? Math.min(...seen) : -1);
        },
        { rootMargin: '-48% 0px -48% 0px' },
      );
      document.querySelectorAll('.c-stop').forEach((el) => io.observe(el));
      destroyRef.onDestroy(() => {
        io.disconnect();
        this.state.active.set(-1);
      });
    });
  }

  protected pad(n: number): string {
    return String(n).padStart(2, '0');
  }

  protected jump(e: Event, id: string): void {
    const el = document.getElementById(id);
    if (!el) return;
    e.preventDefault();
    const block = id.startsWith('stop-') ? 'center' : 'start';
    if (this.state.scrollTo) {
      this.state.scrollTo(el, block);
      return;
    }
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: id.startsWith('stop-') ? 'center' : 'start' });
  }
}

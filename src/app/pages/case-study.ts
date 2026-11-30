import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import { NgOptimizedImage } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { Icon } from '../shared/icon';
import { Reveal } from '../shared/reveal';
import { Decrypt } from '../shared/decrypt';
import { Tilt } from '../shared/tilt';
import { SeoService } from '../core/seo.service';
import { I18n } from '../core/i18n.service';
import { CASE_STUDIES } from '../data/profile';

@Component({
  selector: 'app-case-study',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, Reveal, Decrypt, Tilt, NgOptimizedImage],
  template: `
    @let ui = i.ui().caseStudy;
    @if (study(); as s) {
      <article>
        <header class="container page-head case-head">
          <a [routerLink]="i.link('/work')" class="back-link"><app-icon name="back" [size]="16" /> {{ ui.allWork }}</a>
          <p class="eyebrow">{{ i.t(s.kicker) }}</p>
          <h1 class="page-title page-title--xl"><span appDecrypt [appDecrypt]="500">{{ s.name }}</span></h1>
          <p class="section__lead case-head__intro">{{ i.t(s.intro) }}</p>
          <dl class="facts">
            @for (f of s.facts; track f.label.en) {
              <div><dt>{{ i.t(f.label) }}</dt><dd>{{ i.t(f.value) }}</dd></div>
            }
          </dl>
          <div class="hero__cta">
            @if (s.live) {
              <a class="btn btn--primary" [href]="s.live.href" target="_blank" rel="noopener">
                {{ i.ui().common.visit }} <span dir="ltr">{{ s.live.label }}</span> <app-icon name="external" [size]="16" />
              </a>
            }
            @if (s.privacyNote) {
              <p class="note"><app-icon name="lock" [size]="16" /> {{ i.t(s.privacyNote) }}</p>
            }
          </div>
        </header>

        <section class="container section section--tight case-body">
          <div class="case-body__col" appReveal>
            <h2 class="h3">{{ ui.context }}</h2>
            <p>{{ i.t(s.context) }}</p>
          </div>
          <div class="case-body__col" appReveal>
            <h2 class="h3">{{ ui.built }}</h2>
            <ul class="ticks">
              @for (b of i.t(s.built); track b) { <li>{{ b }}</li> }
            </ul>
          </div>
          <div class="case-body__col" appReveal>
            <h2 class="h3">{{ ui.how }}</h2>
            <ul class="ticks">
              @for (b of i.t(s.engineering); track b) { <li>{{ b }}</li> }
            </ul>
          </div>
          <div class="case-body__col" appReveal>
            <h2 class="h3">{{ ui.stack }}</h2>
            <ul class="tags tags--lg">
              @for (t of s.stack; track t) { <li>{{ t }}</li> }
            </ul>
            @for (l of s.extraLinks ?? []; track l.href) {
              <p><a class="link-arrow" [href]="l.href" target="_blank" rel="noopener">{{ i.t(l.label) }} <app-icon name="external" [size]="16" /></a></p>
            }
          </div>
        </section>

        <section class="container section shots" [class.shots--gallery]="hasShots()" [attr.aria-label]="ui.screenshotsAria">
          @for (sc of s.screens; track sc.label.en; let idx = $index) {
            <figure class="shot" [class.shot--wide]="!hasShots() && idx === 0" appReveal>
              @if (sc.image) {
                <div class="window window--lg" appTilt>
                  <div class="window__bar" dir="ltr" aria-hidden="true"><i></i><i></i><i></i><span>{{ sc.domain ?? s.slug }}</span></div>
                  <img class="window__img" [ngSrc]="sc.image" ngSrcset="640w, 1280w, 1920w" sizes="(max-width: 760px) 92vw, 560px" width="1920" height="1072" [alt]="i.t(sc.label)" />
                  <span class="spotlight" aria-hidden="true"></span>
                </div>
              } @else {
                <div class="shot__frame">
                  <div class="term__bar" aria-hidden="true" dir="ltr"><i></i><i></i><i></i><span>{{ s.slug }} · {{ sc.label.en }}</span></div>
                  <div class="shot__placeholder"><app-icon name="lock" [size]="26" /><span>{{ i.t(sc.label) }}</span></div>
                </div>
              }
              @if (sc.image) { <figcaption>{{ i.t(sc.label) }}</figcaption> }
            </figure>
          }
        </section>

        @if (next(); as n) {
          <nav class="container section section--tight next-case" [attr.aria-label]="ui.next">
            <a [routerLink]="i.link('/work/' + n.slug)" class="card next-case__link" appReveal>
              <span class="eyebrow">{{ ui.next }}</span>
              <span class="next-case__name">{{ n.name }}</span>
              <app-icon name="arrow" [size]="28" />
            </a>
          </nav>
        }
      </article>
    }
  `,
})
export class CaseStudyPage {
  protected readonly i = inject(I18n);
  readonly slug = input.required<string>();
  protected readonly study = computed(() => CASE_STUDIES.find((c) => c.slug === this.slug()));
  protected readonly hasShots = computed(() => !!this.study()?.screens.some((s) => s.image));
  protected readonly next = computed(() => {
    const s = this.study();
    return s ? CASE_STUDIES.find((c) => c.slug === s.next) : undefined;
  });

  constructor() {
    const seo = inject(SeoService);
    const router = inject(Router);
    effect(() => {
      const s = this.study();
      if (!s) {
        void router.navigateByUrl(this.i.link('/404'), { skipLocationChange: true });
        return;
      }
      seo.set({ title: this.i.fill(this.i.ui().seo.caseStudyTitle, { name: s.name }), description: this.i.t(s.intro), path: `/work/${s.slug}` });
    });
  }
}

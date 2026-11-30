import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NgOptimizedImage } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Reveal } from '../shared/reveal';
import { Icon } from '../shared/icon';
import { Tilt } from '../shared/tilt';
import { SeoService } from '../core/seo.service';
import { I18n } from '../core/i18n.service';
import { PROFILE, SITE } from '../data/profile';

@Component({
  selector: 'app-about',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Reveal, Icon, Tilt, NgOptimizedImage],
  template: `
    @let ui = i.ui().about;
    <section class="container page-head about">
      <div class="about__copy">
        <p class="eyebrow">{{ ui.eyebrow }}</p>
        <h1 class="page-title">{{ ui.titleA }}<span class="accent">{{ ui.titleB }}</span></h1>
        <p class="section__lead">{{ ui.lead }}</p>
        <p>{{ ui.p1 }}</p>
        <p>
          {{ ui.p2a }}<strong>{{ ui.p2strong }}</strong>{{ i.fill(ui.p2b, { location: i.t(p.location), tz: p.timezone }) }}
        </p>
        <div class="hero__cta">
          <a [routerLink]="i.link('/experience')" class="btn btn--primary">{{ ui.seeExperience }} <app-icon name="arrow" /></a>
          <a [href]="cv" class="btn btn--ghost" download><app-icon name="download" /> {{ i.ui().common.downloadCv }}</a>
        </div>
      </div>

      <figure class="photo-slot card" appTilt>
        <!-- Portrait: public/images/mohamed-alaa-{480,960}.webp (4:5). Regenerate with scripts/make-shots.py. -->
        <div class="photo-slot__frame">
          <img
            class="photo-slot__img"
            [ngSrc]="p.photo"
            ngSrcset="480w, 960w"
            sizes="(max-width: 860px) 80vw, 400px"
            width="960"
            height="1200"
            [loaderParams]="{ fallback: 960 }"
            [alt]="i.t(p.name)"
            priority
          />
          <span class="photo-slot__scan" aria-hidden="true"></span>
        </div>
        <figcaption class="mono">{{ i.t(p.name) }} · {{ i.t(p.role) }}</figcaption>
        <span class="spotlight" aria-hidden="true"></span>
      </figure>
    </section>

    <section class="container section" aria-labelledby="facts-title">
      <h2 id="facts-title" class="sr-only">{{ ui.factsTitle }}</h2>
      <dl class="facts facts--grid" appReveal>
        @for (f of ui.facts; track f.label) {
          <div><dt>{{ f.label }}</dt><dd>{{ f.value }}</dd></div>
        }
      </dl>
    </section>

    <section class="container section" aria-labelledby="name-title">
      <div class="card zone-note" appReveal>
        <h2 id="name-title" class="h3 mono"><span dir="ltr"><span class="accent">zone</span>-less?</span></h2>
        <p>{{ ui.zoneText }}</p>
      </div>
    </section>
  `,
})
export class AboutPage {
  protected readonly i = inject(I18n);
  protected readonly p = PROFILE;
  protected readonly cv = SITE.cvPath;

  constructor() {
    const seo = this.i.ui().seo.about;
    inject(SeoService).set({ title: seo.title, description: seo.description, path: '/about' });
  }
}

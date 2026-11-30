import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Reveal } from '../shared/reveal';
import { Icon } from '../shared/icon';
import { SeoService } from '../core/seo.service';
import { I18n } from '../core/i18n.service';
import { EDUCATION, EXPERIENCE, SITE } from '../data/profile';

@Component({
  selector: 'app-experience',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Reveal, Icon],
  template: `
    @let ui = i.ui().experience;
    <section class="container page-head">
      <p class="eyebrow">{{ ui.eyebrow }}</p>
      <h1 class="page-title">{{ ui.titleA }}<span class="accent">{{ ui.titleB }}</span></h1>
      <p class="section__lead">{{ ui.lead }}</p>
      <a class="btn btn--ghost" [href]="cv" download><app-icon name="download" /> {{ ui.downloadFull }}</a>
    </section>

    <section class="container section section--tight" [attr.aria-label]="ui.historyAria">
      <ol class="timeline">
        @for (job of jobs; track job.period.en) {
          <li class="timeline__item" appReveal>
            <div class="timeline__meta">
              <p class="mono timeline__period">{{ i.t(job.period) }}</p>
              <p class="timeline__where"><app-icon name="pin" [size]="15" /> {{ i.t(job.where) }}</p>
            </div>
            <div class="card timeline__card">
              <h2 class="timeline__title">{{ i.t(job.role) }} <span class="muted">·</span> <span class="accent">{{ i.t(job.company) }}</span></h2>
              <p>{{ i.t(job.summary) }}</p>
              @if (i.t(job.bullets).length) {
                <ul class="ticks">
                  @for (b of i.t(job.bullets); track b) { <li>{{ b }}</li> }
                </ul>
              }
              <ul class="tags" [attr.aria-label]="i.ui().common.techStack">
                @for (t of job.stack; track t) { <li>{{ t }}</li> }
              </ul>
              @if (job.links) {
                <div class="project-card__actions">
                  @for (l of job.links; track l.href) {
                    <a class="link-arrow" [routerLink]="i.link(l.href)">{{ i.t(l.label) }} <app-icon name="arrow" /></a>
                  }
                </div>
              }
            </div>
          </li>
        }
      </ol>
    </section>

    <section class="container section" aria-labelledby="edu-title">
      <h2 id="edu-title" class="section__title" appReveal>{{ ui.education }}</h2>
      <div class="edu">
        @for (e of education; track e.title.en) {
          <div class="card edu__item" appReveal>
            <p class="mono timeline__period">{{ i.t(e.period) }}</p>
            <h3>{{ i.t(e.title) }}</h3>
            <p class="muted">{{ i.t(e.note) }}</p>
          </div>
        }
      </div>
    </section>
  `,
})
export class ExperiencePage {
  protected readonly i = inject(I18n);
  protected readonly jobs = EXPERIENCE;
  protected readonly education = EDUCATION;
  protected readonly cv = SITE.cvPath;

  constructor() {
    const seo = this.i.ui().seo.experience;
    inject(SeoService).set({ title: seo.title, description: seo.description, path: '/experience' });
  }
}

import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Reveal } from '../shared/reveal';
import { Icon } from '../shared/icon';
import { Tilt } from '../shared/tilt';
import { SeoService } from '../core/seo.service';
import { I18n } from '../core/i18n.service';
import { SKILL_EVIDENCE, SKILL_GROUPS, SKILLS_SECONDARY } from '../data/profile';

@Component({
  selector: 'app-skills',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Reveal, Icon, Tilt],
  template: `
    @let ui = i.ui().skills;
    <section class="container page-head">
      <p class="eyebrow">{{ ui.eyebrow }}</p>
      <h1 class="page-title">{{ ui.titleA }}<span class="accent">{{ ui.titleB }}</span></h1>
      <p class="section__lead">{{ ui.lead }}</p>
    </section>

    <section class="container section section--tight skills" [attr.aria-label]="ui.groupsAria">
      @for (g of groups; track g.title.en; let first = $first) {
        <div class="card skill-group" [class.skill-group--primary]="first" appReveal appTilt>
          <h2 class="h3">{{ i.t(g.title) }}</h2>
          <ul class="tags tags--lg">
            @for (s of i.t(g.items); track s) { <li>{{ s }}</li> }
          </ul>
          <span class="spotlight" aria-hidden="true"></span>
        </div>
      }
      <div class="card skill-group skill-group--quiet" appReveal>
        <h2 class="h3">{{ i.t(secondary.title) }}</h2>
        <ul class="tags tags--lg">
          @for (s of i.t(secondary.items); track s) { <li>{{ s }}</li> }
        </ul>
        @if (secondary.note) { <p class="muted small">{{ i.t(secondary.note) }}</p> }
      </div>
    </section>

    <section class="container section" aria-labelledby="evidence-title">
      <header class="section__head" appReveal>
        <p class="eyebrow">{{ ui.evidenceEyebrow }}</p>
        <h2 id="evidence-title" class="section__title">{{ ui.evidenceTitle }}</h2>
      </header>
      <div class="edu">
        @for (e of evidence; track e.name) {
          <a class="card teaser" [routerLink]="i.link(e.href)" appReveal>
            <h3 class="project-card__title">{{ e.name }}</h3>
            <p class="project-card__text">{{ i.t(e.text) }}</p>
            <span class="link-arrow">{{ i.ui().common.caseStudy }} <app-icon name="arrow" /></span>
          </a>
        }
      </div>
    </section>
  `,
})
export class SkillsPage {
  protected readonly i = inject(I18n);
  protected readonly groups = SKILL_GROUPS;
  protected readonly secondary = SKILLS_SECONDARY;
  protected readonly evidence = SKILL_EVIDENCE;

  constructor() {
    const seo = this.i.ui().seo.skills;
    inject(SeoService).set({ title: seo.title, description: seo.description, path: '/skills' });
  }
}

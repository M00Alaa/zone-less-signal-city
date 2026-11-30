import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { NgOptimizedImage } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Icon } from './icon';
import { Tilt } from './tilt';
import { Project } from '../data/profile';
import { I18n } from '../core/i18n.service';

@Component({
  selector: 'app-project-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, Tilt, NgOptimizedImage],
  host: { class: 'project-card-host' },
  template: `
    @let p = project();
    @let ui = i.ui().common;
    <article class="card project-card" appTilt [attr.data-accent]="p.accent">
      <div class="project-card__screen" [class.has-shot]="!!p.image" aria-hidden="true">
        @if (p.image) {
          <div class="window">
            <div class="window__bar" dir="ltr"><i></i><i></i><i></i><span>{{ p.urlLabel ?? p.slug }}</span></div>
            <img class="window__img" [ngSrc]="p.image" ngSrcset="640w, 1280w" sizes="(max-width: 760px) 92vw, 380px" width="1920" height="1072" alt="" />
          </div>
        } @else {
          <div class="project-card__chrome" dir="ltr"><i></i><i></i><i></i><span>{{ p.urlLabel ?? p.slug }}</span></div>
          <div class="project-card__mono">{{ initials() }}</div>
        }
      </div>
      <div class="project-card__body">
        <p class="eyebrow">{{ i.t(p.type) }}@if (p.year) { · {{ p.year }} }</p>
        <h3 class="project-card__title">{{ i.t(p.name) }}</h3>
        <p class="project-card__text">{{ i.t(p.summary) }}</p>
        <ul class="tags" [attr.aria-label]="ui.techStack">
          @for (t of p.stack; track t) {
            <li>{{ t }}</li>
          }
        </ul>
        <div class="project-card__actions">
          @if (p.caseStudy) {
            <a class="link-arrow" [routerLink]="i.link(p.caseStudy)">{{ ui.readCaseStudy }} <app-icon name="arrow" /></a>
          }
          @if (p.url) {
            <a class="link-arrow link-arrow--muted" [href]="p.url" target="_blank" rel="noopener">
              {{ ui.liveSite }}<span class="sr-only">{{ i.fill(ui.liveSiteSr, { name: i.t(p.name), type: i.t(p.type) }) }}</span> <app-icon name="external" [size]="16" />
            </a>
          }
        </div>
      </div>
      <span class="spotlight" aria-hidden="true"></span>
    </article>
  `,
})
export class ProjectCard {
  protected readonly i = inject(I18n);
  readonly project = input.required<Project>();
  protected initials(): string {
    return this.project()
      .name.en.split(/\s+/)
      .map((w) => w[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();
  }
}

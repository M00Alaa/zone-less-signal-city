import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Meta } from '@angular/platform-browser';
import { Icon } from '../shared/icon';
import { SeoService } from '../core/seo.service';
import { I18n } from '../core/i18n.service';

@Component({
  selector: 'app-not-found',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon],
  template: `
    @let ui = i.ui().notFound;
    <section class="container page-head not-found">
      <p class="mono accent"><span dir="ltr">error NG404: route not found</span></p>
      <h1 class="page-title">{{ ui.title }}</h1>
      <p class="section__lead">{{ ui.lead }}</p>
      <div class="hero__cta">
        <a [routerLink]="i.link('/')" class="btn btn--primary"><app-icon name="back" /> {{ ui.home }}</a>
        <a [routerLink]="i.link('/work')" class="btn btn--ghost">{{ i.ui().common.viewWork }}</a>
      </div>
    </section>
  `,
})
export class NotFoundPage {
  protected readonly i = inject(I18n);
  constructor() {
    const seo = this.i.ui().seo.notFound;
    inject(SeoService).set({ title: seo.title, description: seo.description, path: '/404' });
    inject(Meta).updateTag({ name: 'robots', content: 'noindex' });
  }
}

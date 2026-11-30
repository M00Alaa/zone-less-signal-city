import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../shared/icon';
import { PROFILE, SITE } from '../data/profile';
import { I18n } from '../core/i18n.service';

@Component({
  selector: 'app-footer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon],
  template: `
    @let ui = i.ui().footer;
    <footer class="site-footer">
      <div class="container site-footer__grid">
        <div>
          <p class="site-footer__title">{{ ui.title }}</p>
          <p class="muted">{{ ui.open }} {{ i.t(p.location) }} ({{ p.timezone }}).</p>
          <div class="site-footer__cta">
            <a [routerLink]="i.link('/contact')" class="btn btn--primary">{{ ui.getInTouch }} <app-icon name="arrow" /></a>
            <a class="btn btn--ghost" [href]="cv" download><app-icon name="download" /> {{ ui.downloadCv }}</a>
          </div>
        </div>
        <ul class="site-footer__links" [attr.aria-label]="ui.elsewhere">
          <li><a [href]="'mailto:' + p.email"><app-icon name="mail" /> <span dir="ltr">{{ p.email }}</span></a></li>
          <li><a [href]="p.links.linkedin" target="_blank" rel="noopener"><app-icon name="linkedin" /> LinkedIn</a></li>
          <li><a [href]="p.links.github" target="_blank" rel="noopener"><app-icon name="github" /> GitHub</a></li>
          <li><a [href]="p.links.x" target="_blank" rel="noopener"><app-icon name="x" /> <span dir="ltr">{{ p.links.xHandle }}</span></a></li>
        </ul>
      </div>
      <div class="container site-footer__base">
        <p>© {{ year }} {{ i.t(p.name) }}</p>
        <p class="mono">{{ ui.builtWith }} <span class="accent">zoneless</span> {{ ui.builtTail }}</p>
      </div>
    </footer>
  `,
})
export class Footer {
  protected readonly i = inject(I18n);
  protected readonly p = PROFILE;
  protected readonly cv = SITE.cvPath;
  protected readonly year = new Date().getFullYear();
}

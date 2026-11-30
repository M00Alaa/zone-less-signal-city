import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { Icon } from '../shared/icon';
import { SITE } from '../data/profile';
import { I18n } from '../core/i18n.service';
import { ThemeService } from '../core/theme.service';
import { Lang, localizedPath, neutralPath } from '../core/lang';

@Component({
  selector: 'app-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterLinkActive, Icon],
  template: `
    @let ui = i.ui().header;
    <a class="skip-link" href="#main">{{ ui.skip }}</a>
    <header class="site-header" [class.is-open]="open()">
      <div class="container site-header__bar">
        <a [routerLink]="i.link('/')" class="logo" [attr.aria-label]="ui.homeAria" dir="ltr">
          <span class="logo__prompt" aria-hidden="true">~/</span><span class="logo__name">mohamed-alaa</span><span class="logo__caret" aria-hidden="true"></span>
        </a>

        <nav id="site-nav" class="site-nav" [attr.aria-label]="ui.navAria">
          <ul>
            @for (item of nav; track item.key; let idx = $index) {
              <li>
                <a [routerLink]="i.link(item.path)" routerLinkActive="is-active" ariaCurrentWhenActive="page">
                  <span class="site-nav__idx" aria-hidden="true">0{{ idx + 1 }}</span>{{ ui.nav[item.key] }}
                </a>
              </li>
            }
          </ul>
          <a class="btn btn--sm btn--ghost site-nav__cv" [href]="cv" download>
            <app-icon name="download" [size]="16" /> {{ ui.cv }}
          </a>
        </nav>

        <div class="site-tools" role="group" [attr.aria-label]="ui.toolsAria">
          <a
            class="tool-btn lang-switch"
            [routerLink]="altUrl()"
            [attr.hreflang]="other()"
            [attr.lang]="other()"
            (click)="i.remember(other())"
          >
            <span class="lang-switch__opt" [class.is-on]="i.lang() === 'en'" aria-hidden="true">EN</span>
            <span class="lang-switch__sep" aria-hidden="true">/</span>
            <span class="lang-switch__opt lang-switch__opt--ar" [class.is-on]="i.lang() === 'ar'" aria-hidden="true">ع</span>
            <span class="sr-only">{{ ui.langSwitchAria }}</span>
          </a>
          <button
            type="button"
            class="tool-btn theme-btn"
            [attr.aria-label]="theme.theme() === 'dark' ? ui.themeToLight : ui.themeToDark"
            [title]="theme.theme() === 'dark' ? ui.themeToLight : ui.themeToDark"
            (click)="toggleTheme($event)"
          >
            <app-icon class="theme-btn__sun" name="sun" [size]="19" />
            <app-icon class="theme-btn__moon" name="moon" [size]="18" />
          </button>
          <button
            type="button"
            class="tool-btn menu-btn"
            [attr.aria-expanded]="open()"
            aria-controls="site-nav"
            (click)="open.set(!open())"
          >
            <app-icon [name]="open() ? 'close' : 'menu'" [size]="22" />
            <span class="sr-only">{{ open() ? ui.closeMenu : ui.openMenu }}</span>
          </button>
        </div>
      </div>
    </header>
  `,
})
export class Header {
  protected readonly i = inject(I18n);
  protected readonly theme = inject(ThemeService);
  protected readonly open = signal(false);
  protected readonly cv = SITE.cvPath;
  protected readonly nav = [
    { path: '/work', key: 'work' },
    { path: '/experience', key: 'experience' },
    { path: '/skills', key: 'skills' },
    { path: '/about', key: 'about' },
    { path: '/contact', key: 'contact' },
  ] as const;

  private readonly router = inject(Router);
  private readonly url = signal(this.router.url);
  protected readonly other = computed<Lang>(() => (this.i.lang() === 'ar' ? 'en' : 'ar'));
  /** Same page in the other language. */
  protected readonly altUrl = computed(() => {
    const path = neutralPath(this.url().split(/[?#]/)[0] || '/');
    return localizedPath(path, this.other());
  });

  constructor() {
    this.router.events
      .pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe((e) => {
        this.url.set((e as NavigationEnd).urlAfterRedirects);
        this.open.set(false);
      });
  }

  protected toggleTheme(e: MouseEvent): void {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    this.theme.toggle({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
  }
}

import { ChangeDetectionStrategy, Component, DestroyRef, inject } from '@angular/core';
import { NavigationEnd, NavigationStart, Router, RouterOutlet } from '@angular/router';
import { Header } from './layout/header';
import { Footer } from './layout/footer';
import { Ambient } from './layout/ambient';

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, Header, Footer, Ambient],
  template: `
    <app-ambient />
    <app-header />
    <main id="main" tabindex="-1">
      <router-outlet />
    </main>
    <app-footer />
  `,
})
export class App {
  constructor() {
    const router = inject(Router);
    let first = true;
    let popstate = false;
    const sub = router.events.subscribe((e) => {
      if (e instanceof NavigationStart) popstate = e.navigationTrigger === 'popstate';
      if (!(e instanceof NavigationEnd)) return;
      if (first) {
        first = false; // initial / hydration navigation: never touch the visitor's scroll position
        return;
      }
      if (typeof window === 'undefined' || popstate || e.urlAfterRedirects.includes('#')) return;
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    });
    inject(DestroyRef).onDestroy(() => sub.unsubscribe());
  }
}

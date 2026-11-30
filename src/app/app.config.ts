import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { IMAGE_CONFIG, IMAGE_LOADER, ImageLoaderConfig } from '@angular/common';
import { provideRouter, withComponentInputBinding, withInMemoryScrolling, withViewTransitions } from '@angular/router';
import { provideClientHydration, withEventReplay } from '@angular/platform-browser';
import { routes } from './app.routes';

/** Local responsive images: "/images/work/vult-1" + width -> "/images/work/vult-1-1280.webp". */
export function localImageLoader({ src, width, loaderParams }: ImageLoaderConfig): string {
  return `${src}-${width ?? loaderParams?.['fallback'] ?? 1280}.webp`;
}

// No zone.js anywhere: Angular 22 is zoneless by default, change detection is driven by signals.
export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(
      routes,
      withComponentInputBinding(),
      withViewTransitions({ skipInitialTransition: true }),
      // Scroll-to-top is handled in App for real navigations only: the router's own reset also fired on the
      // initial (hydration) navigation and could yank a visitor who had already started scrolling back to the top.
      withInMemoryScrolling({ scrollPositionRestoration: 'disabled', anchorScrolling: 'enabled' }),
    ),
    provideClientHydration(withEventReplay()),
    { provide: IMAGE_LOADER, useValue: localImageLoader },
    { provide: IMAGE_CONFIG, useValue: { disableImageSizeWarning: true, disableImageLazyLoadWarning: true } },
  ],
};

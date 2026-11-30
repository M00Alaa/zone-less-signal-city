import { Injectable, signal } from '@angular/core';

/** Shared state between the page text (always there) and the lazily loaded 3D city. */
@Injectable({ providedIn: 'root' })
export class CityState {
  /** Project index whose stop is in the middle of the viewport (-1: none). */
  readonly active = signal(-1);
  /** Project index under the pointer in the 3D city (-1: none). */
  readonly hover = signal(-1);
  /** The 3D city is on screen. */
  readonly live = signal(false);
  /** 0..1 while the city is being built (shown as a small loader). */
  readonly progress = signal(-1);
  /** Ambient sound (off by default). */
  readonly sound = signal(false);
  /** Free-look explore mode. */
  readonly explore = signal(false);
  /** Smooth scroll provided by the 3D layer (Lenis) once it is loaded. */
  scrollTo?: (el: HTMLElement, block: 'center' | 'start') => void;
}

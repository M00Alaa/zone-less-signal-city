import { Injectable, signal } from '@angular/core';

/** Tiny shared state between the prerendered page, the HUD and the (lazy) 3D scene. */
@Injectable({ providedIn: 'root' })
export class CityState {
  /** Project stop currently centred in the viewport (-1 = hero / outro). */
  readonly active = signal(-1);
  /** Project building under the pointer in the 3D scene (-1 = none). */
  readonly hover = signal(-1);
  /** True once the WebGL city has rendered its first frame. */
  readonly live = signal(false);
}

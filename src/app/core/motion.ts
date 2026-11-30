import { PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

/** True in the browser when the user has not asked for reduced motion. */
export function motionAllowed(): boolean {
  if (!isPlatformBrowser(inject(PLATFORM_ID))) return false;
  return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** True for a precise pointer that can hover (mouse / trackpad). */
export function finePointer(): boolean {
  return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
}

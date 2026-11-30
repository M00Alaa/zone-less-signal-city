import { RenderMode, ServerRoute } from '@angular/ssr';
import { CASE_STUDIES } from './data/profile';

const slugs = async () => CASE_STUDIES.map((c) => ({ slug: c.slug }));

// Everything is prerendered to static HTML at build time (outputMode: "static"), in both languages.
export const serverRoutes: ServerRoute[] = [
  { path: 'work/:slug', renderMode: RenderMode.Prerender, getPrerenderParams: slugs },
  { path: 'ar/work/:slug', renderMode: RenderMode.Prerender, getPrerenderParams: slugs },
  { path: '**', renderMode: RenderMode.Prerender },
];

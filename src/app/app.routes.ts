import { inject } from '@angular/core';
import { CanActivateFn, Routes } from '@angular/router';
import { I18n } from './core/i18n.service';
import { Lang } from './core/lang';

/** Sets the language before any page of that branch renders (also during prerender). */
const lang = (l: Lang): CanActivateFn => () => {
  inject(I18n).setLang(l);
  return true;
};

const pages: Routes = [
  { path: '', loadComponent: () => import('./pages/home').then((m) => m.HomePage) },
  { path: 'work', loadComponent: () => import('./pages/work').then((m) => m.WorkPage) },
  { path: 'work/:slug', loadComponent: () => import('./pages/case-study').then((m) => m.CaseStudyPage) },
  { path: 'experience', loadComponent: () => import('./pages/experience').then((m) => m.ExperiencePage) },
  { path: 'skills', loadComponent: () => import('./pages/skills').then((m) => m.SkillsPage) },
  { path: 'about', loadComponent: () => import('./pages/about').then((m) => m.AboutPage) },
  { path: 'contact', loadComponent: () => import('./pages/contact').then((m) => m.ContactPage) },
  { path: '404', loadComponent: () => import('./pages/not-found').then((m) => m.NotFoundPage) },
  { path: '**', loadComponent: () => import('./pages/not-found').then((m) => m.NotFoundPage) },
];

/** English at the root (default), Arabic under /ar. Both are fully prerendered. */
export const routes: Routes = [
  { path: 'ar', canActivate: [lang('ar')], children: pages },
  { path: '', canActivate: [lang('en')], children: pages },
];

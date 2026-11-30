import { ChangeDetectionStrategy, Component, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { FormsModule, NgForm } from '@angular/forms';
import { Icon } from '../shared/icon';
import { SeoService } from '../core/seo.service';
import { I18n } from '../core/i18n.service';
import { PROFILE, SITE } from '../data/profile';

type Status = 'idle' | 'sending' | 'sent' | 'error';

/**
 * Contact form, delivered by Web3Forms (https://web3forms.com) to Mohamed's inbox.
 * Config (endpoint, public access key, subject) lives in src/app/data/site.config.json.
 * The access key is public by design (it only allows sending to the registered inbox).
 * If the request fails, the visitor gets a pre-filled mailto link as a fallback.
 */
@Component({
  selector: 'app-contact',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, Icon],
  template: `
    @let ui = i.ui().contact;
    <section class="container page-head contact">
      <div>
        <p class="eyebrow">{{ ui.eyebrow }}</p>
        <h1 class="page-title">{{ ui.titleA }}<span class="accent">{{ ui.titleB }}</span></h1>
        <p class="section__lead">{{ ui.lead }}</p>

        <ul class="channels">
          <li class="card channel">
            <app-icon name="mail" [size]="20" />
            <div>
              <p class="channel__label">{{ ui.email }}</p>
              <a [href]="'mailto:' + p.email" class="channel__value" dir="ltr">{{ p.email }}</a>
            </div>
            <button type="button" class="btn btn--sm btn--ghost" (click)="copyEmail()">
              <app-icon [name]="copied() ? 'check' : 'copy'" [size]="16" /> {{ copied() ? ui.copied : ui.copy }}
            </button>
          </li>
          <li class="card channel">
            <app-icon name="linkedin" [size]="20" />
            <div>
              <p class="channel__label">LinkedIn</p>
              <a [href]="p.links.linkedin" target="_blank" rel="noopener" class="channel__value" dir="ltr">in/mohamed-alaa</a>
            </div>
          </li>
          <li class="card channel">
            <app-icon name="github" [size]="20" />
            <div>
              <p class="channel__label">GitHub</p>
              <a [href]="p.links.github" target="_blank" rel="noopener" class="channel__value" dir="ltr">M00Alaa</a>
            </div>
          </li>
          <li class="card channel">
            <app-icon name="x" [size]="20" />
            <div>
              <p class="channel__label">X</p>
              <a [href]="p.links.x" target="_blank" rel="noopener" class="channel__value" dir="ltr">{{ p.links.xHandle }}</a>
            </div>
          </li>
        </ul>
        <p class="muted small"><app-icon name="globe" [size]="15" /> {{ i.t(p.location) }} · <span dir="ltr">{{ p.timezone }}</span> · {{ ui.availableNow }}</p>
      </div>

      <form class="card contact-form" #f="ngForm" (ngSubmit)="submit(f)" novalidate>
        <h2 class="h3">{{ ui.formTitle }}</h2>
        <div class="field">
          <label for="name">{{ ui.name }}</label>
          <input id="name" name="name" type="text" autocomplete="name" required [(ngModel)]="model.name" #name="ngModel"
            [attr.aria-invalid]="name.invalid && (name.touched || f.submitted)" aria-describedby="name-err" />
          @if (name.invalid && (name.touched || f.submitted)) { <p id="name-err" class="field__err">{{ ui.nameErr }}</p> }
        </div>
        <div class="field">
          <label for="email">{{ ui.email }}</label>
          <input id="email" name="email" type="email" autocomplete="email" required email [(ngModel)]="model.email" #email="ngModel" dir="ltr"
            [attr.aria-invalid]="email.invalid && (email.touched || f.submitted)" aria-describedby="email-err" />
          @if (email.invalid && (email.touched || f.submitted)) { <p id="email-err" class="field__err">{{ ui.emailErr }}</p> }
        </div>
        <div class="field">
          <label for="company">{{ ui.company }} <span class="muted">{{ ui.optional }}</span></label>
          <input id="company" name="company" type="text" autocomplete="organization" [(ngModel)]="model.company" />
        </div>
        <div class="field">
          <label for="message">{{ ui.message }}</label>
          <textarea id="message" name="message" rows="5" required minlength="10" [(ngModel)]="model.message" #msg="ngModel"
            [attr.aria-invalid]="msg.invalid && (msg.touched || f.submitted)" aria-describedby="msg-err"></textarea>
          @if (msg.invalid && (msg.touched || f.submitted)) { <p id="msg-err" class="field__err">{{ ui.messageErr }}</p> }
        </div>
        <!-- Honeypot for spam bots (Web3Forms "botcheck"). Humans never see or fill it. -->
        <div class="hp" aria-hidden="true">
          <label for="botcheck">{{ ui.honeypot }}</label>
          <input id="botcheck" name="botcheck" type="checkbox" tabindex="-1" autocomplete="off" [(ngModel)]="model.botcheck" />
        </div>

        <button type="submit" class="btn btn--primary btn--block" [disabled]="status() === 'sending'">
          {{ status() === 'sending' ? ui.sending : ui.send }} <app-icon name="arrow" />
        </button>

        <p class="form-status" role="status" aria-live="polite">
          @switch (status()) {
            @case ('sent') { <span class="ok">{{ ui.sent }}</span> }
            @case ('error') {
              <span class="err">{{ ui.error }} <a [href]="'mailto:' + p.email" dir="ltr">{{ p.email }}</a></span>
              <a class="link-arrow form-status__mail" [href]="mailto()"><app-icon name="mail" [size]="16" /> {{ ui.openMailApp }}</a>
            }
          }
        </p>
      </form>
    </section>
  `,
})
export class ContactPage {
  protected readonly i = inject(I18n);
  protected readonly p = PROFILE;
  protected readonly status = signal<Status>('idle');
  protected readonly copied = signal(false);
  protected readonly mailto = signal('');
  protected readonly model = { name: '', email: '', company: '', message: '', botcheck: false };
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  constructor() {
    const seo = this.i.ui().seo.contact;
    inject(SeoService).set({ title: seo.title, description: seo.description, path: '/contact' });
  }

  protected async copyEmail(): Promise<void> {
    if (!this.isBrowser) return;
    try {
      await navigator.clipboard.writeText(this.p.email);
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2000);
    } catch {
      location.href = `mailto:${this.p.email}`;
    }
  }

  protected async submit(form: NgForm): Promise<void> {
    if (form.invalid || !this.isBrowser) return;
    if (this.model.botcheck) return; // bot

    const { name, email, company, message } = this.model;
    const cfg = SITE.contactForm;
    this.status.set('sending');
    try {
      const res = await fetch(cfg.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          access_key: cfg.accessKey,
          subject: cfg.subject,
          from_name: 'zone-less portfolio',
          name,
          email,
          company,
          message,
          language: this.i.lang(),
          botcheck: false,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { success?: boolean };
      if (!res.ok || data.success === false) throw new Error(String(res.status));
      this.status.set('sent');
      form.resetForm();
    } catch {
      const subject = this.i.fill(this.i.ui().contact.mailSubject, { name }) + (company ? ` (${company})` : '');
      const body = `${message}\n\n— ${name}\n${email}${company ? `\n${company}` : ''}`;
      this.mailto.set(`mailto:${this.p.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`);
      this.status.set('error');
    }
  }
}

import { Component, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute } from '@angular/router';
import { API_URL, apiErrorMessage } from '../../core/api';
import { SeoService } from '../../core/seo.service';
import { SUPPORT_EMAIL } from '../../core/site';
import { StatusCardComponent } from '../../components/status-card.component';

type State = 'loading' | 'missing' | 'done' | 'expired' | 'error';

/**
 * Target of the "confirm your email" email: /verify-email?token=...
 * The token is sent with a POST from the browser, so mail scanners that only
 * fetch the page cannot use it up.
 */
@Component({
  standalone: true,
  selector: 'app-verify-email-page',
  imports: [StatusCardComponent],
  template: `
    @switch (state()) {
      @case ('loading') {
        <app-status-card eyebrow="Your account" title="Confirming your email" tone="loading">
          <p>This takes a second&hellip;</p>
        </app-status-card>
      }

      @case ('done') {
        <app-status-card eyebrow="Your account" title="Your email is confirmed" icon="mail-check" tone="success">
          <p>Thanks. You can close this page and carry on in the Steeze app.</p>
        </app-status-card>
      }

      @case ('missing') {
        <app-status-card eyebrow="Your account" title="This link is incomplete" icon="circle-alert" tone="warning">
          <p>
            The confirmation link is missing part of its address. Open the link from the email again, or copy the whole link
            into your browser.
          </p>
        </app-status-card>
      }

      @case ('expired') {
        <app-status-card eyebrow="Your account" title="This link has expired" icon="circle-alert" tone="warning">
          <p>
            Confirmation links work once and last 24 hours. If you have already confirmed your email, there is nothing more
            to do.
          </p>
          <p>
            Otherwise, sign in to the Steeze app and ask for a new confirmation email, or write to
            <a [href]="'mailto:' + supportEmail">{{ supportEmail }}</a> from the address you signed up with.
          </p>
        </app-status-card>
      }

      @case ('error') {
        <app-status-card eyebrow="Your account" title="We could not confirm your email" icon="circle-alert" tone="warning">
          <p>{{ error() }}</p>
          <button type="button" class="btn-primary" (click)="verify()">Try again</button>
        </app-status-card>
      }
    }
  `
})
export class VerifyEmailPage {
  private readonly http = inject(HttpClient);

  readonly supportEmail = SUPPORT_EMAIL;
  readonly state = signal<State>('loading');
  readonly error = signal('');

  private token = '';

  constructor(seo: SeoService) {
    seo.apply({
      title: 'Confirm your email',
      description: 'Confirm the email address on your Steeze account.',
      path: 'verify-email',
      noindex: true
    });

    if (isPlatformBrowser(inject(PLATFORM_ID))) {
      this.token = inject(ActivatedRoute).snapshot.queryParamMap.get('token')?.trim() ?? '';
      if (this.token) {
        this.verify();
      } else {
        this.state.set('missing');
      }
    }
  }

  verify(): void {
    this.state.set('loading');
    this.http.post(`${API_URL}/auth/verify-email`, { token: this.token }).subscribe({
      next: () => this.state.set('done'),
      error: (err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 400) {
          this.state.set('expired');
        } else {
          this.error.set(apiErrorMessage(err));
          this.state.set('error');
        }
      }
    });
  }
}

import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SeoService } from '../../core/seo.service';
import { OPERATOR_NAME, SUPPORT_EMAIL } from '../../core/site';
import { AnalyticsService } from '../../core/analytics';

@Component({
  standalone: true,
  selector: 'app-privacy-page',
  imports: [RouterLink],
  templateUrl: './privacy.page.html'
})
export class PrivacyPage {
  readonly operator = OPERATOR_NAME;
  readonly supportEmail = SUPPORT_EMAIL;
  readonly analytics = inject(AnalyticsService);

  /** Keep in step with the services the API, app and site actually use. */
  readonly processors = [
    { name: 'Paystack', role: 'takes payments, issues refunds, checks payout bank accounts and pays designers.' },
    { name: 'Open Tailor', role: 'holds the body measurements you choose to link.' },
    { name: 'Cloudinary', role: 'stores the images uploaded to Steeze, such as design photos and profile pictures.' },
    { name: 'Google', role: 'provides Sign in with Google, and the fonts on this website.' },
    { name: 'Firebase Cloud Messaging (Google)', role: 'delivers push notifications to your phone.' },
    { name: 'Resend', role: 'sends our emails, such as order updates and password resets.' },
    { name: 'Vercel', role: 'hosts this website and the Steeze API.' },
    { name: 'Neon', role: 'hosts the Steeze database.' },
    { name: 'Cloudflare R2', role: 'hosts the Android app download.' },
    { name: 'PostHog', role: 'product analytics: counts visits to this website and how the app is used (see section 9).' }
  ];

  constructor(seo: SeoService) {
    seo.apply({
      title: 'Privacy policy',
      description:
        'What personal data Steeze collects, why, who we share it with (including Paystack, Google and our hosting providers), how long we keep it and how to delete your account.',
      path: 'privacy'
    });
  }
}

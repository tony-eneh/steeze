import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SeoService } from '../../core/seo.service';
import { SettingsService } from '../../core/settings.service';
import { OPERATOR_NAME, SUPPORT_EMAIL } from '../../core/site';

@Component({
  standalone: true,
  selector: 'app-terms-page',
  imports: [RouterLink],
  templateUrl: './terms.page.html'
})
export class TermsPage {
  readonly settings = inject(SettingsService);
  readonly operator = OPERATOR_NAME;
  readonly supportEmail = SUPPORT_EMAIL;

  constructor(seo: SeoService) {
    seo.apply({
      title: 'Terms of service',
      description:
        'The terms that govern use of the Steeze marketplace by customers and designers, including payments, escrow, returns and account rules.',
      path: 'terms'
    });
  }
}

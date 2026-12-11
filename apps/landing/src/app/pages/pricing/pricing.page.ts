import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SeoService } from '../../core/seo.service';
import { SettingsService, formatNaira } from '../../core/settings.service';
import { IconComponent } from '../../components/icon.component';
import { PageHeaderComponent } from '../../components/page-header.component';

@Component({
  standalone: true,
  selector: 'app-pricing-page',
  imports: [RouterLink, IconComponent, PageHeaderComponent],
  templateUrl: './pricing.page.html'
})
export class PricingPage {
  readonly settings = inject(SettingsService);

  /** Worked example: a design with a fabric upgrade, at the current rates. */
  readonly example = computed(() => {
    const base = 45_000;
    const fabric = 5_000;
    const garment = base + fabric;
    const delivery = this.settings.deliveryFee();
    const commission = Math.round(garment * this.settings.commissionRate()) / 100;

    return {
      base: formatNaira(base),
      fabric: formatNaira(fabric),
      delivery: delivery > 0 ? formatNaira(delivery) : '',
      total: formatNaira(garment + delivery),
      commission: formatNaira(commission),
      payout: formatNaira(garment - commission)
    };
  });

  constructor(seo: SeoService) {
    seo.apply({
      title: 'Pricing and fees',
      description:
        'No listing fees and no monthly subscription. Steeze takes a commission on completed orders, and return courier fees are a flat published rate.',
      path: 'pricing'
    });
  }
}

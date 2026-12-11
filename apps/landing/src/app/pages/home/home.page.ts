import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { APP_RELEASE, APP_RELEASE_SIZE } from '../../core/app-release';
import { SeoService } from '../../core/seo.service';
import { SettingsService } from '../../core/settings.service';
import { AppDownloadComponent } from '../../components/app-download.component';
import { DownloadButtonComponent } from '../../components/download-button.component';
import { FeaturedDesignersComponent } from '../../components/featured-designers.component';
import { IconComponent } from '../../components/icon.component';
import { ReleaseMetaComponent } from '../../components/release-meta.component';

@Component({
  standalone: true,
  selector: 'app-home-page',
  imports: [RouterLink, AppDownloadComponent, DownloadButtonComponent, FeaturedDesignersComponent, IconComponent, ReleaseMetaComponent],
  templateUrl: './home.page.html'
})
export class HomePage {
  readonly settings = inject(SettingsService);

  readonly assurances = computed(() => [
    { icon: 'shield-check', title: 'Escrow protection', text: 'Paid only when you confirm' },
    { icon: 'rotate-ccw', title: `${this.settings.windowAdjective()} returns`, text: 'Courier collects it for you' },
    { icon: 'badge-check', title: 'Verified designers', text: 'Reviewed by the Steeze team' },
    { icon: 'truck', title: 'Courier delivery', text: 'Collected and brought to you' }
  ]);

  readonly reasons = [
    {
      icon: 'star',
      title: 'Designers worth ordering from',
      text: 'Every designer has a public portfolio and a rating built only from completed orders, so you are never guessing about quality.'
    },
    {
      icon: 'receipt',
      title: 'Priced before you commit',
      text: 'Fabric choices, add-ons like embroidery, and size-based pricing are all totalled up front. The price you see at checkout is the price you pay.'
    },
    {
      icon: 'wallet',
      title: 'Your money is held, not handed over',
      text: 'Steeze holds payment in escrow and only releases it to the designer after you confirm the delivered piece.'
    }
  ];

  readonly steps = computed(() => [
    { icon: 'shirt', title: 'Pick a design', text: 'Filter by category, budget, and designer rating.' },
    { icon: 'palette', title: 'Make it yours', text: 'Choose fabric, colour, and add-ons, and attach your measurements.' },
    { icon: 'lock', title: 'Pay into escrow', text: 'Your card is charged, but the designer is not paid yet.' },
    {
      icon: 'package',
      title: 'Receive and confirm',
      text: `A courier delivers to you. Confirm and the designer gets paid, or request a return within ${this.settings.window()}.`
    }
  ]);

  constructor(seo: SeoService) {
    seo.apply({
      title: 'Bespoke fashion, made for you | Steeze',
      description:
        'Order custom clothing from trusted designers. Choose your fabric and finish, send measurements once, and pay into escrow that only releases when you confirm delivery.',
      path: '',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'SoftwareApplication',
        name: 'Steeze',
        description:
          'Order made-to-measure clothing from verified designers, pay into escrow and confirm delivery before the designer is paid.',
        operatingSystem: 'Android',
        applicationCategory: 'ShoppingApplication',
        softwareVersion: APP_RELEASE.version,
        fileSize: APP_RELEASE_SIZE,
        dateModified: APP_RELEASE.publishedOn,
        downloadUrl: APP_RELEASE.url,
        url: seo.url(''),
        image: seo.url('/assets/brand/icon-512.png'),
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'NGN' },
        publisher: { '@id': seo.url('/#organization') }
      }
    });
  }
}

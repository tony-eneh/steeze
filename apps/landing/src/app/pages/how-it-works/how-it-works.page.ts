import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SeoService } from '../../core/seo.service';
import { SettingsService } from '../../core/settings.service';
import { AppDownloadComponent } from '../../components/app-download.component';
import { DownloadButtonComponent } from '../../components/download-button.component';
import { IconComponent } from '../../components/icon.component';
import { PageHeaderComponent } from '../../components/page-header.component';

@Component({
  standalone: true,
  selector: 'app-how-it-works-page',
  imports: [RouterLink, AppDownloadComponent, DownloadButtonComponent, IconComponent, PageHeaderComponent],
  templateUrl: './how-it-works.page.html'
})
export class HowItWorksPage {
  private readonly settings = inject(SettingsService);

  readonly steps = computed(() => [
    {
      icon: 'shirt',
      title: 'Find a design',
      text: "Browse by category, gender, price range or designer. Every listing shows the base price, the fabrics available, optional add-ons and the designer's typical turnaround in days."
    },
    {
      icon: 'ruler',
      title: 'Customise and add measurements',
      text: 'Pick your fabric, colour and any add-ons such as embroidery or custom buttons. Link your Open Tailor measurements once and reuse them on every future order.'
    },
    {
      icon: 'lock',
      title: 'Pay into escrow',
      text: 'Checkout is handled by Paystack. The money leaves your account but is held by Steeze, not passed to the designer.'
    },
    {
      icon: 'scissors',
      title: 'The designer makes it',
      text: 'You are notified when the designer accepts the order, starts work and marks it ready. If a designer rejects an order, you are refunded in full.'
    },
    {
      icon: 'truck',
      title: 'Courier delivery',
      text: "Steeze dispatches a courier to collect from the designer's shop and deliver to your address, with status updates along the way."
    },
    {
      icon: 'check',
      title: 'Confirm or return',
      text: `You have ${this.settings.calendarWindow()} from delivery to confirm you are happy or request a return. Confirming releases the funds. If you do nothing, the order auto-confirms once the ${this.settings.windowAdjective()} window ends.`
    },
    {
      icon: 'star',
      title: 'Rate each other',
      text: 'Once an order is confirmed, you and the designer can each leave a rating. Ratings only come from real completed orders.'
    }
  ]);

  readonly problems = computed(() => [
    {
      icon: 'undo-2',
      title: 'Request a return',
      text: `Raise a return within ${this.settings.window()} of delivery with a reason. Steeze reviews it and dispatches a courier to collect the piece from you.`
    },
    {
      icon: 'package',
      title: 'The piece goes back',
      text: 'The courier returns the garment to the designer, and the order is marked returned once it arrives.'
    },
    {
      icon: 'banknote',
      title: 'Who pays the courier',
      text: "Where the work was not up to standard, the flat return courier fee is deducted from the designer's held funds rather than charged to you."
    }
  ]);

  constructor(seo: SeoService) {
    seo.apply({
      title: 'How Steeze works',
      description:
        'From browsing a catalogue to confirming delivery: how ordering, escrow payment, courier delivery, returns and ratings work on Steeze.',
      path: 'how-it-works'
    });
  }
}

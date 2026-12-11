import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { APP_RELEASE, APP_RELEASE_DATE, APP_RELEASE_SIZE } from '../../core/app-release';
import { SeoService } from '../../core/seo.service';
import { SettingsService } from '../../core/settings.service';
import { DownloadButtonComponent } from '../../components/download-button.component';
import { IconComponent } from '../../components/icon.component';
import { PageHeaderComponent } from '../../components/page-header.component';

interface FaqGroup {
  id: string;
  icon: string;
  title: string;
  items: { q: string; a: string }[];
}

@Component({
  standalone: true,
  selector: 'app-faq-page',
  imports: [RouterLink, DownloadButtonComponent, IconComponent, PageHeaderComponent],
  templateUrl: './faq.page.html'
})
export class FaqPage {
  private readonly settings = inject(SettingsService);

  readonly release = APP_RELEASE;
  readonly releaseSize = APP_RELEASE_SIZE;
  readonly releaseDate = APP_RELEASE_DATE;

  readonly installSteps = [
    'On your Android phone, tap any "Download for Android" button. If your browser warns that this type of file can harm your device, choose Download anyway.',
    'Open the downloaded file from the notification or your Downloads folder.',
    'If Android says your browser is not allowed to install unknown apps, tap Settings, turn on "Allow from this source", then go back.',
    'Tap Install. If Google Play Protect warns that it does not recognise the app, choose More details, then Install anyway (the wording varies between phones). It warns because Steeze is not on the Play Store yet.',
    'Open Steeze and sign in, or create an account.'
  ];

  readonly groups = computed<FaqGroup[]>(() => {
    const calendarWindow = this.settings.calendarWindow();
    const returnWindow = this.settings.window();
    const windowAdjective = this.settings.windowAdjective();
    const commission = this.settings.commission();

    return [
      {
        id: 'ordering',
        icon: 'wallet',
        title: 'Ordering and payment',
        items: [
          {
            q: 'When is the designer actually paid?',
            a: `Not when you pay. Steeze holds your payment in escrow and releases it to the designer only after you confirm the delivered order, or once the ${windowAdjective} window after delivery ends without a return request.`
          },
          {
            q: 'What happens if a designer rejects my order?',
            a: 'The order is cancelled and your payment is refunded in full. Nothing is deducted.'
          },
          {
            q: 'Can I cancel an order?',
            a: 'Yes, until the designer accepts it. If you have already paid, you are refunded in full. After the designer accepts, the order can no longer be cancelled, because they start work on a piece cut to your measurements.'
          },
          {
            q: 'How do refunds reach me?',
            a: 'Paystack returns the money to the card or account you paid with. Your bank may take a few working days to show it.'
          },
          {
            q: 'Which payment methods can I use?',
            a: 'Checkout runs on Paystack, so any card or bank method Paystack supports in your country works.'
          },
          {
            q: 'How long will my order take?',
            a: "Each design shows the designer's estimated production time in days. Courier delivery is on top of that and depends on your address."
          }
        ]
      },
      {
        id: 'fit',
        icon: 'ruler',
        title: 'Measurements and fit',
        items: [
          {
            q: 'How do I give my measurements?',
            a: 'Link your Open Tailor profile to your Steeze account once. Your measurements are then attached to every order you place, and you can update them at any time.'
          },
          {
            q: 'What if the fit is wrong?',
            a: `Raise a return within ${returnWindow} of delivery. If the piece does not match the measurements you supplied, the return courier fee is deducted from the designer rather than charged to you.`
          }
        ]
      },
      {
        id: 'returns',
        icon: 'rotate-ccw',
        title: 'Returns',
        items: [
          {
            q: 'How long do I have to return something?',
            a: `${calendarWindow} from delivery. Once that window ends without a return request, the order auto-confirms and the funds are released.`
          },
          {
            q: 'Do I have to arrange the return myself?',
            a: 'No. Steeze dispatches a courier to collect the piece from you and return it to the designer.'
          },
          {
            q: 'Can I return something just because I changed my mind?',
            a: 'These are made-to-order pieces cut to your measurements, so change-of-mind returns are not guaranteed. Returns exist for work that does not match what was ordered.'
          }
        ]
      },
      {
        id: 'app',
        icon: 'smartphone',
        title: 'The app',
        items: [
          {
            q: 'Where do I get the Steeze app?',
            a: `Download it from this site with any of the "Download for Android" buttons. It is free and needs Android ${APP_RELEASE.minAndroid} or later. The current version is ${APP_RELEASE.version} (${APP_RELEASE_SIZE}, updated ${APP_RELEASE_DATE}).`
          },
          {
            q: 'Android or Play Protect warns me about the file. What do I do?',
            a: 'Steeze is installed from an APK file because it is not on the Play Store yet, so Android asks before installing it and Google Play Protect may say it does not recognise the app. Follow "Installing the app" below: allow your browser to install apps, then choose to install anyway.'
          },
          {
            q: 'How do I update the app?',
            a: 'Download the latest version from this site and install it over the one you have. Your account and orders are kept, because they are stored with Steeze, not on your phone.'
          },
          {
            q: 'Is there an iPhone app?',
            a: 'No. At the moment the Steeze app is available for Android only.'
          }
        ]
      },
      {
        id: 'designers',
        icon: 'scissors',
        title: 'For designers',
        items: [
          {
            q: 'What does it cost to list?',
            a: `Nothing. Steeze takes a ${commission} commission on completed orders and charges no listing or subscription fee.`
          },
          {
            q: 'When do I get paid?',
            a: `When the customer confirms the delivered order, or automatically once the ${windowAdjective} window after delivery ends without a return request.`
          },
          {
            q: 'Who pays for a return courier?',
            a: 'Where the return is because the work was not up to standard, the flat fee is deducted from your held funds.'
          },
          {
            q: 'Can I rate customers?',
            a: 'Yes. Ratings are bidirectional and unlock for both parties once an order is confirmed.'
          }
        ]
      }
    ];
  });

  constructor(seo: SeoService) {
    seo.apply({
      title: 'Frequently asked questions',
      description:
        'Answers on escrow payments, the 2-day return window, measurements, delivery times, designer payouts, ratings and installing the Steeze app.',
      path: 'faq',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: this.groups()
          .flatMap((group) => group.items)
          .map((item) => ({
            '@type': 'Question',
            name: item.q,
            acceptedAnswer: { '@type': 'Answer', text: item.a }
          }))
      }
    });
  }
}

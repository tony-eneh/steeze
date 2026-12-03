import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SeoService } from '../../core/seo.service';
import { SettingsService } from '../../core/settings.service';
import { AppDownloadComponent } from '../../components/app-download.component';
import { DownloadButtonComponent } from '../../components/download-button.component';
import { IconComponent } from '../../components/icon.component';
import { PageHeaderComponent } from '../../components/page-header.component';

@Component({
  standalone: true,
  selector: 'app-for-designers-page',
  imports: [RouterLink, AppDownloadComponent, DownloadButtonComponent, IconComponent, PageHeaderComponent],
  templateUrl: './for-designers.page.html'
})
export class ForDesignersPage {
  readonly settings = inject(SettingsService);

  readonly benefits = [
    {
      icon: 'camera',
      title: 'A catalogue that sells for you',
      text: 'Upload photos, set a base price, and define the fabrics, add-ons and size-based pricing you offer. Customers see the true total before they order.'
    },
    {
      icon: 'clipboard-list',
      title: 'Orders you can plan around',
      text: 'Accept or reject each order, set your own turnaround, and move it through in-progress and ready-for-pickup as you work.'
    },
    {
      icon: 'hand-coins',
      title: 'Payment you can count on',
      text: 'The customer pays before you cut a single piece of fabric. The money is already held by Steeze when the order reaches you.'
    },
    {
      icon: 'truck',
      title: 'Couriers arranged for you',
      text: 'Mark an order ready and Steeze dispatches a courier to your shop. You never have to negotiate delivery.'
    },
    {
      icon: 'star',
      title: 'A rating that reflects real work',
      text: 'Only customers who completed an order with you can rate you, and you rate them back. No drive-by reviews.'
    },
    {
      icon: 'layout-dashboard',
      title: 'Earnings in one place',
      text: 'Track held funds, released payouts and deductions from your dashboard instead of reconciling transfers by hand.'
    }
  ];

  readonly steps = [
    {
      title: 'Register as a designer',
      text: 'Download the app and sign up with your business name and shop address. Your shop address is where couriers collect from.'
    },
    {
      title: 'Get verified',
      text: 'The Steeze team reviews new designer profiles. Verified designers carry a badge on their listings.'
    },
    {
      title: 'Publish your first designs',
      text: 'Add photos, fabrics, add-ons and sizes. Keep a design unpublished while you are still setting it up.'
    },
    {
      title: 'Start taking orders',
      text: 'You are notified as orders come in, and paid once each customer confirms delivery.'
    }
  ];

  readonly expectations = [
    {
      icon: 'camera',
      title: 'Accurate listings',
      text: 'Photos should be of your own work, and prices should reflect what you will actually charge.'
    },
    {
      icon: 'clock',
      title: 'Honest turnarounds',
      text: 'Set an estimate you can hit. Repeatedly missing it affects your standing on the platform.'
    },
    {
      icon: 'heart-handshake',
      title: 'Standing behind your work',
      text: 'If a piece is returned because the work was not up to standard, the flat return courier fee comes out of your held funds.'
    }
  ];

  constructor(seo: SeoService) {
    seo.apply({
      title: 'Sell your designs on Steeze',
      description:
        'List your catalogue, set fabric and add-on pricing, accept orders and get paid once the customer confirms delivery. Steeze handles payments, couriers and disputes.',
      path: 'for-designers'
    });
  }
}

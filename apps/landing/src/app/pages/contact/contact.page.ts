import { Component } from '@angular/core';
import { SeoService } from '../../core/seo.service';
import { SUPPORT_EMAIL } from '../../core/site';
import { IconComponent } from '../../components/icon.component';
import { PageHeaderComponent } from '../../components/page-header.component';

@Component({
  standalone: true,
  selector: 'app-contact-page',
  imports: [IconComponent, PageHeaderComponent],
  templateUrl: './contact.page.html'
})
export class ContactPage {
  readonly routes = [
    {
      icon: 'package',
      title: 'Help with an order',
      text: 'Include your order number so we can look up its full history.',
      email: SUPPORT_EMAIL
    },
    {
      icon: 'scissors',
      title: 'Designer applications',
      text: 'Questions about verification, payouts or listing your catalogue.',
      email: SUPPORT_EMAIL
    },
    {
      icon: 'rotate-ccw',
      title: 'Disputes and returns',
      text: 'Raise the return in the app first so the courier can be dispatched, then write to us if you need a human.',
      email: SUPPORT_EMAIL
    },
    {
      icon: 'sparkles',
      title: 'Press',
      text: 'Interviews, brand assets and company background.',
      email: SUPPORT_EMAIL
    },
    {
      icon: 'heart-handshake',
      title: 'Partnerships',
      text: 'Couriers, payment providers and fabric suppliers.',
      email: SUPPORT_EMAIL
    },
    {
      icon: 'lock',
      title: 'Privacy and data',
      text: 'Requests about your personal data, including deletion and access.',
      email: SUPPORT_EMAIL
    }
  ];

  constructor(seo: SeoService) {
    seo.apply({
      title: 'Contact Steeze',
      description:
        'Reach the Steeze team about an order, a designer application, a dispute, press or partnerships.',
      path: 'contact'
    });
  }
}

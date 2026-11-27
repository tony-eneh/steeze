import { Component } from '@angular/core';
import { SeoService } from '../../core/seo.service';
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
      text: 'Fastest route is the in-app support option on the order itself, so we can see its full history.',
      email: 'support@steeze.com'
    },
    {
      icon: 'scissors',
      title: 'Designer applications',
      text: 'Questions about verification, payouts or listing your catalogue.',
      email: 'designers@steeze.com'
    },
    {
      icon: 'rotate-ccw',
      title: 'Disputes and returns',
      text: 'Raise the return in the app first so the courier can be dispatched, then write to us if you need a human.',
      email: 'disputes@steeze.com'
    },
    {
      icon: 'sparkles',
      title: 'Press',
      text: 'Interviews, brand assets and company background.',
      email: 'press@steeze.com'
    },
    {
      icon: 'heart-handshake',
      title: 'Partnerships',
      text: 'Couriers, payment providers and fabric suppliers.',
      email: 'partners@steeze.com'
    },
    {
      icon: 'lock',
      title: 'Privacy and data',
      text: 'Requests about your personal data, including deletion and access.',
      email: 'privacy@steeze.com'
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

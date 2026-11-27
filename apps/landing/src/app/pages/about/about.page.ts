import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SeoService } from '../../core/seo.service';
import { IconComponent } from '../../components/icon.component';
import { PageHeaderComponent } from '../../components/page-header.component';

@Component({
  standalone: true,
  selector: 'app-about-page',
  imports: [RouterLink, IconComponent, PageHeaderComponent],
  templateUrl: './about.page.html'
})
export class AboutPage {
  readonly values = [
    {
      icon: 'lock',
      title: 'Money moves last',
      text: 'Funds sit in escrow until the customer confirms. That constraint shapes the whole order lifecycle.'
    },
    {
      icon: 'star',
      title: 'Ratings are earned',
      text: 'Only a completed transaction unlocks a rating, in both directions. Reputation on Steeze reflects work actually done.'
    },
    {
      icon: 'receipt',
      title: 'Prices are whole',
      text: 'Fabric, add-ons, size adjustments and delivery are all in the total you see before you pay.'
    }
  ];

  constructor(seo: SeoService) {
    seo.apply({
      title: 'About Steeze',
      description:
        'Steeze is a marketplace for bespoke fashion. We handle payments, logistics and disputes so designers can focus on making clothes and customers can order with confidence.',
      path: 'about'
    });
  }
}

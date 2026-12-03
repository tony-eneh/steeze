import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SeoService } from '../../core/seo.service';
import { SUPPORT_EMAIL } from '../../core/site';
import { IconComponent } from '../../components/icon.component';
import { PageHeaderComponent } from '../../components/page-header.component';

/**
 * Public account deletion instructions. Google Play requires this URL.
 * Keep "erased" and "kept" in line with UsersService.deleteAccount in
 * apps/api/src/modules/users/users.service.ts.
 */
@Component({
  standalone: true,
  selector: 'app-delete-account-page',
  imports: [RouterLink, IconComponent, PageHeaderComponent],
  templateUrl: './delete-account.page.html'
})
export class DeleteAccountPage {
  readonly supportEmail = SUPPORT_EMAIL;
  readonly mailto = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('Delete my Steeze account')}`;

  readonly appSteps = [
    'Open the Steeze app and sign in.',
    'Go to Profile, then Settings.',
    'Tap Delete account.',
    'Confirm. If your account has a password, the app asks for it first.'
  ];

  readonly erased = [
    'Your name, email address, phone number and profile photo',
    'Your password and the link to your Google account',
    'The link to your Open Tailor measurements',
    'Saved addresses you never used on an order',
    'Your notifications and the device tokens used to send push notifications',
    'For designers: your bio, banner image, shop map location and bank account details. Your designs are unpublished and your shop is no longer listed.'
  ];

  readonly kept = [
    'Orders and payments you took part in: what was ordered, prices, dates, status history and payment records. The other person on the order and our accounts still need these, for refunds, disputes, tax and bookkeeping. They are no longer linked to your name, email address or phone number.',
    'The delivery address and measurements recorded on those orders, because the order was made and delivered using them.',
    'Ratings you gave or received, shown as coming from a deleted user.',
    "For designers: the business name and shop address on past orders, since that is where the courier collected them.",
    'Records that Paystack, our payment provider, must keep under its own rules.'
  ];

  constructor(seo: SeoService) {
    seo.apply({
      title: 'Delete your Steeze account',
      description:
        'How to delete your Steeze account in the app or by email, what is erased, and which order and payment records are kept.',
      path: 'delete-account'
    });
  }
}

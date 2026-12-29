import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardTitle,
  IonContent,
  IonHeader,
  IonIcon,
  IonSpinner,
  IonTitle,
  IonToolbar,
  NavController
} from '@ionic/angular/standalone';
import { ActivatedRoute } from '@angular/router';
import { Subscription } from 'rxjs';
import { PaymentsService } from '../../core/services/payments.service';
import { PaymentFlowService } from '../../core/services/payment-flow.service';
import { readApiError } from '../../core/services/api-error';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { AnalyticsService } from '../../core/services/analytics.service';

type PaymentState =
  | 'starting'
  | 'awaiting'
  | 'verifying'
  | 'success'
  | 'pending'
  | 'failed';

// Paystack transaction states that may still turn into a payment.
const STILL_PROCESSING = ['ongoing', 'pending', 'processing', 'queued'];

/**
 * /payment?orderId=ID starts a payment; /payment?reference=REF (from the
 * steeze://payment link or the web callback) verifies one.
 */
@Component({
  selector: 'app-payment',
  standalone: true,
  imports: [
    IonBackButton,
    IonButton,
    IonButtons,
    IonCard,
    IonCardContent,
    IonCardHeader,
    IonCardTitle,
    IonContent,
    IonHeader,
    IonIcon,
    IonSpinner,
    IonTitle,
    IonToolbar,
    MoneyPipe
  ],
  templateUrl: './payment.page.html',
  styleUrl: './payment.page.scss'
})
export class PaymentPage implements OnInit, OnDestroy {
  private readonly analytics = inject(AnalyticsService);

  state: PaymentState = 'starting';
  errorMessage = '';
  checkoutUrl = '';
  reference = '';
  orderId = '';
  orderNumber = '';
  amount = 0;

  private trackedPaid = '';

  private readonly subscriptions = new Subscription();
  private verifyRequest?: Subscription;

  constructor(
    private readonly route: ActivatedRoute,
    private readonly nav: NavController,
    private readonly payments: PaymentsService,
    private readonly flow: PaymentFlowService
  ) {}

  ngOnInit(): void {
    this.subscriptions.add(
      this.route.queryParamMap.subscribe((params) => {
        // Paystack's own redirect uses both names for the reference.
        const reference = params.get('reference') ?? params.get('trxref');
        const orderId = params.get('orderId');

        if (reference) {
          this.orderId = orderId ?? this.flow.pending?.orderId ?? this.orderId;
          this.verify(reference);
        } else if (orderId) {
          this.orderId = orderId;
          this.start();
        } else if (this.state === 'starting') {
          this.fail('No order was given to pay for.');
        }
      })
    );

    // Back from Paystack while this page is open: the tab closed, or the
    // steeze://payment link arrived.
    this.subscriptions.add(
      this.flow.returns$.subscribe((reference) => {
        if (this.state === 'success' && reference === this.reference) {
          return;
        }
        this.verify(reference);
      })
    );
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
    this.verifyRequest?.unsubscribe();
  }

  start(): void {
    if (!this.orderId) {
      return;
    }

    this.state = 'starting';
    this.errorMessage = '';

    this.payments.initialize(this.orderId).subscribe({
      next: ({ data }) => {
        this.reference = data.reference;
        this.checkoutUrl = data.authorizationUrl;
        this.state = 'awaiting';
        this.openCheckout();
      },
      error: (error) => this.fail(readApiError(error, 'Could not start the payment.'))
    });
  }

  openCheckout(): void {
    if (!this.checkoutUrl) {
      return;
    }

    void this.flow
      .openCheckout(this.checkoutUrl, {
        reference: this.reference,
        orderId: this.orderId
      })
      .catch(() =>
        this.fail('Could not open the Paystack checkout. Please try again.')
      );
  }

  verify(reference: string = this.reference): void {
    if (!reference) {
      return;
    }

    // The tab closing and the return link can both report the same payment.
    if (this.state === 'verifying' && reference === this.reference) {
      return;
    }

    this.reference = reference;
    this.state = 'verifying';
    this.errorMessage = '';
    this.verifyRequest?.unsubscribe();

    this.verifyRequest = this.payments.verify(reference).subscribe({
      next: ({ data }) => {
        this.orderId = data.orderId || this.orderId;
        this.orderNumber = data.orderNumber ?? '';
        this.amount = data.amount;

        if (data.status === 'success') {
          // Once per payment: the tab closing and the return link can both verify it.
          if (this.trackedPaid !== reference) {
            this.trackedPaid = reference;
            this.analytics.track('escrow_paid', { order_id: this.orderId });
          }
          this.state = 'success';
          this.flow.clear(reference);
          return;
        }

        if (STILL_PROCESSING.includes(data.status)) {
          this.state = 'pending';
          this.errorMessage =
            'Paystack has not finished with this payment yet. Check again in a moment.';
          return;
        }

        this.fail(
          data.status === 'abandoned'
            ? 'The checkout was closed before paying. Nothing was charged.'
            : 'The payment did not go through. Nothing was charged.'
        );
      },
      error: (error) =>
        this.fail(readApiError(error, 'Could not confirm the payment with Paystack.'))
    });
  }

  viewOrder(): void {
    if (!this.orderId) {
      this.goToOrders();
      return;
    }
    void this.nav.navigateRoot(['/tabs/orders']).then(() =>
      this.nav.navigateForward(['/orders', this.orderId])
    );
  }

  goToOrders(): void {
    void this.nav.navigateRoot('/tabs/orders');
  }

  private fail(message: string): void {
    this.state = 'failed';
    this.errorMessage = message;
  }
}

import { Component, EventEmitter, Input, Output } from '@angular/core';
import { IonButton, IonIcon } from '@ionic/angular/standalone';

/** An error card with a retry button, for screens that failed to load. */
@Component({
  selector: 'app-error-state',
  standalone: true,
  imports: [IonButton, IonIcon],
  template: `
    <div class="error-state" role="alert">
      <ion-icon name="cloud-offline-outline" aria-hidden="true"></ion-icon>
      <p>{{ message || 'Something went wrong.' }}</p>
      @if (retryLabel) {
        <ion-button fill="outline" size="small" (click)="retry.emit()">
          {{ retryLabel }}
        </ion-button>
      }
    </div>
  `,
  styles: [
    `
      .error-state {
        margin: 16px;
        padding: 24px 16px;
        background: #ffffff;
        border: 1px solid #eae1d2;
        border-radius: 14px;
        text-align: center;
        color: #52525f;
      }
      ion-icon {
        font-size: 32px;
        color: #a8432b;
      }
      p {
        margin: 8px 0 12px;
      }
    `
  ]
})
export class ErrorStateComponent {
  @Input() message = '';
  @Input() retryLabel = 'Try again';
  @Output() retry = new EventEmitter<void>();
}

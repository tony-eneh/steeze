import { Component, EventEmitter, Input, Output } from '@angular/core';

/** Google's branded sign-in button (light theme, per Google's guidelines). */
@Component({
  selector: 'app-google-button',
  standalone: true,
  templateUrl: './google-button.component.html',
  styleUrl: './google-button.component.scss'
})
export class GoogleButtonComponent {
  @Input() label = 'Continue with Google';
  @Input() busy = false;
  @Input() disabled = false;
  @Output() pressed = new EventEmitter<void>();
}

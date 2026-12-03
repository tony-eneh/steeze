import { Component, EventEmitter, Input, Output } from '@angular/core';
import { AsyncPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [MatToolbarModule, MatButtonModule, MatIconModule, AsyncPipe, RouterLink],
  templateUrl: './header.component.html',
  styleUrl: './header.component.scss'
})
export class HeaderComponent {
  /** Shown on phones, where the sidenav is hidden until opened. */
  @Input() showMenuButton = false;
  @Output() readonly menuClick = new EventEmitter<void>();

  readonly user$ = this.authService.user$;

  constructor(private authService: AuthService) {}

  logout(): void {
    this.authService.signOut(null);
  }
}

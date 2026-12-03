import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AsyncPipe } from '@angular/common';
import { BreakpointObserver } from '@angular/cdk/layout';
import { map, shareReplay } from 'rxjs/operators';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatSidenav, MatSidenavModule } from '@angular/material/sidenav';
import { HeaderComponent } from '../header/header.component';
import { SidebarComponent } from '../sidebar/sidebar.component';

@Component({
  selector: 'app-layout',
  standalone: true,
  imports: [RouterOutlet, AsyncPipe, MatSidenavModule, HeaderComponent, SidebarComponent],
  templateUrl: './layout.component.html',
  styleUrl: './layout.component.scss'
})
export class LayoutComponent {
  /** Phones and small tablets: the sidenav floats over the page and opens from the menu button. */
  readonly isHandset$ = this.breakpointObserver.observe('(max-width: 959.98px)').pipe(
    map((result) => result.matches),
    shareReplay({ bufferSize: 1, refCount: true })
  );

  private isHandset = false;

  constructor(private breakpointObserver: BreakpointObserver) {
    this.isHandset$.pipe(takeUntilDestroyed()).subscribe((value) => (this.isHandset = value));
  }

  closeOnHandset(drawer: MatSidenav): void {
    if (this.isHandset) {
      drawer.close();
    }
  }
}

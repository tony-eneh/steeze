import { Component, DestroyRef, OnInit } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { AdminApiService } from '../../../core/services/admin-api.service';
import { AdminDesign, DesignerDetail } from '../../../core/models/api.types';
import { StatusChipComponent } from '../../../shared/components/status-chip/status-chip.component';
import { CopyIdComponent } from '../../../shared/components/copy-id/copy-id.component';
import { NairaPipe } from '../../../shared/pipes/naira.pipe';
import { readApiError } from '../../../shared/utils/api-error';
import { PersonOrdersComponent } from '../../orders/person-orders/person-orders.component';
import { UserStatusService } from '../../users/user-status.service';
import { DesignerVerificationService } from '../designer-verification.service';

/** One designer (by profile id): shop, verification, payout account, every design and their orders. */
@Component({
  selector: 'app-designer-detail',
  standalone: true,
  imports: [
    DatePipe,
    DecimalPipe,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    StatusChipComponent,
    CopyIdComponent,
    NairaPipe,
    PersonOrdersComponent
  ],
  templateUrl: './designer-detail.component.html',
  styleUrl: './designer-detail.component.scss'
})
export class DesignerDetailComponent implements OnInit {
  designer?: DesignerDetail;
  isLoading = true;
  error = '';
  busy = false;

  private designerId = '';

  constructor(
    private route: ActivatedRoute,
    private adminApi: AdminApiService,
    private verification: DesignerVerificationService,
    private userStatus: UserStatusService,
    private title: Title,
    private destroyRef: DestroyRef
  ) {}

  get publishedCount(): number {
    return this.designer?.designs.filter((design) => design.isPublished && design.isActive).length ?? 0;
  }

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.designerId = params.get('id') ?? '';
      this.designer = undefined;
      this.load();
    });
  }

  load(): void {
    this.isLoading = !this.designer;
    this.error = '';
    this.adminApi.getDesigner(this.designerId).subscribe({
      next: (designer) => {
        this.designer = designer;
        this.title.setTitle(`${designer.businessName} | Steeze Admin`);
        this.isLoading = false;
      },
      error: (error) => {
        this.error = readApiError(error, 'Could not load this designer.');
        this.isLoading = false;
      }
    });
  }

  designStatus(design: AdminDesign): string {
    return !design.isActive ? 'DESIGN_INACTIVE' : design.isPublished ? 'PUBLISHED' : 'DRAFT';
  }

  decide(verify: boolean): void {
    const designer = this.designer;
    if (!designer || this.busy) {
      return;
    }
    this.busy = true;
    this.verification.decide(designer, verify).subscribe({
      next: () => this.load(),
      complete: () => (this.busy = false)
    });
  }

  toggleActive(): void {
    const designer = this.designer;
    if (!designer || this.busy) {
      return;
    }
    this.busy = true;
    this.userStatus.toggle(designer.user).subscribe({
      next: (updated) => (this.designer = { ...designer, user: { ...designer.user, isActive: updated.isActive } }),
      complete: () => (this.busy = false)
    });
  }
}

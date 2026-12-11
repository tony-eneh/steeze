import { Injectable } from '@angular/core';
import { EMPTY, Observable, catchError, switchMap, tap } from 'rxjs';
import { AdminApiService } from '../../core/services/admin-api.service';
import { DesignerProfile } from '../../core/models/api.types';
import { ConfirmDialogService } from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { NotifyService } from '../../shared/services/notify.service';

/** Verify or decline a designer with notes, from the list or the detail page. */
@Injectable({ providedIn: 'root' })
export class DesignerVerificationService {
  constructor(
    private adminApi: AdminApiService,
    private confirm: ConfirmDialogService,
    private notify: NotifyService
  ) {}

  /** Emits the updated profile once saved; completes without a value when cancelled or failed. */
  decide(
    designer: Pick<DesignerProfile, 'id' | 'businessName' | 'isVerified' | 'verificationNotes'>,
    verify: boolean
  ): Observable<DesignerProfile> {
    const data = verify
      ? {
          title: `Verify ${designer.businessName}?`,
          message:
            'Their published designs become visible to customers and they can take orders. They are notified.',
          confirmText: 'Verify designer',
          confirmColor: 'primary' as const,
          noteLabel: 'Note for the designer (optional)'
        }
      : {
          title: designer.isVerified ? `Revoke verification for ${designer.businessName}?` : `Decline ${designer.businessName}?`,
          message: designer.isVerified
            ? 'Their designs stop showing to customers until they are verified again. They are notified with your reason.'
            : 'They stay unverified and are notified with your reason, which also shows on their shop profile so they know what to fix.',
          confirmText: designer.isVerified ? 'Revoke verification' : 'Decline',
          confirmColor: 'warn' as const,
          noteLabel: 'Reason, shown to the designer',
          noteRequired: true,
          noteInitial: designer.isVerified ? '' : designer.verificationNotes ?? ''
        };

    return this.confirm.ask(data).pipe(
      switchMap((result) => {
        if (!result) {
          return EMPTY;
        }
        return this.adminApi.updateDesignerVerification(designer.id, verify, result.note).pipe(
          tap(() =>
            this.notify.success(
              verify ? `${designer.businessName} is verified.` : `${designer.businessName} is not verified. Reason saved.`
            )
          ),
          catchError((error) => {
            this.notify.error(error, 'Could not update the designer.');
            return EMPTY;
          })
        );
      })
    );
  }
}

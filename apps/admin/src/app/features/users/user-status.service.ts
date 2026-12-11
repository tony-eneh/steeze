import { Injectable } from '@angular/core';
import { EMPTY, Observable, catchError, switchMap, tap } from 'rxjs';
import { AdminApiService } from '../../core/services/admin-api.service';
import { UserSummary } from '../../core/models/api.types';
import { ConfirmDialogService } from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { NotifyService } from '../../shared/services/notify.service';

/** Activate or deactivate an account after a confirmation, with error feedback. */
@Injectable({ providedIn: 'root' })
export class UserStatusService {
  constructor(
    private adminApi: AdminApiService,
    private confirm: ConfirmDialogService,
    private notify: NotifyService
  ) {}

  /** Emits the updated user once saved; completes without a value when cancelled or failed. */
  toggle(user: Pick<UserSummary, 'id' | 'firstName' | 'lastName' | 'isActive'>): Observable<UserSummary> {
    const name = `${user.firstName} ${user.lastName}`.trim();
    const activate = !user.isActive;

    return this.confirm
      .ask({
        title: activate ? `Reactivate ${name}?` : `Deactivate ${name}?`,
        message: activate
          ? 'They can sign in again.'
          : 'They are signed out on every device and cannot sign in until reactivated. Their orders stay as they are.',
        confirmText: activate ? 'Reactivate' : 'Deactivate',
        confirmColor: activate ? 'primary' : 'warn'
      })
      .pipe(
        switchMap((result) => {
          if (!result) {
            return EMPTY;
          }
          return this.adminApi.updateUserStatus(user.id, activate).pipe(
            tap((updated) => this.notify.success(`${name} is ${updated.isActive ? 'active' : 'deactivated'}.`)),
            catchError((error) => {
              this.notify.error(error, `Could not update ${name}.`);
              return EMPTY;
            })
          );
        })
      );
  }
}

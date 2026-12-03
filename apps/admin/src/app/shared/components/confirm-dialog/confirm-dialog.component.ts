import { Component, Inject, Injectable } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { Observable } from 'rxjs';

export interface ConfirmDialogData {
  title: string;
  message?: string;
  confirmText?: string;
  /** `warn` for destructive or money-moving actions. */
  confirmColor?: 'primary' | 'accent' | 'warn';
  /** Show a notes box with this label. */
  noteLabel?: string;
  noteHint?: string;
  noteRequired?: boolean;
  noteInitial?: string;
  /** Show a checkbox with this label (e.g. "Waive the courier fee"). */
  checkboxLabel?: string;
  checkboxHint?: string;
}

export interface ConfirmDialogResult {
  note: string;
  checked: boolean;
}

@Component({
  selector: 'app-confirm-dialog',
  standalone: true,
  imports: [ReactiveFormsModule, MatDialogModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatCheckboxModule],
  template: `
    <h2 mat-dialog-title>{{ data.title }}</h2>
    <mat-dialog-content class="confirm-dialog">
      @if (data.message) {
        <p class="confirm-message">{{ data.message }}</p>
      }
      @if (data.noteLabel) {
        <mat-form-field appearance="outline" class="full-width">
          <mat-label>{{ data.noteLabel }}</mat-label>
          <textarea matInput rows="3" [formControl]="note" maxlength="500" cdkFocusInitial></textarea>
          @if (data.noteHint) {
            <mat-hint>{{ data.noteHint }}</mat-hint>
          }
          <mat-hint align="end">{{ note.value?.length ?? 0 }}/500</mat-hint>
          @if (note.hasError('required')) {
            <mat-error>Add a note before continuing.</mat-error>
          }
        </mat-form-field>
      }
      @if (data.checkboxLabel) {
        <mat-checkbox [formControl]="checked">{{ data.checkboxLabel }}</mat-checkbox>
        @if (data.checkboxHint) {
          <p class="muted small checkbox-hint">{{ data.checkboxHint }}</p>
        }
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" mat-dialog-close>Cancel</button>
      <button mat-flat-button type="button" [color]="data.confirmColor ?? 'primary'" (click)="confirm()">
        {{ data.confirmText ?? 'Confirm' }}
      </button>
    </mat-dialog-actions>
  `,
  styles: [
    `
      .confirm-dialog { min-width: min(420px, 80vw); }
      .confirm-message { margin-top: 0; white-space: pre-line; }
      .checkbox-hint { margin: 0 0 0 2.5rem; }
    `
  ]
})
export class ConfirmDialogComponent {
  readonly note = new FormControl(this.data.noteInitial ?? '', this.data.noteRequired ? [Validators.required] : []);
  readonly checked = new FormControl(false, { nonNullable: true });

  constructor(
    @Inject(MAT_DIALOG_DATA) readonly data: ConfirmDialogData,
    private dialogRef: MatDialogRef<ConfirmDialogComponent, ConfirmDialogResult>
  ) {}

  confirm(): void {
    const note = (this.note.value ?? '').trim();
    if (this.data.noteRequired && !note) {
      this.note.setValue('');
      this.note.markAsTouched();
      return;
    }
    this.dialogRef.close({ note, checked: this.checked.value });
  }
}

/** Opens the confirm dialog; emits the result, or `undefined` when cancelled. */
@Injectable({ providedIn: 'root' })
export class ConfirmDialogService {
  constructor(private dialog: MatDialog) {}

  ask(data: ConfirmDialogData): Observable<ConfirmDialogResult | undefined> {
    return this.dialog
      .open<ConfirmDialogComponent, ConfirmDialogData, ConfirmDialogResult>(ConfirmDialogComponent, {
        data,
        autoFocus: data.noteLabel ? 'first-tabbable' : 'dialog',
        maxWidth: '92vw'
      })
      .afterClosed();
  }
}

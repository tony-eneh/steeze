import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { ClipboardModule } from '@angular/cdk/clipboard';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatSnackBar } from '@angular/material/snack-bar';

/** A short form of an id with a button that copies the full value. */
@Component({
  selector: 'app-copy-id',
  standalone: true,
  imports: [ClipboardModule, MatIconModule, MatButtonModule, MatTooltipModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="copy-id">
      <code [title]="value">{{ full ? value : short }}</code>
      <button
        mat-icon-button
        type="button"
        class="copy-id-button"
        [cdkCopyToClipboard]="value"
        (cdkCopyToClipboardCopied)="copied($event)"
        (click)="$event.stopPropagation()"
        (keydown.enter)="$event.stopPropagation()"
        [matTooltip]="'Copy ' + label"
        [attr.aria-label]="'Copy ' + label"
      >
        <mat-icon>content_copy</mat-icon>
      </button>
    </span>
  `
})
export class CopyIdComponent {
  @Input({ required: true }) value = '';
  @Input() label = 'ID';
  /** Show the whole value instead of the first eight characters. */
  @Input() full = false;

  constructor(private snackBar: MatSnackBar) {}

  get short(): string {
    return this.value.length > 10 ? `${this.value.slice(0, 8)}…` : this.value;
  }

  copied(success: boolean): void {
    this.snackBar.open(success ? `${this.label} copied` : 'Could not copy', undefined, { duration: 1800 });
  }
}

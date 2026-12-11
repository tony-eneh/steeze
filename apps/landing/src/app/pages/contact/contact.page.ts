import { Component, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { API_URL, apiErrorMessage } from '../../core/api';
import { SeoService } from '../../core/seo.service';
import { SUPPORT_EMAIL } from '../../core/site';
import { IconComponent } from '../../components/icon.component';
import { PageHeaderComponent } from '../../components/page-header.component';

/** Must match CONTACT_TOPICS in apps/api/src/modules/contact/dto/contact-message.dto.ts. */
export const CONTACT_TOPICS = [
  'General',
  'Order help',
  'Designers',
  'Disputes',
  'Privacy',
  'Press',
  'Partnerships'
] as const;

type Topic = (typeof CONTACT_TOPICS)[number];
type Field = 'name' | 'email' | 'topic' | 'message';

@Component({
  standalone: true,
  selector: 'app-contact-page',
  imports: [ReactiveFormsModule, RouterLink, IconComponent, PageHeaderComponent],
  templateUrl: './contact.page.html'
})
export class ContactPage {
  private readonly http = inject(HttpClient);

  readonly supportEmail = SUPPORT_EMAIL;
  readonly topics = CONTACT_TOPICS;
  readonly maxMessage = 4000;

  readonly sending = signal(false);
  readonly sent = signal<{ name: string; email: string } | null>(null);
  readonly error = signal('');

  readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(100)] }),
    email: new FormControl('', {
      nonNullable: true,
      // Stricter than Validators.email: the API also wants a dot in the domain.
      validators: [Validators.required, Validators.pattern(/^[^\s@]+@[^\s@]+\.[^\s@]+$/), Validators.maxLength(200)]
    }),
    topic: new FormControl<Topic>('General', { nonNullable: true, validators: [Validators.required] }),
    message: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(this.maxMessage)]
    }),
    // Honeypot: hidden from people, filled in by bots. The API drops those messages.
    website: new FormControl('', { nonNullable: true })
  });

  readonly guides = [
    {
      icon: 'package',
      title: 'Help with an order',
      text: 'Include your order number so we can look up its full history.'
    },
    {
      icon: 'scissors',
      title: 'Designer applications',
      text: 'Questions about verification, payouts or listing your catalogue.'
    },
    {
      icon: 'rotate-ccw',
      title: 'Disputes and returns',
      text: 'Raise the return in the app first so the courier can be dispatched, then write to us if you need a person.'
    },
    {
      icon: 'lock',
      title: 'Privacy and data',
      text: 'Requests about your personal data, including access and deletion.'
    },
    {
      icon: 'sparkles',
      title: 'Press and partnerships',
      text: 'Interviews and brand assets, or work with couriers, payment providers and fabric suppliers.'
    }
  ];

  constructor(seo: SeoService) {
    seo.apply({
      title: 'Contact Steeze',
      description:
        'Reach the Steeze team about an order, a designer application, a dispute, your data, press or partnerships.',
      path: 'contact'
    });

    // Other pages can preselect a topic, e.g. /contact?topic=Designers.
    if (isPlatformBrowser(inject(PLATFORM_ID))) {
      const topic = inject(ActivatedRoute).snapshot.queryParamMap.get('topic');
      if (topic && (CONTACT_TOPICS as readonly string[]).includes(topic)) {
        this.form.controls.topic.setValue(topic as Topic);
      }
    }
  }

  invalid(field: Field): boolean {
    const control = this.form.controls[field];
    return control.invalid && control.touched;
  }

  submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.sending()) {
      return;
    }

    const { name, email, topic, message, website } = this.form.getRawValue();
    this.sending.set(true);
    this.error.set('');

    this.http
      .post(`${API_URL}/contact`, {
        name: name.trim(),
        email: email.trim(),
        topic,
        message: message.trim(),
        website
      })
      .subscribe({
        next: () => {
          this.sending.set(false);
          this.sent.set({ name: name.trim(), email: email.trim() });
          this.form.reset();
        },
        error: (err: unknown) => {
          this.sending.set(false);
          this.error.set(
            apiErrorMessage(err, `We could not send your message. Try again, or email ${SUPPORT_EMAIL}.`)
          );
        }
      });
  }

  writeAnother(): void {
    this.sent.set(null);
  }
}

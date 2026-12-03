import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import { waitUntil } from '@vercel/functions';
import type { Transporter } from 'nodemailer';

export interface MailMessage {
  to: string;
  subject: string;
  html: string;
  text?: string;
  /** Overrides EMAIL_REPLY_TO, e.g. so support can answer a contact form */
  replyTo?: string;
}

const SMTP_TIMEOUT_MS = 10_000;

// mail.joypinness.com is the domain verified with Resend; the bare
// joypinness.com belongs to the Lark mailboxes and is not.
const DEFAULT_FROM = 'Steeze <no-reply@mail.joypinness.com>';
// Nobody reads no-reply, so replies go to the shared Lark support inbox.
const DEFAULT_REPLY_TO = 'support@joypinness.com';

/** Resend's SMTP relay: the user is literally "resend", the password the API key. */
const RESEND_SMTP = { host: 'smtp.resend.com', port: 465, user: 'resend' };

/**
 * SMTP delivery: an explicit SMTP_HOST, or Resend's relay when only
 * RESEND_API_KEY is set. When neither is configured (local dev, CI) messages
 * are logged instead of sent so nothing in the calling code has to branch.
 */
@Injectable()
export class MailService implements OnModuleInit {
  private readonly logger = new Logger(MailService.name);
  private transporter: Transporter | null = null;

  constructor(private readonly config: ConfigService) {}

  onModuleInit() {
    const resendKey = this.config.get<string>('RESEND_API_KEY');
    const explicitHost = this.config.get<string>('SMTP_HOST');
    const useResend = !explicitHost && Boolean(resendKey);

    const host = useResend ? RESEND_SMTP.host : explicitHost;
    const user = useResend
      ? RESEND_SMTP.user
      : this.config.get<string>('SMTP_USER');
    const pass = useResend ? resendKey : this.config.get<string>('SMTP_PASS');

    if (!host || !user || !pass) {
      this.logger.warn(
        'Email is not configured (set RESEND_API_KEY); outbound email will be logged instead of sent',
      );
      return;
    }

    const port = useResend
      ? RESEND_SMTP.port
      : (this.config.get<number>('SMTP_PORT') ?? 587);

    this.transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
      // Without these, an unreachable SMTP host holds the socket open for
      // minutes. Nothing about sending mail should ever take that long.
      connectionTimeout: SMTP_TIMEOUT_MS,
      greetingTimeout: SMTP_TIMEOUT_MS,
      socketTimeout: SMTP_TIMEOUT_MS,
    });
  }

  get isConfigured(): boolean {
    return this.transporter !== null;
  }

  /**
   * Sends without making the caller wait. Use this on request paths: a user
   * registering should not block on an SMTP handshake, and a delivery failure
   * is not a reason to fail their request.
   *
   * On Vercel the function can be frozen as soon as the response is sent,
   * cutting off a send still in flight. waitUntil keeps it alive until the
   * send settles; elsewhere it does nothing and the promise runs as usual.
   */
  queue(message: MailMessage): void {
    const sending = this.send(message);
    try {
      waitUntil(sending);
    } catch {
      // Not running on Vercel
    }
  }

  async send(message: MailMessage): Promise<boolean> {
    const from = this.config.get<string>('EMAIL_FROM') || DEFAULT_FROM;
    const replyTo =
      message.replyTo ||
      this.config.get<string>('EMAIL_REPLY_TO') ||
      DEFAULT_REPLY_TO;

    if (!this.transporter) {
      // Outside production, surface any action link so local and CI flows that
      // depend on an emailed token can still be completed.
      const link =
        this.config.get<string>('NODE_ENV') === 'production'
          ? ''
          : (message.html.match(/https?:\/\/[^"'\s<]+/) ?? [''])[0];

      this.logger.log(
        `[email skipped] to=${message.to} subject="${message.subject}"` +
          (link ? ` link=${link}` : ''),
      );
      return false;
    }

    try {
      await this.transporter.sendMail({
        from,
        replyTo,
        to: message.to,
        subject: message.subject,
        html: message.html,
        text: message.text ?? stripHtml(message.html),
      });
      return true;
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      // Email delivery must never take down the request that triggered it.
      this.logger.error(`Failed to send email to ${message.to}: ${reason}`);
      return false;
    }
  }
}

function stripHtml(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { MailService } from '../mail/mail.service';
import { contactMessageEmail } from '../mail/mail.templates';
import { ContactMessageDto } from './dto/contact-message.dto';

/** The website's contact form. Messages go to the support inbox. */
@ApiTags('contact')
@Controller('contact')
export class ContactController {
  constructor(
    private readonly mail: MailService,
    private readonly config: ConfigService,
  ) {}

  @Post()
  @HttpCode(202)
  @Throttle({
    short: { ttl: 1000, limit: 1 },
    medium: { ttl: 60_000, limit: 5 },
  })
  @ApiOperation({ summary: 'Send a message to Steeze support (public)' })
  @ApiResponse({ status: 202, description: 'Message accepted' })
  send(@Body() dto: ContactMessageDto) {
    // Bots fill the hidden field; pretend it worked and send nothing.
    if (!dto.website) {
      const { subject, html } = contactMessageEmail({
        platformName: this.config.get<string>('PLATFORM_NAME') ?? 'Steeze',
        name: dto.name.trim(),
        email: dto.email.trim(),
        topic: dto.topic,
        message: dto.message.trim(),
      });
      this.mail.queue({
        to:
          this.config.get<string>('SUPPORT_EMAIL') ||
          this.config.get<string>('EMAIL_REPLY_TO') ||
          'support@joypinness.com',
        replyTo: dto.email.trim(),
        subject,
        html,
      });
    }

    return {
      success: true,
      data: null,
      message:
        'Thanks. We will reply by email, usually within one working day.',
    };
  }
}

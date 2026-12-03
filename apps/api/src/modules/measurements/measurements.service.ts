import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import { measurementLinkCodeEmail } from '../mail/mail.templates';
import { OpenTailorService } from './open-tailor.service';
import {
  ConfirmOpenTailorLinkDto,
  LinkOpenTailorDto,
  CreateMeasurementDto,
  UpdateMeasurementDto,
} from './dto/measurement.dto';

const LINK_CODE_TTL_MINUTES = 15;
const LINK_CODE_MAX_ATTEMPTS = 5;

/**
 * Measurements live in Open Tailor, keyed by email. Linking an email gives
 * read and write access to whatever is stored under it, so an address other
 * than the account's own verified email has to be proven with a code sent to
 * it first.
 */
@Injectable()
export class MeasurementsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly openTailorService: OpenTailorService,
    private readonly mail: MailService,
    private readonly config: ConfigService,
  ) {}

  /**
   * Links straight away when the email is the account's own verified one.
   * Otherwise emails a 6-digit code to it; confirm with confirmLink().
   */
  async linkOpenTailorEmail(userId: string, linkDto: LinkOpenTailorDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const email = linkDto.openTailorEmail.trim().toLowerCase();

    if (user.isEmailVerified && user.email.toLowerCase() === email) {
      return { linked: true, ...(await this.link(userId, email)) };
    }

    const code = crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');

    await this.prisma.$transaction([
      // Only the newest code works
      this.prisma.measurementLinkCode.updateMany({
        where: { userId, usedAt: null },
        data: { usedAt: new Date() },
      }),
      this.prisma.measurementLinkCode.create({
        data: {
          userId,
          email,
          codeHash: hashCode(userId, code),
          expiresAt: new Date(Date.now() + LINK_CODE_TTL_MINUTES * 60 * 1000),
        },
      }),
    ]);

    const { subject, html } = measurementLinkCodeEmail({
      platformName: this.config.get<string>('PLATFORM_NAME') ?? 'Steeze',
      firstName: user.firstName,
      code,
      expiresInMinutes: LINK_CODE_TTL_MINUTES,
    });
    this.mail.queue({ to: email, subject, html });

    return {
      linked: false,
      codeSent: true,
      email,
      expiresInMinutes: LINK_CODE_TTL_MINUTES,
    };
  }

  async confirmLink(userId: string, dto: ConfirmOpenTailorLinkDto) {
    const email = dto.openTailorEmail.trim().toLowerCase();
    const record = await this.prisma.measurementLinkCode.findFirst({
      where: { userId, email, usedAt: null },
      orderBy: { createdAt: 'desc' },
    });

    if (
      !record ||
      record.expiresAt < new Date() ||
      record.attempts >= LINK_CODE_MAX_ATTEMPTS
    ) {
      throw new BadRequestException(
        'That code has expired. Ask for a new one.',
      );
    }

    const expected = Buffer.from(record.codeHash, 'hex');
    const given = Buffer.from(hashCode(userId, dto.code), 'hex');
    if (!crypto.timingSafeEqual(expected, given)) {
      await this.prisma.measurementLinkCode.update({
        where: { id: record.id },
        data: { attempts: { increment: 1 } },
      });
      throw new BadRequestException('That code is not right');
    }

    await this.prisma.measurementLinkCode.update({
      where: { id: record.id },
      data: { usedAt: new Date() },
    });

    return { linked: true, ...(await this.link(userId, email)) };
  }

  private async link(userId: string, email: string) {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { openTailorEmail: email },
      select: {
        id: true,
        email: true,
        openTailorEmail: true,
      },
    });

    // Measurements may not exist yet; the customer can create them next.
    let measurements = null;
    try {
      measurements = await this.openTailorService.getMeasurementsByEmail(email);
    } catch {
      measurements = null;
    }

    return { user, measurements };
  }

  async getMyMeasurements(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (!user.openTailorEmail) {
      throw new BadRequestException(
        'Open Tailor email not linked. Please link your email first.',
      );
    }

    const measurements = await this.openTailorService.getMeasurementsByEmail(
      user.openTailorEmail,
    );

    if (!measurements) {
      throw new NotFoundException(
        'No measurements found for your linked email',
      );
    }

    return measurements;
  }

  async createMeasurement(userId: string, createDto: CreateMeasurementDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    // Only an email this account has proven it owns: its linked Open Tailor
    // email, or its own address.
    const own = [user.openTailorEmail, user.email]
      .filter((email): email is string => !!email)
      .map((email) => email.toLowerCase());
    const email = (createDto.email ?? own[0]).toLowerCase();
    if (!own.includes(email)) {
      throw new BadRequestException(
        'Link that email first, then create measurements for it',
      );
    }

    const measurement = await this.openTailorService.createMeasurement({
      ...createDto,
      email,
    });

    if (!user.openTailorEmail) {
      await this.prisma.user.update({
        where: { id: userId },
        data: { openTailorEmail: email },
      });
    }

    return measurement;
  }

  async updateMeasurement(userId: string, updateDto: UpdateMeasurementDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user || !user.openTailorEmail) {
      throw new BadRequestException('Open Tailor email not linked');
    }

    // Get current measurements
    const measurements = await this.openTailorService.getMeasurementsByEmail(
      user.openTailorEmail,
    );

    if (!measurements || !measurements.id) {
      throw new NotFoundException('Measurements not found');
    }

    // Update in Open Tailor
    const updated = await this.openTailorService.updateMeasurement(
      measurements.id,
      updateDto,
    );

    return updated;
  }
}

function hashCode(userId: string, code: string): string {
  return crypto.createHash('sha256').update(`${userId}:${code}`).digest('hex');
}

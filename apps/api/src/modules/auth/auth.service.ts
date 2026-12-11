import {
  Injectable,
  Logger,
  ConflictException,
  UnauthorizedException,
  BadRequestException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import {
  emailVerificationEmail,
  passwordResetEmail,
} from '../mail/mail.templates';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { GoogleAuthDto } from './dto/google-auth.dto';
import { GoogleIdTokenVerifier } from './google-id-token.verifier';
import { ChangePasswordDto } from './dto/change-password.dto';
import { platformUrl } from '../../common/platform-url';
import { Prisma, UserRole } from '@prisma/client';

const PASSWORD_RESET_TTL_MINUTES = 30;
const EMAIL_VERIFICATION_TTL_HOURS = 24;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private configService: ConfigService,
    private mailService: MailService,
    private googleVerifier: GoogleIdTokenVerifier,
  ) {}

  async register(registerDto: RegisterDto) {
    const { password, role, ...userData } = registerDto;
    const email = this.normalizeEmail(registerDto.email);

    if (
      role === 'DESIGNER' &&
      (!registerDto.businessName ||
        !registerDto.shopAddress ||
        !registerDto.shopCity ||
        !registerDto.shopState)
    ) {
      throw new BadRequestException(
        'Designer registration requires businessName, shopAddress, shopCity, and shopState',
      );
    }

    // Emails are compared case-insensitively: rows created before addresses
    // were normalised may still hold mixed case.
    const existingUser = await this.findByEmail(email);

    if (existingUser) {
      throw new ConflictException('User with this email already exists');
    }

    const passwordHash = await bcrypt.hash(password, 12);

    let user: {
      id: string;
      email: string;
      firstName: string;
      lastName: string;
      role: UserRole;
      createdAt: Date;
      tokenVersion: number;
    };
    try {
      user = await this.prisma.user.create({
        data: {
          email,
          passwordHash,
          role,
          firstName: userData.firstName,
          lastName: userData.lastName,
          phone: userData.phone,
          ...(role === 'DESIGNER' && {
            designerProfile: {
              create: {
                businessName: registerDto.businessName!,
                slug: await this.uniqueSlug(registerDto.businessName!),
                bio: registerDto.bio,
                shopAddress: registerDto.shopAddress!,
                shopCity: registerDto.shopCity!,
                shopState: registerDto.shopState!,
              },
            },
          }),
        },
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          role: true,
          createdAt: true,
          tokenVersion: true,
        },
      });
    } catch (error) {
      // Two sign-ups for the same email racing each other
      if (this.isUniqueViolation(error)) {
        throw new ConflictException('User with this email already exists');
      }
      throw error;
    }

    // A failed verification email must not fail the registration itself; the
    // user can request a new link from their profile.
    try {
      await this.sendEmailVerification(user.id);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.warn(
        `Could not send verification email to ${user.email}: ${reason}`,
      );
    }

    const tokens = await this.generateTokens(user);

    return {
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        createdAt: user.createdAt,
      },
      ...tokens,
    };
  }

  async login(loginDto: LoginDto) {
    const { password } = loginDto;

    const user = await this.findByEmail(loginDto.email);

    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    // Accounts created through Google have no password until one is set with
    // the reset flow. Registration already reveals which emails exist, so
    // saying so here leaks nothing new.
    if (!user.passwordHash) {
      throw new UnauthorizedException(
        'This account uses Google sign-in. Continue with Google, or use "Forgot password" to set a password.',
      );
    }

    // Verify password
    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);

    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    // Check if user is active
    if (!user.isActive) {
      throw new UnauthorizedException('Account is inactive');
    }

    const tokens = await this.generateTokens(user);

    return {
      user: this.publicUser(user),
      ...tokens,
    };
  }

  /**
   * One endpoint for Google sign up and login: the account linked to the
   * Google identity, else the account holding its (Google verified) email,
   * else a new account.
   */
  async googleAuth(dto: GoogleAuthDto) {
    const identity = await this.googleVerifier.verify(dto.idToken);

    if (!identity) {
      throw new UnauthorizedException('Invalid Google token');
    }

    // Linking by email is only safe when Google vouches for the address.
    if (!identity.emailVerified) {
      throw new UnauthorizedException(
        'Your Google email address is not verified',
      );
    }

    const existing =
      (await this.prisma.user.findUnique({
        where: { googleId: identity.googleId },
      })) ?? (await this.findByEmail(identity.email));

    if (existing) {
      if (!existing.isActive) {
        throw new UnauthorizedException('Account is inactive');
      }

      // Another Google account already owns this Steeze account.
      if (existing.googleId && existing.googleId !== identity.googleId) {
        throw new UnauthorizedException(
          'This email is linked to a different Google account',
        );
      }

      // An unverified password account may have been registered by someone
      // other than the owner of the email. Google proves who owns it, so the
      // password set by whoever registered first stops working, along with
      // any sessions it opened.
      const takeOver = !existing.isEmailVerified;

      const user =
        existing.googleId && existing.isEmailVerified
          ? existing
          : await this.prisma.user.update({
              where: { id: existing.id },
              data: {
                googleId: identity.googleId,
                isEmailVerified: true,
                avatarUrl: existing.avatarUrl ?? identity.avatarUrl,
                ...(takeOver && {
                  passwordHash: null,
                  tokenVersion: { increment: 1 },
                }),
              },
            });

      const tokens = await this.generateTokens(user);
      return { user: this.publicUser(user), isNewUser: false, ...tokens };
    }

    const role = dto.role ?? 'CUSTOMER';

    if (
      role === 'DESIGNER' &&
      (!dto.businessName || !dto.shopAddress || !dto.shopCity || !dto.shopState)
    ) {
      throw new BadRequestException(
        'Designer registration requires businessName, shopAddress, shopCity, and shopState',
      );
    }

    const { firstName, lastName } = this.splitGoogleName(identity);

    let user;
    try {
      user = await this.prisma.user.create({
        data: {
          email: this.normalizeEmail(identity.email),
          googleId: identity.googleId,
          passwordHash: null,
          role,
          firstName,
          lastName,
          phone: dto.phone,
          avatarUrl: identity.avatarUrl,
          isEmailVerified: true,
          ...(role === 'DESIGNER' && {
            designerProfile: {
              create: {
                businessName: dto.businessName!,
                slug: await this.uniqueSlug(dto.businessName!),
                bio: dto.bio,
                shopAddress: dto.shopAddress!,
                shopCity: dto.shopCity!,
                shopState: dto.shopState!,
              },
            },
          }),
        },
      });
    } catch (error) {
      // A first sign-in from two devices at once: the other request created
      // the account, so log in to it.
      if (this.isUniqueViolation(error)) {
        const created = await this.prisma.user.findUnique({
          where: { googleId: identity.googleId },
        });
        if (created?.isActive) {
          const tokens = await this.generateTokens(created);
          return {
            user: this.publicUser(created),
            isNewUser: false,
            ...tokens,
          };
        }
        throw new ConflictException('User with this email already exists');
      }
      throw error;
    }

    const tokens = await this.generateTokens(user);
    return { user: this.publicUser(user), isNewUser: true, ...tokens };
  }

  async refreshToken(refreshToken: string) {
    try {
      const payload = this.jwtService.verify(refreshToken, {
        secret: this.configService.get('JWT_REFRESH_SECRET'),
      });

      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub },
      });

      // Tokens issued before versioning carry no version; they count as 0.
      const version = typeof payload.ver === 'number' ? payload.ver : 0;

      if (!user || !user.isActive || version !== user.tokenVersion) {
        throw new UnauthorizedException('Invalid refresh token');
      }

      return this.generateTokens(user);
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }
  }

  async forgotPassword(email: string) {
    // The response is identical whether or not the account exists, so the
    // endpoint cannot be used to enumerate registered emails.
    const genericResponse = {
      message: 'If the email exists, a reset link has been sent',
    };

    const user = await this.findByEmail(email);

    if (!user || !user.isActive) {
      return genericResponse;
    }

    const { token, tokenHash } = this.createToken();

    // Only the newest link should work, so retire any outstanding ones.
    await this.prisma.passwordResetToken.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: new Date() },
    });

    await this.prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt: new Date(
          Date.now() + PASSWORD_RESET_TTL_MINUTES * 60 * 1000,
        ),
      },
    });

    const { subject, html } = passwordResetEmail({
      platformName: this.platformName,
      firstName: user.firstName,
      resetUrl: `${this.webUrl}/reset-password?token=${token}`,
      expiresInMinutes: PASSWORD_RESET_TTL_MINUTES,
    });

    this.mailService.queue({ to: user.email, subject, html });

    return genericResponse;
  }

  async resetPassword(token: string, newPassword: string) {
    const record = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash: this.hashToken(token) },
    });

    if (!record || record.usedAt || record.expiresAt < new Date()) {
      throw new BadRequestException('Reset link is invalid or has expired');
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);

    await this.prisma.$transaction([
      // A reset is what someone does when they think the account is
      // compromised, so sign every device out.
      this.prisma.user.update({
        where: { id: record.userId },
        data: { passwordHash, tokenVersion: { increment: 1 } },
      }),
      this.prisma.passwordResetToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      }),
    ]);

    return { message: 'Password has been reset. You can now log in.' };
  }

  /**
   * Change the password, or set one on an account created through Google.
   * Every other session is signed out; the caller gets fresh tokens.
   */
  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('User not found or inactive');
    }

    if (user.passwordHash) {
      const matches =
        !!dto.currentPassword &&
        (await bcrypt.compare(dto.currentPassword, user.passwordHash));
      if (!matches) {
        throw new BadRequestException('Current password is incorrect');
      }
    }

    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash: await bcrypt.hash(dto.newPassword, 12),
        tokenVersion: { increment: 1 },
      },
    });

    const tokens = await this.generateTokens(updated);
    return { message: 'Password updated', ...tokens };
  }

  /** Revoke every refresh token the user holds, on every device. */
  async logoutEverywhere(userId: string) {
    await this.prisma.user.update({
      where: { id: userId },
      data: { tokenVersion: { increment: 1 } },
    });

    return { message: 'Signed out on every device' };
  }

  /** The signed-in user, plus whether they can log in with a password. */
  async me(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        phone: true,
        avatarUrl: true,
        role: true,
        isActive: true,
        isEmailVerified: true,
        passwordHash: true,
        googleId: true,
      },
    });

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    const { passwordHash, googleId, ...rest } = user;
    return {
      ...rest,
      hasPassword: !!passwordHash,
      hasGoogle: !!googleId,
    };
  }

  async sendEmailVerification(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });

    if (!user) {
      throw new BadRequestException('User not found');
    }

    if (user.isEmailVerified) {
      return { message: 'Email is already verified' };
    }

    const { token, tokenHash } = this.createToken();

    await this.prisma.emailVerificationToken.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: new Date() },
    });

    await this.prisma.emailVerificationToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt: new Date(
          Date.now() + EMAIL_VERIFICATION_TTL_HOURS * 60 * 60 * 1000,
        ),
      },
    });

    const { subject, html } = emailVerificationEmail({
      platformName: this.platformName,
      firstName: user.firstName,
      verifyUrl: `${this.webUrl}/verify-email?token=${token}`,
      expiresInHours: EMAIL_VERIFICATION_TTL_HOURS,
    });

    this.mailService.queue({ to: user.email, subject, html });

    return { message: 'Verification email sent' };
  }

  async verifyEmail(token: string) {
    const record = await this.prisma.emailVerificationToken.findUnique({
      where: { tokenHash: this.hashToken(token) },
    });

    if (!record || record.usedAt || record.expiresAt < new Date()) {
      throw new BadRequestException(
        'Verification link is invalid or has expired',
      );
    }

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: record.userId },
        data: { isEmailVerified: true },
      }),
      this.prisma.emailVerificationToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      }),
    ]);

    return { message: 'Email verified successfully' };
  }

  /**
   * Returns the raw token to email out and the hash to persist. Storing only
   * the hash means a database leak does not hand over usable reset links.
   */
  private createToken(): { token: string; tokenHash: string } {
    const token = crypto.randomBytes(32).toString('hex');
    return { token, tokenHash: this.hashToken(token) };
  }

  private hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  private get platformName(): string {
    return this.configService.get<string>('PLATFORM_NAME') ?? 'Steeze';
  }

  private get webUrl(): string {
    return platformUrl(this.configService);
  }

  private async generateTokens(user: {
    id: string;
    email: string;
    role: string;
    tokenVersion?: number;
  }) {
    const payload = { sub: user.id, email: user.email, role: user.role };

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(payload, {
        secret: this.configService.get('JWT_SECRET'),
        expiresIn: this.configService.get('JWT_EXPIRES_IN'),
      }),
      this.jwtService.signAsync(
        { ...payload, ver: user.tokenVersion ?? 0 },
        {
          secret: this.configService.get('JWT_REFRESH_SECRET'),
          expiresIn: this.configService.get('JWT_REFRESH_EXPIRES_IN'),
        },
      ),
    ]);

    return {
      accessToken,
      refreshToken,
    };
  }

  private publicUser(user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    role: string;
  }) {
    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role,
    };
  }

  /** Google may omit given/family names, so fall back to the full name or email. */
  private splitGoogleName(identity: {
    email: string;
    firstName?: string;
    lastName?: string;
    fullName?: string;
  }): { firstName: string; lastName: string } {
    if (identity.firstName) {
      return {
        firstName: identity.firstName,
        lastName: identity.lastName ?? '',
      };
    }

    const [first, ...rest] = (identity.fullName ?? '').trim().split(/\s+/);
    return {
      firstName: first || identity.email.split('@')[0],
      lastName: rest.join(' '),
    };
  }

  private generateSlug(businessName: string): string {
    return businessName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
  }

  /** A slug no other designer has, suffixed when the plain one is taken. */
  private async uniqueSlug(businessName: string): Promise<string> {
    const base = this.generateSlug(businessName) || 'designer';
    let slug = base;

    for (let attempt = 0; attempt < 5; attempt++) {
      const taken = await this.prisma.designerProfile.findUnique({
        where: { slug },
      });
      if (!taken) {
        return slug;
      }
      slug = `${base}-${crypto.randomBytes(3).toString('hex')}`;
    }

    return `${base}-${crypto.randomBytes(6).toString('hex')}`;
  }

  private normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
  }

  private findByEmail(email: string) {
    return this.prisma.user.findFirst({
      where: {
        email: { equals: this.normalizeEmail(email), mode: 'insensitive' },
      },
    });
  }

  private isUniqueViolation(error: unknown): boolean {
    return (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    );
  }
}

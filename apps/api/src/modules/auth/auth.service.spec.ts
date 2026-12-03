import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { BadRequestException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { AuthService } from './auth.service';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import { GoogleIdTokenVerifier } from './google-id-token.verifier';

const hashOf = (token: string) =>
  crypto.createHash('sha256').update(token).digest('hex');

describe('AuthService', () => {
  let service: AuthService;

  const prismaMock = {
    user: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    passwordResetToken: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    emailVerificationToken: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    designerProfile: {
      findUnique: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  const jwtMock = { signAsync: jest.fn(), verify: jest.fn() };

  // The service queues mail rather than awaiting it, so requests never block
  // on an SMTP handshake.
  const mailMock = { send: jest.fn(), queue: jest.fn() };

  const googleMock = { verify: jest.fn() };

  const configMock = {
    get: jest.fn((key: string) =>
      key === 'PLATFORM_URL' ? 'https://steeze.test' : undefined,
    ),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    prismaMock.$transaction.mockResolvedValue([]);
    prismaMock.designerProfile.findUnique.mockResolvedValue(null);
    mailMock.send.mockResolvedValue(true);
    mailMock.queue.mockReturnValue(undefined);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: JwtService, useValue: jwtMock },
        { provide: ConfigService, useValue: configMock },
        { provide: MailService, useValue: mailMock },
        { provide: GoogleIdTokenVerifier, useValue: googleMock },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  describe('forgotPassword', () => {
    it('returns the same response for an unknown email and sends nothing', async () => {
      prismaMock.user.findFirst.mockResolvedValue(null);

      const result = await service.forgotPassword('nobody@example.com');

      expect(result.message).toBe(
        'If the email exists, a reset link has been sent',
      );
      expect(mailMock.queue).not.toHaveBeenCalled();
      expect(prismaMock.passwordResetToken.create).not.toHaveBeenCalled();
    });

    it('returns the same response for a known email', async () => {
      prismaMock.user.findFirst.mockResolvedValue({
        id: 'user-1',
        email: 'someone@example.com',
        firstName: 'Ada',
        isActive: true,
      });

      const result = await service.forgotPassword('someone@example.com');

      expect(result.message).toBe(
        'If the email exists, a reset link has been sent',
      );
      expect(mailMock.queue).toHaveBeenCalledTimes(1);
    });

    it('stores only the hash of the emailed token', async () => {
      prismaMock.user.findFirst.mockResolvedValue({
        id: 'user-1',
        email: 'someone@example.com',
        firstName: 'Ada',
        isActive: true,
      });

      await service.forgotPassword('someone@example.com');

      const emailedLink = mailMock.queue.mock.calls[0][0].html as string;
      const emailedToken = /token=([a-f0-9]+)/.exec(emailedLink)?.[1];
      const stored = prismaMock.passwordResetToken.create.mock.calls[0][0].data;

      expect(emailedToken).toBeDefined();
      expect(stored.tokenHash).toBe(hashOf(emailedToken as string));
      expect(stored.tokenHash).not.toBe(emailedToken);
    });

    it('retires outstanding tokens so only the newest link works', async () => {
      prismaMock.user.findFirst.mockResolvedValue({
        id: 'user-1',
        email: 'someone@example.com',
        firstName: 'Ada',
        isActive: true,
      });

      await service.forgotPassword('someone@example.com');

      expect(prismaMock.passwordResetToken.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: 'user-1', usedAt: null },
        }),
      );
    });

    it('does not send to a deactivated account', async () => {
      prismaMock.user.findFirst.mockResolvedValue({
        id: 'user-1',
        email: 'someone@example.com',
        firstName: 'Ada',
        isActive: false,
      });

      await service.forgotPassword('someone@example.com');

      expect(mailMock.queue).not.toHaveBeenCalled();
    });
  });

  describe('resetPassword', () => {
    it('rejects an unknown token', async () => {
      prismaMock.passwordResetToken.findUnique.mockResolvedValue(null);

      await expect(
        service.resetPassword('nope', 'NewPass123!'),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects a token that was already used', async () => {
      prismaMock.passwordResetToken.findUnique.mockResolvedValue({
        id: 'token-1',
        userId: 'user-1',
        usedAt: new Date(),
        expiresAt: new Date(Date.now() + 60_000),
      });

      await expect(
        service.resetPassword('used', 'NewPass123!'),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects an expired token', async () => {
      prismaMock.passwordResetToken.findUnique.mockResolvedValue({
        id: 'token-1',
        userId: 'user-1',
        usedAt: null,
        expiresAt: new Date(Date.now() - 60_000),
      });

      await expect(
        service.resetPassword('expired', 'NewPass123!'),
      ).rejects.toThrow(BadRequestException);
    });

    it('stores a hash of the new password and burns the token', async () => {
      prismaMock.passwordResetToken.findUnique.mockResolvedValue({
        id: 'token-1',
        userId: 'user-1',
        usedAt: null,
        expiresAt: new Date(Date.now() + 60_000),
      });

      await service.resetPassword('valid', 'NewPass123!');

      // Both writes go through a single transaction so a crash cannot leave
      // the password changed with the token still live.
      expect(prismaMock.$transaction.mock.calls[0][0]).toHaveLength(2);
      expect(prismaMock.user.update).toHaveBeenCalledTimes(1);
      expect(prismaMock.passwordResetToken.update).toHaveBeenCalledTimes(1);

      const storedHash =
        prismaMock.user.update.mock.calls[0][0].data.passwordHash;
      expect(storedHash).not.toBe('NewPass123!');
      await expect(bcrypt.compare('NewPass123!', storedHash)).resolves.toBe(
        true,
      );

      expect(
        prismaMock.passwordResetToken.update.mock.calls[0][0].data.usedAt,
      ).toBeInstanceOf(Date);
    });

    it('looks the token up by its hash, never by the raw value', async () => {
      prismaMock.passwordResetToken.findUnique.mockResolvedValue(null);

      await expect(
        service.resetPassword('raw-token', 'NewPass123!'),
      ).rejects.toThrow();

      expect(prismaMock.passwordResetToken.findUnique).toHaveBeenCalledWith({
        where: { tokenHash: hashOf('raw-token') },
      });
    });
  });

  describe('verifyEmail', () => {
    it('rejects an expired link', async () => {
      prismaMock.emailVerificationToken.findUnique.mockResolvedValue({
        id: 'token-1',
        userId: 'user-1',
        usedAt: null,
        expiresAt: new Date(Date.now() - 1000),
      });

      await expect(service.verifyEmail('expired')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('marks the user verified and burns the token', async () => {
      prismaMock.emailVerificationToken.findUnique.mockResolvedValue({
        id: 'token-1',
        userId: 'user-1',
        usedAt: null,
        expiresAt: new Date(Date.now() + 60_000),
      });

      const result = await service.verifyEmail('valid');

      expect(prismaMock.user.update).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        data: { isEmailVerified: true },
      });
      expect(result.message).toContain('verified');
    });
  });

  describe('sendEmailVerification', () => {
    it('does nothing when the address is already verified', async () => {
      prismaMock.user.findUnique.mockResolvedValue({
        id: 'user-1',
        email: 'someone@example.com',
        firstName: 'Ada',
        isEmailVerified: true,
      });

      const result = await service.sendEmailVerification('user-1');

      expect(result.message).toBe('Email is already verified');
      expect(mailMock.queue).not.toHaveBeenCalled();
    });
  });
  describe('googleAuth', () => {
    const identity = {
      googleId: 'google-sub-1',
      email: 'ada@example.com',
      emailVerified: true,
      firstName: 'Ada',
      lastName: 'Obi',
      fullName: 'Ada Obi',
      avatarUrl: 'https://example.com/ada.png',
    };

    const storedUser = {
      id: 'user-1',
      email: 'ada@example.com',
      firstName: 'Ada',
      lastName: 'Obi',
      role: 'CUSTOMER',
      isActive: true,
      isEmailVerified: false,
      googleId: null,
      avatarUrl: null,
      passwordHash: 'hash',
    };

    it('rejects a token Google does not vouch for', async () => {
      googleMock.verify.mockResolvedValue(null);

      await expect(service.googleAuth({ idToken: 'bad' })).rejects.toThrow(
        'Invalid Google token',
      );
    });

    it('rejects an unverified Google email', async () => {
      googleMock.verify.mockResolvedValue({
        ...identity,
        emailVerified: false,
      });

      await expect(service.googleAuth({ idToken: 't' })).rejects.toThrow(
        'not verified',
      );
      expect(prismaMock.user.findFirst).not.toHaveBeenCalled();
    });

    it('links Google to a verified password account and keeps its password', async () => {
      googleMock.verify.mockResolvedValue(identity);
      prismaMock.user.findUnique.mockResolvedValue(null);
      prismaMock.user.findFirst.mockResolvedValue({
        ...storedUser,
        isEmailVerified: true,
      });
      prismaMock.user.update.mockResolvedValue({
        ...storedUser,
        googleId: identity.googleId,
        isEmailVerified: true,
      });

      const result = await service.googleAuth({
        idToken: 't',
        role: 'DESIGNER',
      });

      expect(prismaMock.user.update).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        data: {
          googleId: 'google-sub-1',
          isEmailVerified: true,
          avatarUrl: identity.avatarUrl,
        },
      });
      expect(prismaMock.user.create).not.toHaveBeenCalled();
      expect(result.isNewUser).toBe(false);
      expect(result.user.role).toBe('CUSTOMER');
    });

    it('takes over an unverified password account: the password and its sessions stop working', async () => {
      googleMock.verify.mockResolvedValue(identity);
      prismaMock.user.findUnique.mockResolvedValue(null);
      prismaMock.user.findFirst.mockResolvedValue(storedUser);
      prismaMock.user.update.mockResolvedValue({
        ...storedUser,
        googleId: identity.googleId,
        isEmailVerified: true,
        passwordHash: null,
      });

      await service.googleAuth({ idToken: 't' });

      expect(prismaMock.user.update).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        data: {
          googleId: 'google-sub-1',
          isEmailVerified: true,
          avatarUrl: identity.avatarUrl,
          passwordHash: null,
          tokenVersion: { increment: 1 },
        },
      });
    });

    it('suffixes the designer slug when the business name is taken', async () => {
      googleMock.verify.mockResolvedValue(identity);
      prismaMock.user.findUnique.mockResolvedValue(null);
      prismaMock.user.findFirst.mockResolvedValue(null);
      prismaMock.designerProfile.findUnique
        .mockResolvedValueOnce({ id: 'someone-else' })
        .mockResolvedValue(null);
      prismaMock.user.create.mockImplementation(({ data }) =>
        Promise.resolve({ id: 'new-user', ...data }),
      );

      await service.googleAuth({
        idToken: 't',
        role: 'DESIGNER',
        businessName: 'Ada Couture',
        shopAddress: '1 Allen Avenue',
        shopCity: 'Ikeja',
        shopState: 'Lagos',
      });

      const { data } = prismaMock.user.create.mock.calls[0][0];
      expect(data.designerProfile.create.slug).toMatch(
        /^ada-couture-[a-f0-9]{6}$/,
      );
    });

    it('refuses an account already linked to another Google identity', async () => {
      googleMock.verify.mockResolvedValue(identity);
      prismaMock.user.findUnique.mockResolvedValue(null);
      prismaMock.user.findFirst.mockResolvedValue({
        ...storedUser,
        googleId: 'someone-else',
      });

      await expect(service.googleAuth({ idToken: 't' })).rejects.toThrow(
        'different Google account',
      );
    });

    it('refuses an inactive account', async () => {
      googleMock.verify.mockResolvedValue(identity);
      prismaMock.user.findUnique.mockResolvedValue({
        ...storedUser,
        googleId: identity.googleId,
        isActive: false,
      });

      await expect(service.googleAuth({ idToken: 't' })).rejects.toThrow(
        'inactive',
      );
    });

    it('creates a verified customer without a password for a new Google user', async () => {
      googleMock.verify.mockResolvedValue(identity);
      prismaMock.user.findUnique.mockResolvedValue(null);
      prismaMock.user.findFirst.mockResolvedValue(null);
      prismaMock.user.create.mockImplementation(({ data }) =>
        Promise.resolve({ id: 'new-user', ...data }),
      );

      const result = await service.googleAuth({ idToken: 't' });

      const { data } = prismaMock.user.create.mock.calls[0][0];
      expect(data).toMatchObject({
        email: 'ada@example.com',
        googleId: 'google-sub-1',
        passwordHash: null,
        role: 'CUSTOMER',
        firstName: 'Ada',
        lastName: 'Obi',
        isEmailVerified: true,
      });
      expect(data.designerProfile).toBeUndefined();
      expect(result.isNewUser).toBe(true);
    });

    it('creates the designer profile with a new Google designer', async () => {
      googleMock.verify.mockResolvedValue(identity);
      prismaMock.user.findUnique.mockResolvedValue(null);
      prismaMock.user.findFirst.mockResolvedValue(null);
      prismaMock.user.create.mockImplementation(({ data }) =>
        Promise.resolve({ id: 'new-user', ...data }),
      );

      await service.googleAuth({
        idToken: 't',
        role: 'DESIGNER',
        businessName: 'Ada Couture',
        shopAddress: '1 Allen Avenue',
        shopCity: 'Ikeja',
        shopState: 'Lagos',
      });

      const { data } = prismaMock.user.create.mock.calls[0][0];
      expect(data.role).toBe('DESIGNER');
      expect(data.designerProfile.create).toMatchObject({
        businessName: 'Ada Couture',
        slug: 'ada-couture',
        shopCity: 'Ikeja',
      });
    });

    it('requires the shop details for a new Google designer', async () => {
      googleMock.verify.mockResolvedValue(identity);
      prismaMock.user.findUnique.mockResolvedValue(null);
      prismaMock.user.findFirst.mockResolvedValue(null);

      await expect(
        service.googleAuth({ idToken: 't', role: 'DESIGNER' }),
      ).rejects.toThrow(BadRequestException);
      expect(prismaMock.user.create).not.toHaveBeenCalled();
    });

    it('falls back to the full name when Google sends no given name', async () => {
      googleMock.verify.mockResolvedValue({
        ...identity,
        firstName: undefined,
        lastName: undefined,
        fullName: 'Chidi Ada Okoro',
      });
      prismaMock.user.findUnique.mockResolvedValue(null);
      prismaMock.user.findFirst.mockResolvedValue(null);
      prismaMock.user.create.mockImplementation(({ data }) =>
        Promise.resolve({ id: 'new-user', ...data }),
      );

      await service.googleAuth({ idToken: 't' });

      const { data } = prismaMock.user.create.mock.calls[0][0];
      expect(data.firstName).toBe('Chidi');
      expect(data.lastName).toBe('Ada Okoro');
    });
  });

  describe('login', () => {
    it('tells a Google-only account to use Google', async () => {
      prismaMock.user.findFirst.mockResolvedValue({
        id: 'user-1',
        email: 'ada@example.com',
        passwordHash: null,
        isActive: true,
      });

      await expect(
        service.login({ email: 'ada@example.com', password: 'whatever1' }),
      ).rejects.toThrow('Google sign-in');
    });
  });

  describe('refreshToken', () => {
    const user = {
      id: 'user-1',
      email: 'ada@example.com',
      role: 'CUSTOMER',
      isActive: true,
      tokenVersion: 2,
    };

    it('accepts a token issued at the current version', async () => {
      jwtMock.verify.mockReturnValue({ sub: 'user-1', ver: 2 });
      prismaMock.user.findUnique.mockResolvedValue(user);
      jwtMock.signAsync.mockResolvedValue('signed');

      await expect(service.refreshToken('t')).resolves.toEqual({
        accessToken: 'signed',
        refreshToken: 'signed',
      });
    });

    it('rejects a token issued before the version was bumped', async () => {
      jwtMock.verify.mockReturnValue({ sub: 'user-1', ver: 1 });
      prismaMock.user.findUnique.mockResolvedValue(user);

      await expect(service.refreshToken('t')).rejects.toThrow(
        'Invalid refresh token',
      );
    });

    it('treats a token from before versioning as version 0', async () => {
      jwtMock.verify.mockReturnValue({ sub: 'user-1' });
      prismaMock.user.findUnique.mockResolvedValue({
        ...user,
        tokenVersion: 0,
      });
      jwtMock.signAsync.mockResolvedValue('signed');

      await expect(service.refreshToken('t')).resolves.toBeDefined();
    });
  });

  describe('changePassword', () => {
    it('requires the current password when one is set', async () => {
      prismaMock.user.findUnique.mockResolvedValue({
        id: 'user-1',
        isActive: true,
        passwordHash: await bcrypt.hash('OldPassword1', 4),
      });

      await expect(
        service.changePassword('user-1', {
          currentPassword: 'wrong-one',
          newPassword: 'NewPassword1',
        }),
      ).rejects.toThrow('Current password is incorrect');
      expect(prismaMock.user.update).not.toHaveBeenCalled();
    });

    it('lets a Google-only account set a first password and signs other devices out', async () => {
      prismaMock.user.findUnique.mockResolvedValue({
        id: 'user-1',
        isActive: true,
        passwordHash: null,
      });
      prismaMock.user.update.mockResolvedValue({
        id: 'user-1',
        email: 'ada@example.com',
        role: 'CUSTOMER',
        tokenVersion: 1,
      });
      jwtMock.signAsync.mockResolvedValue('signed');

      const result = await service.changePassword('user-1', {
        newPassword: 'NewPassword1',
      });

      const { data } = prismaMock.user.update.mock.calls[0][0];
      expect(data.tokenVersion).toEqual({ increment: 1 });
      expect(await bcrypt.compare('NewPassword1', data.passwordHash)).toBe(
        true,
      );
      expect(result.refreshToken).toBe('signed');
    });
  });
});

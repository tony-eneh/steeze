import * as nodemailer from 'nodemailer';
import { ConfigService } from '@nestjs/config';
import { MailService } from './mail.service';

jest.mock('nodemailer', () => ({ createTransport: jest.fn() }));

const createTransport = nodemailer.createTransport as unknown as jest.Mock;

const config = (values: Record<string, unknown>) =>
  ({ get: (key: string) => values[key] }) as unknown as ConfigService;

const message = { to: 'ada@example.com', subject: 'Hi', html: '<p>Hello</p>' };

describe('MailService', () => {
  let sendMail: jest.Mock;

  beforeEach(() => {
    sendMail = jest.fn().mockResolvedValue({});
    createTransport.mockReset().mockReturnValue({ sendMail });
  });

  it("uses Resend's SMTP relay when only RESEND_API_KEY is set", () => {
    new MailService(config({ RESEND_API_KEY: 're_test' })).onModuleInit();

    expect(createTransport).toHaveBeenCalledWith(
      expect.objectContaining({
        host: 'smtp.resend.com',
        port: 465,
        secure: true,
        auth: { user: 'resend', pass: 're_test' },
      }),
    );
  });

  it('prefers an explicit SMTP_HOST over Resend', () => {
    new MailService(
      config({
        RESEND_API_KEY: 're_test',
        SMTP_HOST: 'smtp.example.com',
        SMTP_USER: 'u',
        SMTP_PASS: 'p',
      }),
    ).onModuleInit();

    expect(createTransport).toHaveBeenCalledWith(
      expect.objectContaining({
        host: 'smtp.example.com',
        port: 587,
        auth: { user: 'u', pass: 'p' },
      }),
    );
  });

  it('sends from the verified domain with replies to the support inbox', async () => {
    const service = new MailService(config({ RESEND_API_KEY: 're_test' }));
    service.onModuleInit();

    await expect(service.send(message)).resolves.toBe(true);

    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        from: 'Steeze <no-reply@mail.joypinness.com>',
        replyTo: 'support@joypinness.com',
        to: 'ada@example.com',
      }),
    );
  });

  it('honours EMAIL_FROM and EMAIL_REPLY_TO', async () => {
    const service = new MailService(
      config({
        RESEND_API_KEY: 're_test',
        EMAIL_FROM: 'A <a@x.com>',
        EMAIL_REPLY_TO: 'r@x.com',
      }),
    );
    service.onModuleInit();

    await service.send(message);

    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({ from: 'A <a@x.com>', replyTo: 'r@x.com' }),
    );
  });

  it('logs instead of sending when nothing is configured', async () => {
    const service = new MailService(config({}));
    service.onModuleInit();

    await expect(service.send(message)).resolves.toBe(false);
    expect(createTransport).not.toHaveBeenCalled();
  });
});

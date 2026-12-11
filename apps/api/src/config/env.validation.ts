import * as Joi from 'joi';

export const configValidationSchema = Joi.object({
  // Database
  DATABASE_URL: Joi.string().required(),

  // Redis: nothing reads it yet, so it is optional
  REDIS_URL: Joi.string().optional(),

  // JWT
  JWT_SECRET: Joi.string().required(),
  JWT_EXPIRES_IN: Joi.string().default('15m'),
  JWT_REFRESH_SECRET: Joi.string().required(),
  JWT_REFRESH_EXPIRES_IN: Joi.string().default('7d'),

  // API
  API_URL: Joi.string().default('http://localhost:3001'),
  PORT: Joi.number().default(3001),
  NODE_ENV: Joi.string()
    .valid('development', 'test', 'production')
    .default('development'),
  // Comma separated list of browser origins allowed in addition to localhost
  CORS_ORIGINS: Joi.string().allow('').default(''),

  // Bearer token Vercel Cron sends to scheduled task endpoints
  CRON_SECRET: Joi.string().optional(),

  // Platform
  PLATFORM_NAME: Joi.string().default('Steeze'),
  // The public website. Emailed links (password reset, email verification,
  // order updates) and the Paystack return page live here.
  PLATFORM_URL: Joi.string().default('https://steeze.joypinness.com'),
  ADMIN_URL: Joi.string().default('https://steeze-admin.joypinness.com'),

  // Open Tailor
  OPEN_TAILOR_API_URL: Joi.string().default('http://localhost:3000'),

  // Paystack
  PAYSTACK_SECRET_KEY: Joi.string().optional(),
  PAYSTACK_PUBLIC_KEY: Joi.string().optional(),
  // Unused: Paystack signs webhooks with the secret key. Kept so existing
  // environments that set it still validate.
  PAYSTACK_WEBHOOK_SECRET: Joi.string().optional(),
  // Where Paystack returns the customer after checkout. Defaults to
  // ${PLATFORM_URL}/payment/callback, which the landing site serves.
  PAYMENT_CALLBACK_URL: Joi.string().optional(),

  // Cloudinary
  CLOUDINARY_CLOUD_NAME: Joi.string().optional(),
  CLOUDINARY_API_KEY: Joi.string().optional(),
  CLOUDINARY_API_SECRET: Joi.string().optional(),

  // Email
  SMTP_HOST: Joi.string().optional(),
  SMTP_PORT: Joi.number().optional(),
  SMTP_USER: Joi.string().optional(),
  SMTP_PASS: Joi.string().optional(),
  EMAIL_FROM: Joi.string().default('Steeze <no-reply@mail.joypinness.com>'),
  EMAIL_REPLY_TO: Joi.string().default('support@joypinness.com'),
  // Where contact form messages go; defaults to EMAIL_REPLY_TO
  SUPPORT_EMAIL: Joi.string().optional(),
  // Sends through Resend's SMTP relay when SMTP_HOST is not set.
  RESEND_API_KEY: Joi.string().optional(),

  // Google sign-in: comma separated OAuth client ids an ID token may be
  // issued for. The web client id is the one the mobile app uses on Android
  // and the web; add the iOS client id when iOS ships.
  GOOGLE_CLIENT_IDS: Joi.string().allow('').default(''),

  // Firebase
  FIREBASE_PROJECT_ID: Joi.string().optional(),
  FIREBASE_PRIVATE_KEY: Joi.string().optional(),
  FIREBASE_CLIENT_EMAIL: Joi.string().optional(),

  // MinIO
  MINIO_ENDPOINT: Joi.string().optional(),
  MINIO_PORT: Joi.number().optional(),
  MINIO_ACCESS_KEY: Joi.string().optional(),
  MINIO_SECRET_KEY: Joi.string().optional(),
  MINIO_BUCKET: Joi.string().optional(),
});

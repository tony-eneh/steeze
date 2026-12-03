import type { ConfigService } from '@nestjs/config';

/** The public website: home of emailed links and the payment return page. */
export const DEFAULT_PLATFORM_URL = 'https://steeze.joypinness.com';

export function platformUrl(config: ConfigService): string {
  return (config.get<string>('PLATFORM_URL') || DEFAULT_PLATFORM_URL).replace(
    /\/$/,
    '',
  );
}

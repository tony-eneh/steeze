import { Logger } from '@nestjs/common';
import { waitUntil } from '@vercel/functions';
import { PostHog } from 'posthog-node';

/**
 * Server-side product analytics (PostHog, shared Joypinness project) for
 * the money steps the app cannot see for sure: a charge held in escrow and
 * escrow released to the designer.
 *
 * Off unless POSTHOG_KEY is set, and always off under NODE_ENV=test, so
 * local runs, tests and CI send nothing. The distinct id is the user id the
 * app identifies with, so these events join the same person's funnel.
 * Never send amounts, names or anything people typed: ids and choices only.
 */

export const SITE = 'steeze.joypinness.com';

export type ServerEvent = 'escrow_paid' | 'order_released';
export type ServerProps = Record<string, string | number | boolean | undefined>;

/** The part of posthog-node used here, so tests can pass a fake. */
export interface AnalyticsClient {
  captureImmediate(message: {
    distinctId: string;
    event: string;
    properties?: Record<string, unknown>;
  }): Promise<void>;
}

const logger = new Logger('Analytics');
let client: AnalyticsClient | null | undefined;

function getClient(): AnalyticsClient | null {
  if (client !== undefined) {
    return client;
  }
  const key = process.env.POSTHOG_KEY;
  client =
    key && process.env.NODE_ENV !== 'test'
      ? new PostHog(key, {
          host: process.env.POSTHOG_HOST || 'https://us.i.posthog.com',
          flushAt: 1,
          flushInterval: 0,
        })
      : null;
  return client;
}

/** Tests only: replace the client (null turns analytics off). */
export function setAnalyticsClient(next: AnalyticsClient | null | undefined) {
  client = next;
}

/**
 * Sends one event without making the request wait, and never throws. On
 * Vercel, waitUntil keeps the function alive until the send settles.
 */
export function captureServerEvent(
  distinctId: string,
  event: ServerEvent,
  properties: ServerProps = {},
): void {
  const ph = getClient();
  if (!ph || !distinctId) {
    return;
  }

  const sending = ph
    .captureImmediate({
      distinctId,
      event,
      properties: { ...properties, site: SITE, surface: 'api' },
    })
    .catch((error: unknown) =>
      logger.warn(`Could not send ${event}: ${String(error)}`),
    );

  try {
    waitUntil(sending);
  } catch {
    // Not running on Vercel
  }
}

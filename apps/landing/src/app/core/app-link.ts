import { inject } from '@angular/core';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';

/**
 * Links into the Steeze Android app through its `steeze://` scheme.
 *
 * Angular strips unknown URL schemes from bindings, so the link is marked as
 * trusted. That is safe because the scheme and path are fixed here and every
 * value from the address bar is checked and encoded first.
 */
export function appLink(path: string, query: Record<string, string> = {}): string {
  const params = new URLSearchParams(query).toString();
  return `steeze://${path}${params ? `?${params}` : ''}`;
}

export function trustedAppLink(path: string, query: Record<string, string> = {}): SafeUrl {
  return inject(DomSanitizer).bypassSecurityTrustUrl(appLink(path, query));
}

/** Paystack references and order ids are short and URL safe; reject anything else. */
export const SAFE_REFERENCE = /^[A-Za-z0-9._=-]{1,120}$/;
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

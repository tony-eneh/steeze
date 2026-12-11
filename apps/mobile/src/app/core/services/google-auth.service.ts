import { Injectable } from '@angular/core';
import { SocialLogin } from '@capgo/capacitor-social-login';
import { environment } from '../../../environments/environment';

/** Thrown when the user closes the Google prompt; callers stay silent. */
export class GoogleSignInCancelledError extends Error {
  constructor() {
    super('Google sign-in was cancelled');
  }
}

/**
 * Gets a Google ID token for the API to verify: the native Credential Manager
 * sheet on Android, a popup on the web.
 */
@Injectable({ providedIn: 'root' })
export class GoogleAuthService {
  private initialized?: Promise<void>;

  constructor() {
    // On the web the popup finishes by loading the app inside itself, and the
    // plugin hands the token back to the opener once it is initialised. So
    // initialise as soon as an auth page asks for this service.
    if (this.isEnabled) {
      void this.initialize().catch(() => undefined);
    }
  }

  get isEnabled(): boolean {
    return Boolean(environment.googleWebClientId);
  }

  async getIdToken(): Promise<string> {
    await this.initialize();

    let idToken: string | null | undefined;
    try {
      const { result } = await SocialLogin.login({
        provider: 'google',
        options: {}
      });
      idToken = 'idToken' in result ? result.idToken : null;
    } catch (error) {
      if (isCancellation(error)) {
        throw new GoogleSignInCancelledError();
      }
      throw error;
    }

    if (!idToken) {
      throw new Error('Google did not return an ID token.');
    }

    return idToken;
  }

  /**
   * Forgets the Google account on this device, so the next "Continue with
   * Google" offers the account picker again. Never throws: signing out of
   * Steeze must not depend on it.
   */
  async signOut(): Promise<void> {
    if (!this.isEnabled) {
      return;
    }

    try {
      await this.initialize();
      await SocialLogin.logout({ provider: 'google' });
    } catch {
      // Not signed in with Google, or the plugin is unavailable.
    }
  }

  private initialize(): Promise<void> {
    this.initialized ??= SocialLogin.initialize({
      google: {
        webClientId: environment.googleWebClientId,
        // Only the ID token is needed, and authorising scopes can hang on a
        // stock BridgeActivity.
        skipAuthOnlyAuthorizationAfterSignIn: true,
        // One redirect URI per origin to register in Google Cloud.
        redirectUrl: `${window.location.origin}/auth/login`
      }
    }).catch((error) => {
      this.initialized = undefined;
      throw error;
    });

    return this.initialized;
  }
}

// The plugin tags cancellations with this code on Android, iOS and the web.
function isCancellation(error: unknown): boolean {
  return (error as { code?: string } | null)?.code === 'USER_CANCELLED';
}

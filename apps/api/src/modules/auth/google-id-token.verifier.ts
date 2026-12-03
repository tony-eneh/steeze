import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OAuth2Client, type TokenPayload } from 'google-auth-library';

export interface GoogleIdentity {
  googleId: string;
  email: string;
  emailVerified: boolean;
  firstName?: string;
  lastName?: string;
  fullName?: string;
  avatarUrl?: string;
}

/**
 * Checks a Google ID token's signature, issuer, expiry and audience, and
 * returns the identity it carries. Kept apart from AuthService so tests can
 * swap it for a fake instead of calling Google.
 */
@Injectable()
export class GoogleIdTokenVerifier {
  private readonly client = new OAuth2Client();

  constructor(private readonly configService: ConfigService) {}

  get isConfigured(): boolean {
    return this.audience.length > 0;
  }

  /** Resolves to null when the token is not a valid Google ID token for us. */
  async verify(idToken: string): Promise<GoogleIdentity | null> {
    if (!this.isConfigured) {
      throw new ServiceUnavailableException('Google sign-in is not configured');
    }

    let payload: TokenPayload | undefined;
    try {
      const ticket = await this.client.verifyIdToken({
        idToken,
        audience: this.audience,
      });
      payload = ticket.getPayload();
    } catch {
      return null;
    }

    if (!payload?.sub || !payload.email) {
      return null;
    }

    return {
      googleId: payload.sub,
      email: payload.email.toLowerCase(),
      emailVerified: payload.email_verified === true,
      firstName: payload.given_name,
      lastName: payload.family_name,
      fullName: payload.name,
      avatarUrl: payload.picture,
    };
  }

  private get audience(): string[] {
    return (this.configService.get<string>('GOOGLE_CLIENT_IDS') ?? '')
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean);
  }
}

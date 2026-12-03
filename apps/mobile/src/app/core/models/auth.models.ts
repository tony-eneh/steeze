export type UserRole = 'CUSTOMER' | 'DESIGNER' | 'ADMIN';

export interface AuthUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface AuthSession extends AuthTokens {
  user: AuthUser;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface GoogleAuthPayload {
  idToken: string;
  // Only used when the Google account is new to Steeze.
  role?: Exclude<UserRole, 'ADMIN'>;
  businessName?: string;
  shopAddress?: string;
  shopCity?: string;
  shopState?: string;
}

export interface GoogleAuthSession extends AuthSession {
  isNewUser: boolean;
}

export interface RegisterPayload {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  businessName?: string;
  shopAddress?: string;
  shopCity?: string;
  shopState?: string;
}

export type UserRole = 'CUSTOMER' | 'DESIGNER' | 'ADMIN';

export interface AuthUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  /** Kept in step with GET /auth/me and avatar changes; absent at sign-in. */
  avatarUrl?: string | null;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface AuthSession extends AuthTokens {
  user: AuthUser;
}

/** GET /auth/me. */
export interface AuthMe extends AuthUser {
  phone?: string | null;
  isActive: boolean;
  isEmailVerified: boolean;
  hasPassword: boolean;
  hasGoogle: boolean;
}

export interface ChangePasswordPayload {
  // Required when the account has a password; omitted to set a first one.
  currentPassword?: string;
  newPassword: string;
}

export interface DeleteAccountPayload {
  password?: string;
  confirm: 'DELETE';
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
  role: Exclude<UserRole, 'ADMIN'>;
  businessName?: string;
  shopAddress?: string;
  shopCity?: string;
  shopState?: string;
}

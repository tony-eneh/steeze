/**
 * The Android app currently published on Cloudflare R2. This is the only file
 * a release needs to change: the download buttons, the version line, the
 * install guide's checksum and the structured data all read from here.
 *
 * Get the numbers from the APK you uploaded:
 *   size:    (Get-Item steeze.apk).Length      or  stat -c %s steeze.apk
 *   sha256:  certutil -hashfile steeze.apk SHA256  or  sha256sum steeze.apk
 */
export const APP_RELEASE = {
  version: '1.0.4',
  sizeBytes: 5_823_841,
  /** Upload date, YYYY-MM-DD. */
  publishedOn: '2026-12-03',
  sha256: '6f159f9f3e2f5817d2b1bc578db8102101f948feb957b99f86cc981d9cf5b685',
  url: 'https://pub-cb940773e9c2482fa14ae30a0963b3d0.r2.dev/steeze.apk',
  /** minSdkVersion 24 in apps/mobile/android/variables.gradle. */
  minAndroid: '7.0',
  /**
   * SHA-256 of the release signing certificate. Changes only if the signing
   * key does; it also appears in src/.well-known/assetlinks.json.
   */
  signingCertSha256:
    'F2:26:D9:68:15:F2:E4:47:2D:82:9F:AA:25:2F:DE:6D:8E:98:6A:FD:24:33:C5:4F:FB:EF:BB:29:29:19:D3:D0'
} as const;

/** "5.6 MB" */
export const APP_RELEASE_SIZE = `${(APP_RELEASE.sizeBytes / 1024 / 1024).toFixed(1)} MB`;

/** "3 Dec 2026" */
export const APP_RELEASE_DATE = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC'
}).format(new Date(`${APP_RELEASE.publishedOn}T00:00:00Z`));

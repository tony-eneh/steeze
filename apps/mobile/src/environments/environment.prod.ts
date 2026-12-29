export const environment = {
  production: true,
  apiUrl: 'https://steeze-api.joypinness.com/api/v1',
  // Native push needs google-services.json (Android) and GoogleService-Info.plist
  // (iOS) in the native projects. Without them, registering with FCM crashes the
  // app on Android, so leave this off until Firebase is configured.
  pushEnabled: false,
  // PostHog (shared Joypinness project). The key is public: it ships in the
  // APK. Analytics only starts inside the native app, never in a browser.
  posthogKey: 'phc_zAQd78mAkJXmKw8WfGvJ4ASMbTjExXCB8iNwpeFJSJoV',
  // Google sign-in: the Web application OAuth client id from Google Cloud
  // (it also serves Android). Leave empty to hide the Google buttons. The API
  // must list the same id in GOOGLE_CLIENT_IDS.
  googleWebClientId:
    '64247004218-2ld1iqvirsj3lvb2djjch1e2htpgausg.apps.googleusercontent.com'
};

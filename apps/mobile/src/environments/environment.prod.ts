export const environment = {
  production: true,
  apiUrl: 'https://steeze-api-nine.vercel.app/api/v1',
  // Native push needs google-services.json (Android) and GoogleService-Info.plist
  // (iOS) in the native projects. Without them, registering with FCM crashes the
  // app on Android, so leave this off until Firebase is configured.
  pushEnabled: false
};

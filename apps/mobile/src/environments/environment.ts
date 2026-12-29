export const environment = {
  production: false,
  apiUrl: 'http://localhost:3001/api/v1',
  pushEnabled: false,
  // Analytics is off in development builds.
  posthogKey: '',
  // Google sign-in: the Web application OAuth client id from Google Cloud
  // (it also serves Android). Leave empty to hide the Google buttons. The API
  // must list the same id in GOOGLE_CLIENT_IDS.
  googleWebClientId:
    '64247004218-2ld1iqvirsj3lvb2djjch1e2htpgausg.apps.googleusercontent.com'
};

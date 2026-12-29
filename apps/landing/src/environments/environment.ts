export const environment = {
  production: false,
  apiUrl: 'http://localhost:3001/api/v1',
  siteUrl: 'http://localhost:4300',
  // Analytics is off in development builds.
  posthogKey: '',
  posthogHosts: [] as readonly string[]
  // The APK's URL, version and checksum live in src/app/core/app-release.ts.
};

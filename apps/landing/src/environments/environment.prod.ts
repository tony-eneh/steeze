export const environment = {
  production: true,
  apiUrl: 'https://steeze-api.joypinness.com/api/v1',
  siteUrl: 'https://steeze.joypinness.com',
  // PostHog (shared Joypinness project). The key is public: it ships in every
  // page. Analytics only starts on these hosts, so previews send nothing.
  posthogKey: 'phc_zAQd78mAkJXmKw8WfGvJ4ASMbTjExXCB8iNwpeFJSJoV',
  posthogHosts: ['steeze.joypinness.com'] as readonly string[]
  // The APK's URL, version and checksum live in src/app/core/app-release.ts.
};

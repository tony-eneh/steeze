export const environment = {
  production: true,
  apiUrl: 'https://steeze-api.joypinness.com/api/v1',
  // PostHog (shared Joypinness project). The key is public: it ships in the
  // bundle. Analytics only starts on these hosts, so previews send nothing.
  posthogKey: 'phc_zAQd78mAkJXmKw8WfGvJ4ASMbTjExXCB8iNwpeFJSJoV',
  posthogHosts: ['steeze-admin.joypinness.com'] as readonly string[]
};

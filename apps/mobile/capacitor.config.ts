import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.steeze.app',
  appName: 'Steeze',
  // Angular's application builder writes the web bundle to dist/mobile/browser.
  webDir: 'dist/mobile/browser',
  android: {
    // The app talks to the API over HTTPS only.
    allowMixedContent: false
  },
  plugins: {
    SocialLogin: {
      // Only Google is used; leaving the rest out keeps their SDKs (and the
      // Facebook SDK's AD_ID permission) out of the APK.
      providers: {
        google: true,
        facebook: false,
        apple: false,
        twitter: false
      }
    }
  }
};

export default config;

import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.steeze.app',
  appName: 'Steeze',
  // Angular's application builder writes the web bundle to dist/mobile/browser.
  webDir: 'dist/mobile/browser',
  android: {
    // The app talks to the API over HTTPS only.
    allowMixedContent: false
  }
};

export default config;

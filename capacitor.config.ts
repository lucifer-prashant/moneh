import type {CapacitorConfig} from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.slatetap.app',
  appName: 'SlateTap',
  webDir: 'dist',
  backgroundColor: '#000000',
  plugins: {
    SystemBars: {
      // Light status bar icons, because the app is always black.
      style: 'DARK',
      initialViewportFitValueHint: 'cover',
    },
  },
};

export default config;

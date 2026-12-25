import { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.cedars.sitereport',
  appName: 'Cedars Site Report',
  webDir: 'dist',
  server: {
    androidScheme: 'https'
  }
};

export default config;

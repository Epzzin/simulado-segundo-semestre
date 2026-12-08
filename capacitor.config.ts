import { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'br.com.simulado.segundosemestre',
  appName: 'Simulado 2º Semestre',
  webDir: '.',
  server: {
    androidScheme: 'https'
  },
  android: {
    buildOptions: {
      keystorePath: 'keystore.jks',
      keystorePassword: process.env.KEYSTORE_PASSWORD,
      keystoreAlias: process.env.KEY_ALIAS,
      keystoreAliasPassword: process.env.KEY_PASSWORD
    }
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 2000,
      backgroundColor: '#0066cc',
      showSpinner: false
    },
    StatusBar: {
      style: 'dark',
      backgroundColor: '#0066cc'
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_icon',
      iconColor: '#0066cc'
    }
  }
};

export default config;

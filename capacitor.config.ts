import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'br.com.simulado.segundosemestre',
  appName: 'Simulado 2º Semestre',
  // www/ é gerado por `npm run build:web` (tools/build-web.mjs)
  webDir: 'www',
  server: {
    androidScheme: 'https',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      launchAutoHide: true,
      backgroundColor: '#0066CC',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
      splashFullScreen: true,
      splashImmersive: false,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#0066CC',
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_icon',
      iconColor: '#0066CC',
    },
  },
};

export default config;

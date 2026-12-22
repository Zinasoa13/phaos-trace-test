import { useFonts } from 'expo-font';
import {
  DefaultTheme,
  Stack,
  ThemeProvider,
  useRouter,
  useSegments,
  type Href,
} from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import 'react-native-reanimated';

import { useAuthStore } from '../src/store/auth.store';
import { getRoleInitialRoute, RoleRoutes } from '../src/navigation/roleRoutes';
import { demarrerSynchronisationDistributions } from '../src/services/distribution-sync.service';
import { demarrerSynchronisationMouvements } from '../src/services/mouvement-sync.service';
// Enregistrent les gestionnaires d'envoi des mouvements hors ligne (ventes, SAV).
import '../src/services/ventes.api';
import '../src/services/sav.api';
import { SplashAnimee } from '../src/components/SplashAnimee';
import { couleurs, optionsEnTete } from '../src/theme';

export {
  ErrorBoundary,
} from 'expo-router';

void SplashScreen.preventAutoHideAsync();
SplashScreen.setOptions({ duration: 300, fade: true });

type NavigationThemeProp = NonNullable<
  Parameters<typeof ThemeProvider>[0]['value']
>;

/**
 * Thème de navigation aux couleurs PHAOS. Les écrans métier sont conçus en
 * clair : on garde donc des en-têtes clairs même si l'appareil est en mode
 * sombre, pour éviter un en-tête noir au-dessus d'un contenu clair.
 */
function buildNavigationTheme(): NavigationThemeProp {
  const source = DefaultTheme;
  return {
    dark: false,
    colors: {
      primary: couleurs.orange,
      background: couleurs.fond,
      card: couleurs.surface,
      text: couleurs.encre,
      border: couleurs.bordure,
      notification: couleurs.orange,
    },
    fonts: source.fonts as NavigationThemeProp['fonts'],
  };
}

export default function RootLayout() {
  const [loaded, error] = useFonts({
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
  });
  const [authChecked, setAuthChecked] = useState(false);
  const [splashTermine, setSplashTermine] = useState(false);
  // Le splash natif cède la place à l'écran d'ouverture animé dès son affichage.
  const masquerSplashNatif = useCallback(() => {
    void SplashScreen.hideAsync().catch(() => undefined);
  }, []);
  const terminerSplash = useCallback(() => setSplashTermine(true), []);

  const checkAuth = useAuthStore((state) => state.checkAuth);

  useEffect(() => {
    if (error) throw error;
  }, [error]);

  useEffect(() => {
    let actif = true;
    async function prepare() {
      try {
        await checkAuth();
      } finally {
        if (!actif) return;
        setAuthChecked(true);
      }
    }
    if (loaded) {
      void prepare();
    }
    return () => {
      actif = false;
    };
  }, [loaded, checkAuth]);

  const pret = loaded && authChecked;

  return (
    <View style={{ flex: 1 }}>
      {pret && <RootLayoutNav />}
      {!splashTermine && (
        <SplashAnimee
          pret={pret}
          onAffichee={masquerSplashNatif}
          onTerminee={terminerSplash}
        />
      )}
    </View>
  );
}

function RootLayoutNav() {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const role = useAuthStore((state) => state.role);
  const segments = useSegments();
  const router = useRouter();

  const theme = useMemo<NavigationThemeProp>(() => buildNavigationTheme(), []);

  // Synchronisation de la file de distributions uniquement pendant une session active.
  useEffect(() => {
    if (!isAuthenticated) return;
    let actif = true;
    let arreterSynchronisation: (() => void) | undefined;
    let arreterSynchronisationMouvements: (() => void) | undefined;
    void demarrerSynchronisationMouvements()
      .then((desabonner) => {
        if (!actif) desabonner();
        else arreterSynchronisationMouvements = desabonner;
      })
      .catch(() => undefined);
    void demarrerSynchronisationDistributions()
      .then((desabonner) => {
        if (!actif) desabonner();
        else arreterSynchronisation = desabonner;
      })
      .catch(() => undefined);
    return () => {
      actif = false;
      arreterSynchronisation?.();
      arreterSynchronisationMouvements?.();
    };
  }, [isAuthenticated]);

  /**
   * Garde d'accès globale :
   * - aucune session -> LoginScreen, quelle que soit la route demandée (deep link inclus) ;
   * - session active sur LoginScreen -> route d'accueil exacte du rôle.
   * L'index (« / ») gère lui-même sa redirection pour éviter un double replace.
   */
  useEffect(() => {
    const firstSegment = (segments as string[])[0];
    const isIndexRoute = firstSegment === undefined;
    if (isIndexRoute) return;

    const isLoginRoute = firstSegment === 'LoginScreen';
    const isForbiddenLegacyRoute =
      firstSegment === 'inventaire' ||
      firstSegment === 'transfers';

    if (isAuthenticated && isForbiddenLegacyRoute) {
      router.replace(getRoleInitialRoute(role) as Href);
      return;
    }

    if (!isAuthenticated && !isLoginRoute) {
      router.replace(RoleRoutes.CONNEXION as Href);
      return;
    }

    if (isAuthenticated && isLoginRoute) {
      router.replace(getRoleInitialRoute(role) as Href);
    }
  }, [isAuthenticated, role, segments, router]);

  return (
    <ThemeProvider value={theme}>
      <Stack screenOptions={{ ...optionsEnTete, headerShown: false }}>
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="LoginScreen" options={{ headerShown: false }} />
        <Stack.Screen name="canal" options={{ title: 'Espace Terrain' }} />
        <Stack.Screen name="activation-qr" options={{ title: 'Activation QR code' }} />
        <Stack.Screen name="ResponsableEntrepriseLookupScreen" options={{ headerShown: false }} />
      </Stack>
    </ThemeProvider>
  );
}

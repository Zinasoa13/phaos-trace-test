import { Redirect, type Href } from 'expo-router';

import { useAuthStore } from '../src/store/auth.store';
import { getRoleInitialRoute, RoleRoutes } from '../src/navigation/roleRoutes';

/**
 * Point d'entrée de l'application.
 *
 * Aucune session => LoginScreen (jamais un écran de transfert).
 * Session restaurée => écran d'accueil exact du rôle.
 */
export default function Index() {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const role = useAuthStore((state) => state.role);

  const destination = isAuthenticated
    ? getRoleInitialRoute(role)
    : RoleRoutes.CONNEXION;

  return <Redirect href={destination as Href} />;
}

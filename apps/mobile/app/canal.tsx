import { Redirect } from 'expo-router';

import { CanalTerrainScreen } from '../src/screens/CanalTerrainScreen';
import { useAuthStore } from '../src/store/auth.store';

export default function CanalRoute() {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);

  if (!isAuthenticated) {
    return <Redirect href="/LoginScreen" />;
  }

  return <CanalTerrainScreen />;
}

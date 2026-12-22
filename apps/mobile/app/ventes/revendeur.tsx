import { Redirect } from 'expo-router';
import VenteRevendeurScreen from '../../src/screens/ventes/VenteRevendeurScreen';
import { useAuthStore } from '../../src/store/auth.store';

export default function VenteRevendeurRoute() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  if (!isAuthenticated) return <Redirect href="/LoginScreen" />;
  return <VenteRevendeurScreen />;
}

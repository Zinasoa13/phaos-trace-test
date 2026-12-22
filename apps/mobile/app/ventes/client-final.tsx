import { Redirect } from 'expo-router';
import VenteClientFinalRevendeurScreen from '../../src/screens/ventes/VenteClientFinalRevendeurScreen';
import { useAuthStore } from '../../src/store/auth.store';

export default function VenteClientFinalRoute() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  if (!isAuthenticated) return <Redirect href="/LoginScreen" />;
  return <VenteClientFinalRevendeurScreen />;
}

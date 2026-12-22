import { Redirect } from 'expo-router';
import VenteMenageAgentScreen from '../../src/screens/ventes/VenteMenageAgentScreen';
import { useAuthStore } from '../../src/store/auth.store';

export default function VenteMenageAgentRoute() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  if (!isAuthenticated) return <Redirect href="/LoginScreen" />;
  return <VenteMenageAgentScreen />;
}

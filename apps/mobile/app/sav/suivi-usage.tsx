import { Redirect } from 'expo-router';
import SuiviUsageScreen from '../../src/screens/sav/SuiviUsageScreen';
import { useAuthStore } from '../../src/store/auth.store';

export default function SavSuiviUsageRoute() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  if (!isAuthenticated) return <Redirect href="/LoginScreen" />;
  return <SuiviUsageScreen />;
}

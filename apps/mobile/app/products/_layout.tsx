import { Stack } from 'expo-router';

import { BoutonDeconnexion } from '../../src/components/BoutonDeconnexion';
import { optionsEnTete } from '../../src/theme';

export default function ProductsLayout() {
  return (
    <Stack
      screenOptions={{
        ...optionsEnTete,
        headerShown: true,
        headerRight: () => <BoutonDeconnexion compact />,
      }}
    >
      <Stack.Screen name="scan" options={{ title: 'Scanner un produit' }} />
      <Stack.Screen name="[id]" options={{ title: 'Fiche produit' }} />
    </Stack>
  );
}

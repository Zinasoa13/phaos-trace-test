import { Stack } from 'expo-router';

import { BoutonDeconnexion } from '../../src/components/BoutonDeconnexion';
import { optionsEnTete } from '../../src/theme';

export default function VentesLayout() {
  return (
    <Stack
      screenOptions={{
        ...optionsEnTete,
        headerShown: true,
        headerRight: () => <BoutonDeconnexion compact />,
      }}
    >
      <Stack.Screen name="revendeur" options={{ title: 'Vente à revendeur' }} />
      <Stack.Screen name="menage-agent" options={{ title: 'Vente à un ménage' }} />
      <Stack.Screen
        name="client-final"
        options={{ title: 'Enregistrer une vente', headerShown: false }}
      />
    </Stack>
  );
}

import { Stack } from 'expo-router';

import { BoutonDeconnexion } from '../../src/components/BoutonDeconnexion';
import { optionsEnTete } from '../../src/theme';

export default function DistributionsLayout() {
  return (
    <Stack
      screenOptions={{
        ...optionsEnTete,
        headerShown: true,
        headerRight: () => <BoutonDeconnexion compact />,
      }}
    >
      <Stack.Screen name="new" options={{ title: 'Nouvelle distribution' }} />
    </Stack>
  );
}

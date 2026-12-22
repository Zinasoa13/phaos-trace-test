import { Stack } from 'expo-router';

import { BoutonDeconnexion } from '../../src/components/BoutonDeconnexion';
import { optionsEnTete } from '../../src/theme';

export default function SavLayout() {
  return (
    <Stack
      screenOptions={{
        ...optionsEnTete,
        headerShown: true,
        headerRight: () => <BoutonDeconnexion compact />,
      }}
    >
      <Stack.Screen name="suivi-usage" options={{ title: "Suivi d'usage SAV" }} />
    </Stack>
  );
}

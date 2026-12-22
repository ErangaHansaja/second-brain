import { Stack } from 'expo-router';
import { Colors } from '@/theme/tokens';

export default function NodeLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: Colors.bg.void },
        animation: 'ios_from_right',
        animationDuration: 240,
      }}>
      <Stack.Screen
        name="[nodeId]"
        options={{
          headerShown: false,
          contentStyle: { backgroundColor: Colors.bg.void },
        }}
      />
    </Stack>
  );
}

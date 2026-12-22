import { useEffect } from 'react';
import { Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import { NavigationBar } from 'expo-navigation-bar';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { DatabaseProvider } from '@/components/providers/DatabaseProvider';
import { Colors } from '@/theme/tokens';

const ObsidianTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: Colors.tier.core,
    background: Colors.bg.void,
    card: Colors.bg.void,
    text: Colors.text.primary,
    border: Colors.border.subtle,
    notification: Colors.tier.core,
  },
};

export default function RootLayout() {
  useEffect(() => {
    if (Platform.OS !== 'web') {
      void SystemUI.setBackgroundColorAsync(Colors.bg.void).catch(() => {});
    }
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: Colors.bg.void }}>
      <ThemeProvider value={ObsidianTheme}>
        <DatabaseProvider>
          <StatusBar style="light" />
          <NavigationBar style="light" />
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: Colors.bg.void },
              animation: 'fade_from_bottom',
              animationDuration: 240,
            }}>
            <Stack.Screen
              name="(tabs)"
              options={{
                headerShown: false,
                animation: 'none',
                contentStyle: { backgroundColor: Colors.bg.void },
              }}
            />
            <Stack.Screen
              name="node"
              options={{
                headerShown: false,
                animation: 'ios_from_right',
                animationDuration: 240,
                contentStyle: { backgroundColor: Colors.bg.void },
              }}
            />
          </Stack>
        </DatabaseProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

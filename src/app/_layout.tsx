import { Stack } from 'expo-router';
import { useFonts } from 'expo-font';
import { SafeAreaProvider } from 'react-native-safe-area-context';

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    MSW98UI: require('../../assets/fonts/MSW98UI-Regular.ttf'),
    MSW98UIBold: require('../../assets/fonts/MSW98UI-Bold.ttf'),
    Pixelify: require('../../assets/fonts/pixelify-sans-700.ttf'),
  });
  if (!fontsLoaded && !fontError) return null;
  return (
    <SafeAreaProvider>
      <Stack screenOptions={{ headerShown: false }} />
    </SafeAreaProvider>
  );
}

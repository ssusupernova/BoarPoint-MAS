import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SessionProvider } from "@/features/access/session";
import { RenterProvider } from "@/features/renter/state";
import { ProviderStore } from "@/features/provider/state";
import { colors } from "@/constants/colors";

function AppNavigator() {
  return (
    <RenterProvider>
      <ProviderStore>
        <StatusBar style="dark" />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.ivory } }} />
      </ProviderStore>
    </RenterProvider>
  );
}

export default function RootLayout() {
  return <SessionProvider><AppNavigator /></SessionProvider>;
}

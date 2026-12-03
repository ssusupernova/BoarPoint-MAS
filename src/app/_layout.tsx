import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SessionProvider, useSession } from "@/features/access/session";
import { RenterProvider } from "@/features/renter/state";
import { ProviderStore } from "@/features/provider/state";
import { colors } from "@/constants/colors";

function AppNavigator() {
  const { user } = useSession();
  const sessionKey = user ? `${user.id}:${user.role}` : "signed-out";
  return (
    <RenterProvider key={sessionKey}>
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

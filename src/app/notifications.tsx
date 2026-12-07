import { Feather } from "@expo/vector-icons";
import { Redirect, router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Heading, Screen } from "@/components/access/ui";
import { colors } from "@/constants/colors";
import { SessionLoadingScreen, useSession } from "@/features/access/session";

export default function NotificationScreen() {
  const { user, loading } = useSession();
  if (loading) return <SessionLoadingScreen />;
  if (!user) return <Redirect href="/auth/login" />;

  return (
    <Screen>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Go back"
        style={styles.back}
        onPress={() => {
          if (router.canGoBack()) router.back();
          else router.replace(
            user.role === "admin" ? "/admin" :
            user.role === "provider" ? "/provider" : "/renter",
          );
        }}
      >
        <Feather name="arrow-left" size={22} color={colors.charcoal} />
        <Text style={styles.body}>Back</Text>
      </Pressable>
      <Heading title="Notifications" />
      <View style={styles.card}>
        <Feather name="bell" size={30} color={colors.evergreen} />
        <Text style={styles.title}>Notifications aren’t available yet</Text>
        <Text style={styles.body}>
          Check your dashboard and activity screens for updates.
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  back: { flexDirection: "row", alignItems: "center", gap: 8,
    minHeight: 44, alignSelf: "flex-start" },
  card: { backgroundColor: "white", borderRadius: 16, padding: 20, gap: 12 },
  title: { color: colors.charcoal, fontSize: 18, fontWeight: "700" },
  body: { color: colors.charcoal, fontSize: 15, lineHeight: 22 },
});

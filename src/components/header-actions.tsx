import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";

import { colors } from "@/constants/colors";

/** Shared account and notification shortcuts for signed-in room screens. */
export function HeaderActions() {
  return (
    <View style={styles.actions}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Open profile"
        onPress={() => router.push("/account")}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      >
        <Feather name="user" size={22} color={colors.charcoal} />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Notifications"
        onPress={() => router.push("/notifications")}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      >
        <Feather name="bell" size={22} color={colors.charcoal} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: "row", alignItems: "center", flexShrink: 0 },
  button: {
    width: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 22,
  },
  pressed: { backgroundColor: "#E1EAE0" },
});

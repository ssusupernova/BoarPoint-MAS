import {
  Button,
  Notice,
  Screen,
  s
} from "@/components/access/ui";
import { colors } from "@/constants/colors";
import { SessionLoadingScreen, useSession } from "@/features/access/session";
import { useNotificationPermission } from "@/features/access/use-notifications";
import { RenterTabs } from "@/features/renter/screens";
import { Feather } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { Redirect, router, type Href } from "expo-router";
import { useEffect, useState, type ComponentProps } from "react";
import {
  Image,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { apiRequest, apiUpload } from "@/features/backend/api";
import { messageFor } from "@/features/backend/connection";
import { ProviderTabs } from "@/features/provider/screens";

function SettingRow({
  icon,
  label,
  detail,
  onPress,
  disabled = false,
}: {
  icon: ComponentProps<typeof Feather>["name"];
  label: string;
  detail?: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      accessibilityState={{ disabled }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.settingRow,
        (pressed || disabled) && s.dim,
      ]}
    >
      <Feather name={icon} size={22} color={colors.evergreen} />
      <Text style={styles.settingLabel}>{label}</Text>
      {!!detail && <Text style={styles.detail}>{detail}</Text>}
      <Feather name="chevron-right" size={18} color={colors.evergreen} />
    </Pressable>
  );
}

export default function AccountScreen() {
  const session = useSession();
  const permission = useNotificationPermission();
  const [showDetails, setShowDetails] = useState(false);
  const [error, setError] = useState("");
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [profilePhoto, setProfilePhoto] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  useEffect(() => {
    if (!session.user) return;
    apiRequest<{ success: boolean; profile_photo_url: string | null }>(
      "/api/images/profile",
    )
      .then((result) => setProfilePhoto(result.profile_photo_url))
      .catch(() => setProfilePhoto(null));
  }, [session.user]);

  async function chooseProfilePhoto() {
    if (uploadingPhoto) return;
    setUploadingPhoto(true);
    setError("");
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });
      if (result.canceled || !result.assets[0]) return;
      const asset = result.assets[0];
      const formData = new FormData();
      formData.append("file", {
        uri: asset.uri,
        name: `profile.${asset.mimeType?.split("/")[1] ?? "jpg"}`,
        type: asset.mimeType ?? "image/jpeg",
      } as unknown as Blob);
      const uploaded = await apiUpload<{ profile_photo_url: string }>(
        "/api/images/profile",
        formData,
      );
      setProfilePhoto(uploaded.profile_photo_url);
    } catch (failure) {
      setError(messageFor(failure));
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function removeProfilePhoto() {
    if (uploadingPhoto) return;
    setUploadingPhoto(true);
    setError("");
    try {
      await apiRequest<{ success: boolean }>("/api/images/profile", {
        method: "DELETE",
      });
      setProfilePhoto(null);
    } catch (failure) {
      setError(messageFor(failure));
    } finally {
      setUploadingPhoto(false);
    }
  }
  if (session.loading) return <SessionLoadingScreen />;
  if (!session.user) return <Redirect href="/auth/login" />;
  const { email, role } = session.user;
  if (role === "admin") return <Redirect href="/admin" />;
  return (
    <Screen
      footer={
        role === "renter" ? (
          <RenterTabs selected="account" />
        ) : (
          <ProviderTabs selected="account" />
        )
      }
    >
      <View style={styles.hero}>
        <View style={styles.toolbar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Notifications"
            style={styles.iconButton}
            onPress={() => router.push("/notifications")}
          >
            <Feather name="bell" size={23} color={colors.charcoal} />
          </Pressable>
          <Text accessibilityRole="header" style={styles.toolbarTitle}>
            Account
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Negotiation history"
            style={styles.iconButton}
            onPress={() =>
              router.push(
                (role === "renter"
                  ? "/renter/history"
                  : "/provider/negotiations") as Href,
              )
            }
          >
            <Feather name="clock" size={23} color={colors.charcoal} />
          </Pressable>
        </View>
        <View style={styles.avatarWrap}>
          <View style={styles.avatar}>
            {profilePhoto ? (
              <Image source={{ uri: profilePhoto }} style={styles.photo} />
            ) : (
              <Feather name="user" size={52} color={colors.evergreen} />
            )}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Change profile photo"
            accessibilityState={{ disabled: uploadingPhoto }}
            disabled={uploadingPhoto}
            onPress={chooseProfilePhoto}
            style={styles.edit}
          >
            <Feather name="edit-2" size={19} color={colors.charcoal} />
          </Pressable>
        </View>
        <Text style={styles.name}>
          {role === "provider" ? "Provider" : "Renter"}
        </Text>
        <Text style={styles.email}>{email}</Text>
        <Text style={styles.role}>
          {role === "provider" ? "Provider account" : "Renter account"}
        </Text>
      </View>

      <Text style={styles.sectionTitle}>Profile</Text>
      <View style={styles.group}>
        <SettingRow
          icon="user"
          label="Account information"
          onPress={() => setShowDetails(!showDetails)}
        />
        {showDetails && (
          <View style={styles.expanded}>
            <Text style={s.label}>Email address</Text>
            <Text style={s.body}>{email}</Text>
            <Text style={s.label}>Account type</Text>
            <Text style={s.body}>
              {role === "provider" ? "Provider" : "Renter"}
            </Text>
          </View>
        )}
        <View style={styles.separator} />
        <SettingRow
          icon="camera"
          label={uploadingPhoto ? "Working…" : "Change profile photo"}
          disabled={uploadingPhoto}
          onPress={chooseProfilePhoto}
        />
        {profilePhoto && (
          <>
            <View style={styles.separator} />
            <SettingRow
              icon="trash-2"
              label="Remove profile photo"
              disabled={uploadingPhoto}
              onPress={removeProfilePhoto}
            />
          </>
        )}
      </View>

      <Text style={styles.sectionTitle}>Preferences</Text>
      <View style={styles.group}>
        <SettingRow
          icon="bell"
          label="Notifications"
          detail={permission.status}
          onPress={() => router.push("/notifications")}
        />
        <View style={styles.separator} />
        <SettingRow
          icon="settings"
          label="Device settings"
          onPress={async () => {
            try {
              await Linking.openSettings();
            } catch {
              setError(
                "Open your phone settings to manage notification permissions.",
              );
            }
          }}
        />
      </View>

      <Text style={styles.sectionTitle}>Activity</Text>
      <View style={styles.group}>
        <SettingRow
          icon="clock"
          label="Negotiation history"
          onPress={() =>
            router.push(
              (role === "renter"
                ? "/renter/history"
                : "/provider/negotiations") as Href,
            )
          }
        />
        <View style={styles.separator} />
        <SettingRow
          icon="calendar"
          label="Bookings"
          onPress={() =>
            router.push(
              (role === "renter"
                ? "/renter/booking"
                : "/provider/bookings") as Href,
            )
          }
        />
        <View style={styles.separator} />
        <SettingRow
          icon="home"
          label={role === "renter" ? "Find matching rooms" : "My listings"}
          onPress={() =>
            router.push((role === "renter" ? "/renter" : "/provider") as Href)
          }
        />
      </View>

      {!!error && <Notice error>{error}</Notice>}
      <Notice>
        {role === "provider"
          ? "Private listing limits are visible only to you and authorized agent processing."
          : "Your preferences and negotiation limits are private to your account and authorized agent processing."}
      </Notice>
      {confirmLogout ? (
        <View style={s.card}>
          <Text style={s.cardTitle}>Log out?</Text>
          <Button
            title="Log out"
            onPress={async () => {
              try {
                await session.logout();
                router.replace("/auth/login");
              } catch (failure) {
                setError(messageFor(failure));
              }
            }}
          />
          <Button
            secondary
            title="Cancel"
            onPress={() => setConfirmLogout(false)}
          />
        </View>
      ) : (
        <View style={[styles.group, { marginTop: 20 }]}>
          <SettingRow
            icon="log-out"
            label="Log out"
            onPress={() => setConfirmLogout(true)}
          />
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: "center", paddingBottom: 24, position: "relative" },
  toolbar: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.blush,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 10,
  },
  toolbarTitle: { color: colors.charcoal, fontSize: 17, fontWeight: "700" },
  iconButton: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarWrap: {
    width: "100%",
    alignItems: "center",
    paddingTop: 28,
    paddingBottom: 12,
    backgroundColor: colors.blush,
    borderBottomLeftRadius: 90,
    borderBottomRightRadius: 90,
  },
  avatar: {
    width: 124,
    height: 124,
    borderRadius: 62,
    borderWidth: 4,
    borderColor: colors.ivory,
    backgroundColor: colors.ivory,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  photo: { width: "100%", height: "100%" },
  edit: {
    position: "absolute",
    bottom: 10,
    left: "50%",
    marginLeft: 36,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "white",
    borderWidth: 1,
    borderColor: colors.blush,
    alignItems: "center",
    justifyContent: "center",
  },
  name: {
    fontSize: 26,
    fontWeight: "700",
    color: colors.charcoal,
    marginTop: 14,
    textAlign: "center",
  },
  email: {
    fontSize: 15,
    color: colors.evergreen,
    marginTop: 4,
    textAlign: "center",
  },
  role: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.charcoal,
    backgroundColor: colors.blush,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 5,
    marginTop: 10,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.charcoal,
    marginBottom: 8,
    marginTop: 14,
  },
  group: {
    backgroundColor: "white",
    borderRadius: 16,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.blush,
  },
  settingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 56,
    paddingVertical: 12,
  },
  settingLabel: {
    flex: 1,
    fontSize: 15,
    fontWeight: "600",
    color: colors.charcoal,
  },
  detail: {
    fontSize: 12,
    color: "#955D49",
    maxWidth: "34%",
    textAlign: "right",
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.blush,
    marginLeft: 32,
  },
  expanded: { paddingLeft: 32, paddingBottom: 14, gap: 4 },
});

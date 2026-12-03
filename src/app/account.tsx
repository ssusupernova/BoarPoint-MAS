import { useEffect, useState } from "react";
import { Redirect, router, type Href } from "expo-router";
import { Image, Linking, Pressable, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import {
  Brand,
  Button,
  Heading,
  Notice,
  Screen,
  s,
} from "@/components/access/ui";
import { SessionLoadingScreen, useSession } from "@/features/access/session";
import { useNotificationPermission } from "@/features/access/use-notifications";
import { colors } from "@/constants/colors";
import { RenterTabs } from "@/features/renter/screens";

import { ProviderTabs } from "@/features/provider/screens";
import { messageFor } from "@/features/backend/connection";
import { apiRequest, apiUpload } from "@/features/backend/api";

export default function AccountScreen() {
  const session = useSession();
  const permission = useNotificationPermission();
  const [error, setError] = useState("");
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [profilePhoto, setProfilePhoto] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  useEffect(() => {
    if (!session.user) return;
    apiRequest<{ success: boolean; profile_photo_url: string | null }>("/api/images/profile")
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
      await apiRequest<{ success: boolean }>("/api/images/profile", { method: "DELETE" });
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
      <Brand />
      <Heading title="Account" />
      {role === "renter" && (
        <Button
          title="Find matching rooms"
          onPress={() => router.push("/renter" as Href)}
        />
      )}
      <View style={s.card}>
        <Feather name="user" size={36} color={colors.evergreen} />
        <Text style={s.cardTitle}>
          {role === "provider" ? "Provider" : "Renter"}
        </Text>
        <Text style={s.body}>{email}</Text>
        <Text style={s.badge}>{role}</Text>
      </View>
      <View style={s.card}>
        <Text style={s.cardTitle}>Profile photo</Text>
        {profilePhoto ? (
          <Image
            source={{ uri: profilePhoto }}
            style={{ width: 120, height: 120, borderRadius: 60, alignSelf: "center" }}
          />
        ) : (
          <Pressable
            accessibilityRole="button"
            onPress={chooseProfilePhoto}
            style={{
              width: 120,
              height: 120,
              borderRadius: 60,
              alignSelf: "center",
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: "#E4E6E0",
            }}
          >
            <Feather name="camera" size={30} color={colors.evergreen} />
          </Pressable>
        )}
        <Button
          secondary
          title={uploadingPhoto ? "Working…" : profilePhoto ? "Replace photo" : "Choose photo"}
          onPress={chooseProfilePhoto}
        />
        {profilePhoto && (
          <Button
            secondary
            title="Remove photo"
            onPress={removeProfilePhoto}
          />
        )}
      </View>
      <View style={s.card}>
        <Text style={s.cardTitle}>Notifications</Text>
        <Text style={s.label}>
          Notification permission · {permission.status}
        </Text>
        <Text style={s.body}>Negotiation updates and booking outcomes.</Text>
        <Button
          secondary
          title="Open device settings"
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
              }
              catch (failure) { setError(messageFor(failure)); }
            }}
          />
          <Button
            secondary
            title="Cancel"
            onPress={() => setConfirmLogout(false)}
          />
        </View>
      ) : (
        <Button
          secondary
          title="Log out"
          onPress={() => setConfirmLogout(true)}
        />
      )}
    </Screen>
  );
}

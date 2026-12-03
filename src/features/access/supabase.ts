import "react-native-url-polyfill/auto";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

// Use a public project key. Server credentials must never enter the Expo bundle.
const secureStorage = {
  getItem: (storageKey: string) => SecureStore.getItemAsync(storageKey),
  setItem: (storageKey: string, value: string) =>
    SecureStore.setItemAsync(storageKey, value),
  removeItem: (storageKey: string) => SecureStore.deleteItemAsync(storageKey),
};

const webStorage = {
  getItem: (storageKey: string) =>
    typeof window === "undefined"
      ? Promise.resolve(null)
      : AsyncStorage.getItem(storageKey),
  setItem: (storageKey: string, value: string) =>
    typeof window === "undefined"
      ? Promise.resolve()
      : AsyncStorage.setItem(storageKey, value),
  removeItem: (storageKey: string) =>
    typeof window === "undefined"
      ? Promise.resolve()
      : AsyncStorage.removeItem(storageKey),
};

export const supabase = url && key ? createClient(url, key, {
  auth: {
    persistSession: true,
    detectSessionInUrl: false,
    autoRefreshToken: true,
    storage: Platform.OS === "web" ? webStorage : secureStorage,
  },
}) : null;

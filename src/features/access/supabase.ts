import "react-native-url-polyfill/auto";
import { createClient } from "@supabase/supabase-js";

const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

// Use a public project key. Server credentials must never enter the Expo bundle.
export const supabase = url && key ? createClient(url, key, {
  auth: {
    persistSession: false,
    detectSessionInUrl: false,
    autoRefreshToken: true,
  },
}) : null;

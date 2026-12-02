import { createContext, useContext, useEffect, useState, type PropsWithChildren } from "react";
import { AppState, Platform } from "react-native";
import { notConnected } from "@/features/backend/connection";
import { supabase } from "./supabase";

export type RegistrationRole = "renter" | "provider";
export type User = { id: string; email: string; role: RegistrationRole | "admin" };
type Credentials = { email: string; password: string };

function authClient() {
  if (!supabase) throw new Error("Sign-in is unavailable until Supabase is configured.");
  return supabase;
}

export const authService = {
  async signIn(credentials: Credentials): Promise<User> {
    const client = authClient();
    const { data, error } = await client.auth.signInWithPassword(credentials);
    if (error) throw new Error(error.message);
    try {
      const { data: profile, error: profileError } = await client
        .rpc("get_my_boardpoint_profile")
        .maybeSingle<{ id: string; role: string; account_status: string }>();
      if (profileError) throw new Error("Could not load your BoardPoint profile. Try again or contact the team.");
      if (!profile) throw new Error("Your BoardPoint profile has not been set up yet.");
      if (profile.account_status === "pending") throw new Error("Your account is waiting for approval.");
      if (profile.account_status !== "active") throw new Error("Your account is inactive. Contact support.");
      const { role, id } = profile;
      if (!id || (role !== "renter" && role !== "provider" && role !== "admin") || !data.user?.email) {
        throw new Error("Your BoardPoint account has an invalid profile.");
      }
      return { id, role, email: data.user.email };
    } catch (failure) {
      await client.auth.signOut({ scope: "local" });
      throw failure;
    }
  },
  async signUp(credentials: Credentials & { role: RegistrationRole; fullName: string }) {
    const { email, password, role, fullName } = credentials;
    const client = authClient();
    const { data, error } = await client.auth.signUp({
      email, password, options: { data: { full_name: fullName, requested_role: role } },
    });
    if (error) throw new Error(error.message);
    if (data.session) await client.auth.signOut({ scope: "local" });
    return { confirmationRequired: !data.session };
  },
  resetRequest: notConnected<[string], void>("Password reset"),
  updatePassword: notConnected<[string], void>("Password update"),
  async signOut() {
    const { error } = await authClient().auth.signOut({ scope: "local" });
    if (error) throw new Error(error.message);
  },
};

type Session = { user: User | null; signIn: (credentials: Credentials) => Promise<User>; logout: () => Promise<void> };
const Context = createContext<Session | null>(null);

export function SessionProvider({ children }: PropsWithChildren) {
  const [user, setUser] = useState<User | null>(null);
  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    const { data: { subscription } } = client.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") setUser(null);
    });
    const refreshOnState = (state: string | null | undefined) => {
      if (state === "active") void client.auth.startAutoRefresh();
      else void client.auth.stopAutoRefresh();
    };
    const appState = Platform.OS === "web" ? undefined : AppState.addEventListener("change", refreshOnState);
    if (appState) refreshOnState(AppState.currentState);
    return () => {
      subscription.unsubscribe();
      appState?.remove();
      if (appState) void client.auth.stopAutoRefresh();
    };
  }, []);
  return <Context.Provider value={{
    user,
    signIn: async (credentials) => {
      const verifiedUser = await authService.signIn(credentials);
      setUser(verifiedUser);
      return verifiedUser;
    },
    logout: async () => { await authService.signOut(); setUser(null); },
  }}>{children}</Context.Provider>;
}

export function useSession() {
  const session = useContext(Context);
  if (!session) throw new Error("SessionProvider is required.");
  return session;
}

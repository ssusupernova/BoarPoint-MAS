import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";
import { AppState, Platform } from "react-native";
import * as Linking from "expo-linking";
import type {
  AuthSession as SupabaseSession,
  AuthUser as SupabaseUser,
} from "@supabase/supabase-js";
import { Heading, Screen } from "@/components/access/ui";
import { messageFor } from "@/features/backend/connection";
import {
  authenticatedUserFromProfile,
  parsePasswordRecoveryCallback,
  type AuthenticatedUser,
  type BoardPointProfile,
} from "./auth-utils";
import { supabase } from "./supabase";

export type RegistrationRole = "renter" | "provider";
export type User = AuthenticatedUser;
type Credentials = { email: string; password: string };

function authClient() {
  if (!supabase) {
    throw new Error("Sign-in is unavailable until Supabase is configured.");
  }
  return supabase;
}

async function loadBoardPointUser(
  client: NonNullable<typeof supabase>,
  authUser: Pick<SupabaseUser, "email">,
): Promise<User> {
  const { data: profile, error } = await client
    .rpc("get_my_boardpoint_profile")
    .maybeSingle<BoardPointProfile>();
  if (error) {
    throw new Error(
      "Could not load your BoardPoint profile. Try again or contact the team.",
    );
  }
  return authenticatedUserFromProfile(profile, authUser.email);
}

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const authService = {
  async signIn(credentials: Credentials): Promise<User> {
    const client = authClient();
    const { data, error } = await client.auth.signInWithPassword(credentials);
    if (error) throw new Error(error.message);
    try {
      return await loadBoardPointUser(client, data.user);
    } catch (failure) {
      const { error: signOutError } = await client.auth.signOut({
        scope: "local",
      });
      if (signOutError) {
        throw new Error(
          "Could not verify your BoardPoint profile or clear the sign-in session. Please try again.",
        );
      }
      throw failure;
    }
  },
  async signUp(
    credentials: Credentials & { role: RegistrationRole; fullName: string },
  ) {
    const { email, password, role, fullName } = credentials;
    const client = authClient();
    const { data, error } = await client.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName, requested_role: role } },
    });
    if (error) throw new Error(error.message);
    if (data.session) {
      const { error: signOutError } = await client.auth.signOut({
        scope: "local",
      });
      if (signOutError) throw new Error(signOutError.message);
    }
    return { confirmationRequired: !data.session };
  },
  async resetRequest(email: string): Promise<void> {
    const normalizedEmail = email.trim();
    if (!emailPattern.test(normalizedEmail)) {
      throw new Error("Enter a valid email address.");
    }
    const { error } = await authClient().auth.resetPasswordForEmail(
      normalizedEmail,
      { redirectTo: Linking.createURL("auth/reset-password") },
    );
    if (error) {
      throw new Error(
        "Unable to send reset instructions right now. Please try again later.",
      );
    }
  },
  async updatePassword(password: string): Promise<SupabaseUser> {
    if (password.length < 8) {
      throw new Error("Use at least 8 characters for your password.");
    }
    const { data, error } = await authClient().auth.updateUser({ password });
    if (error) throw new Error(error.message);
    return data.user;
  },
  async signOut(): Promise<void> {
    const { error } = await authClient().auth.signOut({ scope: "local" });
    if (error) throw new Error(error.message);
  },
};

type Session = {
  user: User | null;
  loading: boolean;
  error: string;
  recoveryReady: boolean;
  recoveryError: string;
  signIn: (credentials: Credentials) => Promise<User>;
  logout: () => Promise<void>;
  retry: () => Promise<void>;
  updatePassword: (password: string) => Promise<void>;
};
const Context = createContext<Session | null>(null);

export function SessionLoadingScreen() {
  return (
    <Screen>
      <Heading
        title="Checking your account"
        subtitle="Verifying your secure session…"
        centered
      />
    </Screen>
  );
}

export function SessionProvider({ children }: PropsWithChildren) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(Boolean(supabase));
  const [error, setError] = useState("");
  const [recoveryReady, setRecoveryReady] = useState(false);
  const [recoveryError, setRecoveryError] = useState("");
  const authVersion = useRef(0);
  const recoveryMode = useRef(false);
  const recoveryCallbackInProgress = useRef(false);
  const signInInProgress = useRef(false);
  const handledRecoveryUrls = useRef(new Set<string>());

  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    let active = true;

    const applySession = async (
      authSession: SupabaseSession | null,
      operation: number,
    ) => {
      if (!active || operation !== authVersion.current) return;
      if (recoveryMode.current) {
        setUser(null);
        setLoading(false);
        return;
      }
      if (!authSession) {
        setUser(null);
        setError("");
        setLoading(false);
        return;
      }
      try {
        const verifiedUser = await loadBoardPointUser(
          client,
          authSession.user,
        );
        if (
          active &&
          operation === authVersion.current &&
          !recoveryMode.current
        ) {
          setUser(verifiedUser);
          setError("");
          setLoading(false);
        }
      } catch (failure) {
        if (active && operation === authVersion.current) {
          setUser(null);
          setError(messageFor(failure));
          setLoading(false);
        }
      }
    };

    const showInvalidRecoveryLink = () => {
      recoveryMode.current = false;
      setRecoveryReady(false);
      setRecoveryError(
        "This password reset link is invalid or expired. Request a new one.",
      );
      setLoading(false);
    };

    const handleRecoveryUrl = async (url: string) => {
      if (handledRecoveryUrls.current.has(url)) return;
      const callback = parsePasswordRecoveryCallback(url, Linking.parse(url));
      if (!callback) return;
      handledRecoveryUrls.current.add(url);
      const operation = ++authVersion.current;

      if (callback.error) {
        showInvalidRecoveryLink();
        return;
      }

      recoveryMode.current = false;
      setRecoveryReady(false);
      recoveryCallbackInProgress.current = true;
      setRecoveryError("");
      try {
        if (callback.code) {
          const { error: exchangeError } =
            await client.auth.exchangeCodeForSession(callback.code);
          if (exchangeError || !recoveryMode.current) {
            if (!exchangeError) {
              await client.auth.signOut({ scope: "local" });
            }
            throw exchangeError ?? new Error("Invalid recovery flow.");
          }
        } else if (
          callback.type === "recovery" &&
          callback.accessToken &&
          callback.refreshToken
        ) {
          const { error: sessionError } = await client.auth.setSession({
            access_token: callback.accessToken,
            refresh_token: callback.refreshToken,
          });
          if (sessionError) throw sessionError;
        } else {
          throw new Error("Recovery credentials were not present.");
        }

        if (
          !active ||
          (operation !== authVersion.current && !recoveryMode.current)
        ) {
          return;
        }
        recoveryMode.current = true;
        setUser(null);
        setRecoveryReady(true);
        setRecoveryError("");
        setError("");
        setLoading(false);
      } catch {
        if (
          active &&
          (operation === authVersion.current || !recoveryMode.current)
        ) {
          showInvalidRecoveryLink();
        }
      } finally {
        recoveryCallbackInProgress.current = false;
      }
    };

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((event, authSession) => {
      if (event === "INITIAL_SESSION") return;
      if (event === "SIGNED_OUT") {
        authVersion.current += 1;
        recoveryMode.current = false;
        setUser(null);
        setRecoveryReady(false);
        setRecoveryError("");
        setError("");
        setLoading(false);
        return;
      }
      if (event === "PASSWORD_RECOVERY") {
        authVersion.current += 1;
        recoveryMode.current = true;
        setUser(null);
        setRecoveryReady(true);
        setRecoveryError("");
        setError("");
        setLoading(false);
        return;
      }
      if (
        recoveryCallbackInProgress.current ||
        recoveryMode.current ||
        (event === "SIGNED_IN" && signInInProgress.current)
      ) {
        return;
      }

      const operation = ++authVersion.current;
      void Promise.resolve().then(() => applySession(authSession, operation));
    });
    const urlSubscription = Linking.addEventListener("url", ({ url }) => {
      void handleRecoveryUrl(url);
    });
    const refreshOnState = (state: string | null | undefined) => {
      if (state === "active") void client.auth.startAutoRefresh();
      else void client.auth.stopAutoRefresh();
    };
    const appState =
      Platform.OS === "web"
        ? undefined
        : AppState.addEventListener("change", refreshOnState);
    if (appState) refreshOnState(AppState.currentState);

    const bootstrap = async () => {
      try {
        const initialUrl = await Linking.getInitialURL();
        if (initialUrl) await handleRecoveryUrl(initialUrl);
        const beforeRead = authVersion.current;
        const { data, error: sessionError } = await client.auth.getSession();
        if (
          !active ||
          beforeRead !== authVersion.current ||
          recoveryMode.current
        ) {
          return;
        }
        if (sessionError) {
          setUser(null);
          setError("Could not restore your session. Please sign in again.");
          setLoading(false);
          return;
        }
        const operation = ++authVersion.current;
        await applySession(data.session, operation);
      } catch {
        if (active) {
          setUser(null);
          setError("Could not verify your session. Please sign in again.");
          setLoading(false);
        }
      }
    };
    void bootstrap();

    return () => {
      active = false;
      authVersion.current += 1;
      subscription.unsubscribe();
      urlSubscription.remove();
      appState?.remove();
      if (appState) void client.auth.stopAutoRefresh();
    };
  }, []);

  return (
    <Context.Provider
      value={{
        user,
        loading,
        error,
        recoveryReady,
        recoveryError,
        signIn: async (credentials) => {
          signInInProgress.current = true;
          setError("");
          try {
            const verifiedUser = await authService.signIn(credentials);
            authVersion.current += 1;
            recoveryMode.current = false;
            setRecoveryReady(false);
            setRecoveryError("");
            setUser(verifiedUser);
            return verifiedUser;
          } finally {
            signInInProgress.current = false;
          }
        },
        logout: async () => {
          await authService.signOut();
          authVersion.current += 1;
          recoveryMode.current = false;
          setUser(null);
          setRecoveryReady(false);
          setRecoveryError("");
          setError("");
        },
        retry: async () => {
          if (!supabase) return;
          const client = supabase;
          const operation = ++authVersion.current;
          setLoading(true);
          setError("");
          try {
            const { data, error: sessionError } =
              await client.auth.getSession();
            if (operation !== authVersion.current) return;
            if (sessionError) {
              throw new Error(
                "Could not restore your session. Please sign in again.",
              );
            }
            if (recoveryMode.current) {
              setUser(null);
              setLoading(false);
              return;
            }
            if (!data.session) {
              setUser(null);
              setLoading(false);
              return;
            }
            const verifiedUser = await loadBoardPointUser(
              client,
              data.session.user,
            );
            if (operation === authVersion.current) {
              setUser(verifiedUser);
              setLoading(false);
            }
          } catch (failure) {
            if (operation === authVersion.current) {
              setUser(null);
              setError(messageFor(failure));
              setLoading(false);
            }
          }
        },
        updatePassword: async (password) => {
          if (!recoveryReady || !recoveryMode.current) {
            throw new Error(
              "Open a valid password reset link before setting a new password.",
            );
          }
          const operation = ++authVersion.current;
          const client = authClient();
          const authUser = await authService.updatePassword(password);
          try {
            const verifiedUser = await loadBoardPointUser(client, authUser);
            if (
              operation !== authVersion.current ||
              !recoveryMode.current
            ) {
              throw new Error("The password recovery session has ended.");
            }
            recoveryMode.current = false;
            setRecoveryReady(false);
            setRecoveryError("");
            setUser(verifiedUser);
          } catch (failure) {
            if (operation === authVersion.current) {
              recoveryMode.current = false;
              setRecoveryReady(false);
              setUser(null);
              try {
                const { error: signOutError } =
                  await client.auth.signOut({ scope: "local" });
                if (signOutError) {
                  setError(
                    "Your password was updated, but your BoardPoint profile could not be verified and the recovery session could not be cleared.",
                  );
                }
              } catch {
                setError(
                  "Your password was updated, but your BoardPoint profile could not be verified and the recovery session could not be cleared.",
                );
              }
            }
            throw new Error(
              `Your password was updated, but ${messageFor(failure)}`,
            );
          }
        },
      }}
    >
      {children}
    </Context.Provider>
  );
}

export function useSession() {
  const session = useContext(Context);
  if (!session) throw new Error("SessionProvider is required.");
  return session;
}

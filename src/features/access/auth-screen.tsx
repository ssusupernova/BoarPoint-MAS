import { useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { Redirect, router } from "expo-router";
import {
  Brand,
  Button,
  Field,
  Heading,
  Notice,
  Screen,
  TextAction,
  s,
} from "@/components/access/ui";
import { Feather } from "@expo/vector-icons";
import { colors } from "@/constants/colors";
import {
  authService,
  SessionLoadingScreen,
  useSession,
  type RegistrationRole,
} from "./session";
import { messageFor } from "@/features/backend/connection";

type Mode = "login" | "signup" | "forgot" | "reset";
const content = {
  login: {
    title: "Welcome back",
    subtitle: "Sign in to find your next room.",
    button: "Log in",
  },
  signup: {
    title: "Create an account",
    subtitle: "Choose how you’ll use the app.",
    button: "Create account",
  },
  forgot: {
    title: "Forgot your password?",
    subtitle: "Enter your account email to request a reset link.",
    button: "Send reset link",
  },
  reset: {
    title: "Set a new password",
    subtitle: "Choose a new password for your account.",
    button: "Update password",
  },
};
export function AuthScreen({ mode }: { mode: Mode }) {
  const session = useSession();
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [role, setRole] = useState<RegistrationRole>("renter");
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [busy, setBusy] = useState(false);
  const current = content[mode];
  if (session.loading) return <SessionLoadingScreen />;
  if (mode === "login" && session.user) {
    return (
      <Redirect
        href={
          session.user.role === "admin" ? "/admin" : session.user.role === "provider" ? "/provider" : "/renter"
        }
      />
    );
  }
  function edit(setter: (value: string) => void, value: string) {
    setter(value);
    setError("");
    setSubmitted("");
  }
  async function submit() {
    if (busy) return;
    setError("");
    if (mode === "signup" && !fullName.trim()) {
      setError("Enter your full name.");
      return;
    }
    if (mode === "reset" && !session.recoveryReady) {
      setError(
        session.recoveryError ||
          "Open a valid password reset link before setting a new password.",
      );
      return;
    }
    if (mode !== "reset" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Enter a valid email address.");
      return;
    }
    if (mode !== "forgot" && !password) {
      setError("Enter your password.");
      return;
    }
    if ((mode === "signup" || mode === "reset") && password.length < 8) {
      setError("Use at least 8 characters for your password.");
      return;
    }
    if ((mode === "signup" || mode === "reset") && password !== confirmation) {
      setError("Your passwords must match.");
      return;
    }
    setBusy(true);
    try {
      if (mode === "login") {
        const user = await session.signIn({ email: email.trim(), password });
        router.replace(user.role === "admin" ? "/admin" : user.role === "provider" ? "/provider" : "/renter");
        return;
      }
      if (mode === "signup") {
        const result = await authService.signUp({ email: email.trim(), password, role, fullName: fullName.trim() });
        setSubmitted(result.confirmationRequired
          ? "Check your email for confirmation instructions if this address is eligible."
          : "Registration submitted. You can now try signing in.");
      }
      if (mode === "forgot") {
        await authService.resetRequest(email.trim());
        setSubmitted("If the address is registered, you’ll receive reset instructions.");
      }
      if (mode === "reset") {
        await session.updatePassword(password);
        setSubmitted("Password updated successfully.");
      }
      setPassword("");
      setConfirmation("");
    } catch (failure) {
      setError(messageFor(failure));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Screen>
      <Brand back={mode !== "login"} />
      {mode === "login" && (
        <Image
          source={require("../../../assets/images/boardpoint-login.png")}
          resizeMode="contain"
          style={styles.photo}
        />
      )}
      {(mode === "forgot" || mode === "reset") && (
        <View style={styles.symbol}>
          <Feather
            name={mode === "forgot" ? "mail" : "lock"}
            size={64}
            color={colors.terracotta}
          />
        </View>
      )}
      <Heading
        title={current.title}
        subtitle={current.subtitle}
        centered={mode === "forgot" || mode === "reset"}
      />
      {mode === "login" && !!session.error && (
        <>
          <Notice error>{session.error}</Notice>
          <TextAction
            title="Retry account verification"
            onPress={() => void session.retry()}
          />
        </>
      )}
      {mode === "reset" && !session.recoveryReady && (
        <Notice error>
          {session.recoveryError ||
            "Open a valid password reset link to continue."}
        </Notice>
      )}
      {mode === "login" && <View style={styles.accent} />}
      {mode === "signup" && (
        <View style={styles.roles}>
          {(["renter", "provider"] as const).map((option) => (
            <Pressable
              key={option}
              accessibilityRole="radio"
              accessibilityState={{ checked: role === option }}
              onPress={() => setRole(option)}
              style={[styles.role, role === option && styles.selectedRole]}
            >
              <Feather
                name={option === "renter" ? "key" : "home"}
                size={30}
                color={colors.charcoal}
              />
              <Text style={styles.roleText}>
                {option === "renter" ? "Renter" : "Provider"}
              </Text>
              <Text style={s.body}>
                {role === option ? "Selected" : "Select"}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
      {mode === "signup" && (
        <Field label="Full name" placeholder="Enter your full name" maxLength={150}
          value={fullName} onChangeText={(value) => edit(setFullName, value)} />
      )}
      {mode !== "reset" && (
        <Field
          label="Email address"
          placeholder="Enter your email"
          keyboardType="email-address"
          autoComplete="email"
          value={email}
          onChangeText={(value) => edit(setEmail, value)}
        />
      )}
      {mode !== "forgot" &&
        (mode !== "reset" || session.recoveryReady) && (
        <Field
          label={mode === "reset" ? "New password" : "Password"}
          password
          placeholder={mode === "reset" ? "Enter your new password" : "Enter your password"}
          autoComplete={mode === "login" ? "current-password" : "new-password"}
          value={password}
          onChangeText={(value) => edit(setPassword, value)}
        />
      )}
      {(mode === "signup" || (mode === "reset" && session.recoveryReady)) && (
        <>
          <Field
            label="Confirm password"
            password
            placeholder="Re-enter your password"
            autoComplete="new-password"
            value={confirmation}
            onChangeText={(value) => edit(setConfirmation, value)}
          />
          <Text style={styles.hint}>Use at least 8 characters.</Text>
        </>
      )}
      {mode === "login" && (
        <TextAction
          title="Forgot password?"
          onPress={() => router.push("/auth/forgot-password")}
        />
      )}
      {!!error && <Notice error>{error}</Notice>}
      {(mode !== "reset" || session.recoveryReady) && (
        <Button
          title={busy ? "Please wait…" : current.button}
          onPress={submit}
          disabled={busy || !!submitted}
        />
      )}
      {!!submitted && <Notice>{submitted}</Notice>}
      {mode === "reset" && submitted && session.user ? (
        <TextAction
          title="Continue to BoardPoint"
          onPress={() =>
            router.replace(
              session.user?.role === "admin" ? "/admin" : session.user?.role === "provider" ? "/provider" : "/renter",
            )
          }
        />
      ) : mode === "login" ? (
        <TextAction
          title="New here? Create an account"
          onPress={() => router.push("/auth/signup")}
        />
      ) : (
        <TextAction
          title="Back to log in"
          onPress={() => router.replace("/auth/login")}
        />
      )}
    </Screen>
  );
}
const styles = StyleSheet.create({
  symbol: {
    alignSelf: "center",
    padding: 30,
    borderRadius: 80,
    backgroundColor: "#EDE1D9",
    marginVertical: 20,
  },
  photo: { width: "100%", height: 180, borderRadius: 20 },
  accent: {
    width: 44,
    height: 4,
    backgroundColor: colors.terracotta,
    marginBottom: 8,
    borderRadius: 2,
  },
  roles: { flexDirection: "row", gap: 12, marginVertical: 12 },
  role: {
    flex: 1,
    minHeight: 108,
    backgroundColor: "#EDE1D9",
    borderRadius: 20,
    borderWidth: 2,
    borderColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  selectedRole: { backgroundColor: "#DFE3DA", borderColor: colors.evergreen },
  roleText: { fontSize: 20, fontWeight: "700", color: colors.charcoal },
  hint: { color: "#59615B", marginTop: 12, fontSize: 14 },
});

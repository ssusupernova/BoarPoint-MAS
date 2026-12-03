import type { ParsedURL } from "expo-linking";

export type BoardPointProfile = {
  id: string;
  role: string;
  account_status: string;
};

export type AuthenticatedUser = {
  id: string;
  email: string;
  role: "renter" | "provider" | "admin";
  accountStatus: "active";
};

export type PasswordRecoveryCallback = {
  code?: string;
  accessToken?: string;
  refreshToken?: string;
  type?: string;
  error?: string;
};

export function authenticatedUserFromProfile(
  profile: BoardPointProfile | null,
  email: string | undefined,
): AuthenticatedUser {
  if (!profile) {
    throw new Error("Your BoardPoint profile has not been set up yet.");
  }
  if (profile.account_status === "pending") {
    throw new Error("Your account is waiting for approval.");
  }
  if (profile.account_status !== "active") {
    throw new Error("Your account is inactive. Contact support.");
  }
  if (
    !profile.id ||
    (profile.role !== "renter" &&
      profile.role !== "provider" &&
      profile.role !== "admin") ||
    !email
  ) {
    throw new Error("Your BoardPoint account has an invalid profile.");
  }
  return {
    id: profile.id,
    email,
    role: profile.role,
    accountStatus: "active",
  };
}

export function parsePasswordRecoveryCallback(
  url: string,
  parsed: ParsedURL,
): PasswordRecoveryCallback | null {
  const route = [parsed.hostname, parsed.path]
    .filter((part): part is string => Boolean(part))
    .join("/")
    .replace(/^\/+|\/+$/g, "");
  if (!route.endsWith("auth/reset-password")) return null;

  const parameters = new URLSearchParams();
  for (const [key, value] of Object.entries(parsed.queryParams ?? {})) {
    if (typeof value === "string") parameters.set(key, value);
    else if (Array.isArray(value) && value[0]) parameters.set(key, value[0]);
  }

  const hashIndex = url.indexOf("#");
  if (hashIndex >= 0) {
    new URLSearchParams(url.slice(hashIndex + 1)).forEach((value, key) => {
      parameters.set(key, value);
    });
  }

  return {
    code: parameters.get("code") ?? undefined,
    accessToken: parameters.get("access_token") ?? undefined,
    refreshToken: parameters.get("refresh_token") ?? undefined,
    type: parameters.get("type") ?? undefined,
    error:
      parameters.get("error_description") ??
      parameters.get("error_code") ??
      parameters.get("error") ??
      undefined,
  };
}

import { createContext, useContext, useState, type PropsWithChildren } from "react";
import { notConnected } from "@/features/backend/connection";

export type RegistrationRole = "renter" | "provider";
export type User = { id: string; email: string; role: RegistrationRole | "admin" };
type Credentials = { email: string; password: string };

// Implement these methods using verified identity and roles from the auth service.
export const authService = {
  signIn: notConnected<[Credentials], User>("Sign in"),
  signUp: notConnected<[Credentials & { role: RegistrationRole }], void>("Registration"),
  resetRequest: notConnected<[string], void>("Password reset"),
  updatePassword: notConnected<[string], void>("Password update"),
  signOut: notConnected<[], void>("Sign out"),
};

type Session = { user: User | null; signIn: (credentials: Credentials) => Promise<User>; logout: () => Promise<void> };
const Context = createContext<Session | null>(null);

export function SessionProvider({ children }: PropsWithChildren) {
  const [user, setUser] = useState<User | null>(null);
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

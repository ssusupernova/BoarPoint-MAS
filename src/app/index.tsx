import { Redirect } from "expo-router";
import { SessionLoadingScreen, useSession } from "@/features/access/session";
export default function Index() {
  const { user, loading } = useSession();
  if (loading) return <SessionLoadingScreen />;
  if (!user) return <Redirect href="/auth/login" />;
  return <Redirect href={user.role === "admin" ? "/admin" : user.role === "provider" ? "/provider" : "/renter"} />;
}

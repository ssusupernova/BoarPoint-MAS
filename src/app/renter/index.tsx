import { Redirect } from "expo-router";
import { SessionLoadingScreen, useSession } from "@/features/access/session";
import { Requirements } from "@/features/renter/screens";
export default function RenterHome() {
  const { user, loading } = useSession();
  if (loading) return <SessionLoadingScreen />;
  if (!user || user.role !== "renter") return <Redirect href="/auth/login" />;
  return <Requirements />;
}

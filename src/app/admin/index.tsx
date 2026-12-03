import { Redirect } from "expo-router";
import { SessionLoadingScreen, useSession } from "@/features/access/session";
import { AdminWorkspace } from "@/features/admin/workspace";

export default function AdminRoute() {
  const { user, loading } = useSession();
  if (loading) return <SessionLoadingScreen />;
  if (user?.role !== "admin") return <Redirect href="/auth/login" />;
  return <AdminWorkspace />;
}

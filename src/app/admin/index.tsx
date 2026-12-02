import { Redirect } from "expo-router";
import { useSession } from "@/features/access/session";
import { AdminWorkspace } from "@/features/admin/workspace";

export default function AdminRoute() {
  const { user } = useSession();
  if (user?.role !== "admin") return <Redirect href="/auth/login" />;
  return <AdminWorkspace />;
}

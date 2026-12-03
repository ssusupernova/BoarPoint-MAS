import { Redirect } from "expo-router";
import { SessionLoadingScreen, useSession } from "@/features/access/session";
import { ProviderStage } from "@/features/provider/screens";
export default function ProviderIndex() {
  const { user, loading } = useSession();
  if (loading) return <SessionLoadingScreen />;
  if (!user || user.role !== "provider") return <Redirect href="/auth/login" />;
  return <ProviderStage />;
}

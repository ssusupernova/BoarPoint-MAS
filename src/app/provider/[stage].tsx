import { Redirect, useLocalSearchParams } from "expo-router";
import { SessionLoadingScreen, useSession } from "@/features/access/session";
import { ProviderStage } from "@/features/provider/screens";
export default function ProviderRoute() {
  const { user, loading } = useSession();
  const { stage } = useLocalSearchParams<{ stage: string }>();
  if (loading) return <SessionLoadingScreen />;
  if (!user || user.role !== "provider") return <Redirect href="/auth/login" />;
  return <ProviderStage key={stage} stage={stage} />;
}
